import type { MapPoint } from "./routing";

/**
 * Schematic geometry for Josiah Quincy. There is no CAD plan in the data.
 * Coordinates are a stand-in so pins and the walking route share one map.
 * Floors 1–3 are side by side. Rooms 400–417, which the tickets name, sit
 * in the 1960s addition on the third-floor panel.
 */

export type FloorId = 0 | 1 | 2 | 3 | 4 | 5;

export type Zone = {
  id: string;
  label: string;
  floor: FloorId;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "instruction" | "circulation" | "utility" | "site" | "assembly";
};

const PANEL: Record<1 | 2 | 3, number> = { 1: 16, 2: 340, 3: 664 };

export const PLAN = { width: 988, height: 640 };

function zone(
  id: string,
  label: string,
  floor: FloorId,
  x: number,
  y: number,
  w: number,
  h: number,
  kind: Zone["kind"],
): Zone {
  return { id, label, floor, x, y, w, h, kind };
}

function floorZones(floor: 1 | 2 | 3): Zone[] {
  const x = PANEL[floor];
  const rooms =
    floor === 1
      ? ["Library", "Gym", "Cafeteria", "Auditorium"]
      : floor === 2
        ? ["Classrooms 200s", "Classrooms 210s", "North classrooms", "South classrooms"]
        : ["Classrooms 300s", "Rooms 310–313", "Classrooms 320s", "Rooms 400–417"];
  return [
    zone(`f${floor}-north`, "North wing", floor, x + 8, 36, 146, 78, "instruction"),
    zone(`f${floor}-add`, floor === 3 ? "1960s addition · rooms 400–417" : "1960s addition", floor, x + 162, 36, 146, 78, "instruction"),
    zone(`f${floor}-corridor`, "Main corridor", floor, x + 8, 122, 300, 36, "circulation"),
    zone(`f${floor}-stairs`, `Stairs ${floor}`, floor, x + 248, 166, 60, 120, "circulation"),
    zone(`f${floor}-a`, rooms[0], floor, x + 8, 166, 112, 70, floor === 1 ? "assembly" : "instruction"),
    zone(`f${floor}-b`, rooms[1], floor, x + 128, 166, 112, 70, "instruction"),
    zone(`f${floor}-c`, rooms[2], floor, x + 8, 244, 112, 70, "instruction"),
    zone(`f${floor}-d`, rooms[3], floor, x + 128, 244, 112, 70, "instruction"),
  ];
}

export const ZONES: Zone[] = [
  ...floorZones(1),
  ...floorZones(2),
  ...floorZones(3),
  zone("boiler", "Boiler room", 1, PANEL[1] + 8, 328, 140, 64, "utility"),
  zone("entrance", "Main entrance", 1, PANEL[1] + 156, 328, 152, 64, "circulation"),
  zone("play", "Play yard", 0, 16, 520, 300, 88, "site"),
  zone("perimeter", "Perimeter", 0, 332, 520, 300, 88, "site"),
  zone("roof", "Roof (building-level)", 5, 648, 520, 324, 88, "site"),
];

export function zoneById(id: string): Zone | undefined {
  return ZONES.find((item) => item.id === id);
}

export function center(z: Zone): { x: number; y: number } {
  return { x: z.x + z.w / 2, y: z.y + z.h / 2 };
}

/** First room number in ticket text. A range such as 310-313 uses the start. */
export function parseRoom(text: string): string | null {
  const range = text.match(/rooms?\s+(\d{3})\s*[-–]\s*\d{3}/i);
  if (range) return range[1];
  const one = text.match(/rooms?\s+(\d{3})/i);
  if (one) return one[1];
  return null;
}

export function parseFloor(text: string): FloorId | null {
  const match = text.match(/floor\s+([1-3])/i);
  if (!match) return null;
  return Number(match[1]) as FloorId;
}

export function pointForRoom(room: string): MapPoint {
  const floorNum = Number(room[0]);
  const n = Number(room.slice(1));
  const floor: FloorId = floorNum >= 1 && floorNum <= 4 ? (floorNum as FloorId) : 1;
  const panel = floor === 4 ? 3 : floor === 2 || floor === 3 ? floor : 1;
  const origin = PANEL[panel];
  // 400s live in the addition block. Other rooms spread through the classroom band.
  if (floor === 4) {
    return {
      id: room,
      x: origin + 162 + 12 + (n % 8) * 16,
      y: 36 + 20 + Math.floor(n / 8) * 16,
      floor: 3,
    };
  }
  const col = n % 8;
  const row = Math.floor(n / 8) % 4;
  return {
    id: room,
    x: origin + 20 + col * 28,
    y: 174 + row * 36,
    floor,
  };
}

export function locate(description: string, room?: string | null, zoneId?: string | null): MapPoint {
  const parsed = (room && /^\d{3}$/.test(room) ? room : null) ?? parseRoom(description);
  if (parsed) return pointForRoom(parsed);
  if (zoneId) {
    const chosen = zoneById(zoneId);
    if (chosen) {
      const spot = center(chosen);
      return { id: chosen.id, x: spot.x, y: spot.y, floor: chosen.floor };
    }
  }
  const text = description.toLowerCase();
  const pick = (id: string): MapPoint => {
    const z = zoneById(id)!;
    const c = center(z);
    return { id, x: c.x, y: c.y, floor: z.floor };
  };
  if (text.includes("play yard")) return pick("play");
  if (text.includes("fence") || text.includes("perimeter")) return pick("perimeter");
  if (text.includes("boiler room")) return pick("boiler");
  if (text.includes("main entrance") || text.includes("entrance")) return pick("entrance");
  if (text.includes("library")) return pick("f1-a");
  if (text.includes("gym")) return pick("f1-b");
  if (text.includes("cafeteria")) return pick("f1-c");
  if (text.includes("auditorium")) return pick("f1-d");
  if (text.includes("north wing")) {
    const floor = parseFloor(text) ?? 1;
    return pick(`f${floor}-north`);
  }
  if (text.includes("addition")) {
    const floor = parseFloor(text) ?? 1;
    return pick(`f${floor}-add`);
  }
  const stair = text.match(/stair\s+([1-3])/);
  if (stair) return pick(`f${stair[1]}-stairs`);
  if (text.includes("roof") || text.includes("skylight") || text.includes("drain")) return pick("roof");
  const floor = parseFloor(text);
  if (floor === 1 || floor === 2 || floor === 3) return pick(`f${floor}-corridor`);
  return pick("f1-corridor");
}
