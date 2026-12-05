"use client";

import { ZONES, type Zone } from "@/lib/floorplan";

export type Pin = {
  id: string;
  x: number;
  y: number;
  floor: number;
  tier: string;
  label: string;
};

const FILL: Record<string, string> = {
  life: "#8d2f2a",
  security: "#8a5a12",
  health: "#1d4e89",
  access: "#5c3d7a",
  ops: "#1d5c45",
  cosmetic: "#6e675c",
};

export function FloorPlan({
  pins,
  selectedId,
  onPickZone,
  onPickPin,
}: {
  pins: Pin[];
  selectedId?: string | null;
  onPickZone?: (zone: Zone) => void;
  onPickPin?: (id: string) => void;
}) {
  const placed = pins.map((pin) => {
    const twins = pins.filter((other) => Math.abs(other.x - pin.x) < 4 && Math.abs(other.y - pin.y) < 4);
    const index = Math.max(0, twins.findIndex((other) => other.id === pin.id));
    return { ...pin, cx: pin.x + (index % 4) * 8, cy: pin.y + Math.floor(index / 4) * 8 };
  });

  return (
    <div>
      <div className="plan-scroll">
        <svg className="plan" viewBox="0 0 988 640" role="img" aria-label="Schematic of Josiah Quincy Elementary. Not a CAD plan.">
          <rect width="988" height="640" fill="#f7f4ec" />
          <text x="16" y="18" fontSize="13" fontFamily="Source Serif 4, Georgia, serif">
            Floor 1
          </text>
          <text x="340" y="18" fontSize="13" fontFamily="Source Serif 4, Georgia, serif">
            Floor 2
          </text>
          <text x="664" y="18" fontSize="13" fontFamily="Source Serif 4, Georgia, serif">
            Floor 3
          </text>
          {ZONES.map((zone) => (
            <g key={zone.id}>
              <rect
                x={zone.x}
                y={zone.y}
                width={zone.w}
                height={zone.h}
                fill={zone.kind === "utility" ? "#efe6d4" : zone.kind === "site" ? "#e7efe4" : "#fffdf8"}
                stroke="#1a3348"
                strokeWidth={zone.kind === "circulation" ? 1.4 : 1}
                onClick={() => onPickZone?.(zone)}
                style={{ cursor: onPickZone ? "pointer" : "default" }}
              />
              <text x={zone.x + 6} y={zone.y + 16} fontSize="11" fill="#1c1915">
                {zone.label}
              </text>
            </g>
          ))}
          {placed.map((pin) => (
            <g key={pin.id} onClick={() => onPickPin?.(pin.id)} style={{ cursor: onPickPin ? "pointer" : "default" }}>
              <circle
                cx={pin.cx}
                cy={pin.cy}
                r={selectedId === pin.id ? 8 : 6}
                fill={FILL[pin.tier] ?? "#1a3348"}
                stroke={selectedId === pin.id ? "#1c1915" : "#fff"}
                strokeWidth="2"
              >
                <title>{pin.label}</title>
              </circle>
            </g>
          ))}
          <text x="16" y="632" fontSize="11" fill="#5c564c">
            Schematic stand-in, not to scale and not a CAD plan. Spaces are the ones named in simulated Quincy tickets.
          </text>
        </svg>
      </div>
      {onPickZone ? (
        <details>
          <summary className="small">Or pick a named space</summary>
          <div className="zone-list" aria-label="Spaces">
            {ZONES.map((zone) => (
              <button key={zone.id} type="button" className="mini" onClick={() => onPickZone(zone)}>
                {zone.label}
                {zone.floor >= 1 && zone.floor <= 3 ? ` · floor ${zone.floor}` : ""}
              </button>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
