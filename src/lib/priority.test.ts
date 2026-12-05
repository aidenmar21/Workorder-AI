import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseCsvObjects } from "./csv";
import { nearestBuilding } from "./geo";
import { rankBuilding, type RawTicket, type SystemRow } from "./rank";
import {
  agePoints,
  compareByPriority,
  conditionPoints,
  repeatPoints,
  scoreParts,
} from "./priority";
import { affectedPoints, classifyText } from "./taxonomy";

const root = path.join(__dirname, "..", "..");

function loadQuincy() {
  const tickets = parseCsvObjects(readFileSync(path.join(root, "data/SIMULATED_work_orders.csv"), "utf8"));
  const systems = parseCsvObjects(readFileSync(path.join(root, "data/SIMULATED_building_systems.csv"), "utf8"));
  const buildings = parseCsvObjects(readFileSync(path.join(root, "data/DERIVED_school_buildings.csv"), "utf8"));
  const raw: RawTicket[] = tickets
    .filter((row) => row.BUILDING_ID === "BPS-123")
    .map((row) => ({
      id: row.WORK_ORDER_ID,
      buildingId: row.BUILDING_ID,
      dateOpened: row.DATE_OPENED,
      trade: row.TRADE,
      filePriority: row.PRIORITY,
      description: row.DESCRIPTION,
      status: row.STATUS,
      dateClosed: row.DATE_CLOSED || null,
      laborHours: row.LABOR_HOURS ? Number(row.LABOR_HOURS) : null,
      materialCostUsd: row.MATERIAL_COST_USD ? Number(row.MATERIAL_COST_USD) : null,
      source: row.SOURCE,
      origin: "seed" as const,
      issueId: null,
      room: null,
      zoneId: null,
      classifier: null,
    }));
  const systemRows: SystemRow[] = systems
    .filter((row) => row.BUILDING_ID === "BPS-123")
    .map((row) => ({
      system: row.SYSTEM,
      conditionLabel: row.CONDITION_LABEL,
      repairCostUsd: row.REPAIR_COST_USD ? Number(row.REPAIR_COST_USD) : null,
      deficiency: row.DEFICIENCY,
      source: row.SOURCE,
    }));
  return { raw, systemRows, buildings };
}

describe("priority score", () => {
  it("scores the four worked Quincy examples", () => {
    const boiler = scoreParts({
      description: "Boiler lockout - reset needed",
      dateOpened: "2026-11-18",
      conditionLabel: "Good",
      priorSameTypeDates: ["2026-11-13"],
      status: "Waiting on parts",
    });
    expect(boiler).toMatchObject({ urgency: 80, affected: 40, condition: 0, repeat: 15, age: 11, score: 146, tier: "health" });

    const steam = scoreParts({
      description: "Radiators cold in rooms 310-313; steam trap suspected",
      dateOpened: "2026-09-16",
      conditionLabel: "Poor",
      priorSameTypeDates: ["2026-09-14"],
      status: "Open",
    });
    expect(steam).toMatchObject({ urgency: 80, affected: 15, condition: 10, repeat: 15, age: 20, score: 140, tier: "health" });
    expect(steam.ageCapped).toBe(true);

    const drain = scoreParts({
      description: "Roof drain clogged",
      dateOpened: "2026-10-24",
      conditionLabel: "Poor",
      priorSameTypeDates: [],
      status: "Assigned",
    });
    expect(drain).toMatchObject({ urgency: 40, affected: 15, condition: 10, repeat: 0, age: 20, score: 85, tier: "ops" });

    const lights = scoreParts({
      description: "Lights out in room 209",
      dateOpened: "2026-11-29",
      conditionLabel: "Fair",
      priorSameTypeDates: [],
      status: "Open",
    });
    expect(lights).toMatchObject({ urgency: 40, affected: 15, condition: 0, repeat: 0, age: 0, score: 55, tier: "ops" });

    const order = [
      { ...boiler, id: "WO-S-015588" },
      { ...steam, id: "WO-S-015585" },
      { ...drain, id: "WO-S-015664" },
      { ...lights, id: "WO-S-015797" },
    ].sort(compareByPriority);
    expect(order.map((item) => item.id)).toEqual([
      "WO-S-015588",
      "WO-S-015585",
      "WO-S-015664",
      "WO-S-015797",
    ]);
  });

  it("ranks a front door that will not lock above a closet door", () => {
    const front = classifyText("Exterior door at the main entrance will not lock");
    const closet = classifyText("Door hardware broken in a storage closet");
    expect(front?.tier).toBe("security");
    expect(closet?.tier).toBe("ops");
    expect(affectedPoints("Exterior door at the main entrance will not lock", front!)).toBe(10);
    expect(affectedPoints("Door hardware broken in a storage closet", closet!)).toBe(0);

    const frontScore = scoreParts({
      description: "Exterior door at the main entrance will not lock",
      dateOpened: "2026-11-29",
      conditionLabel: "Poor",
    });
    const closetScore = scoreParts({
      description: "Door hardware broken in a storage closet",
      dateOpened: "2021-12-01",
      conditionLabel: null,
      status: "Open",
    });
    expect(frontScore.score).toBe(110);
    expect(closetScore.score).toBe(60);
    expect(closetScore.ageCapped).toBe(true);
    expect(
      compareByPriority({ ...frontScore, id: "front" }, { ...closetScore, id: "closet" }),
    ).toBeLessThan(0);

    // Tier wins even when the closet's number is larger.
    expect(
      compareByPriority(
        { tier: "security", score: 90, id: "front" },
        { tier: "ops", score: 200, id: "closet" },
      ),
    ).toBeLessThan(0);
  });

  it("keeps a year-old heat ticket from sorting above a new life-safety ticket", () => {
    const alarm = scoreParts({
      description: "Exit sign out at stair 2",
      dateOpened: "2026-11-29",
      conditionLabel: null,
    });
    const oldBoiler = scoreParts({
      description: "Boiler lockout - reset needed",
      dateOpened: "2021-12-04",
      conditionLabel: "Good",
      priorSameTypeDates: ["2021-11-20"],
      status: "Waiting on parts",
    });
    expect(alarm.urgency).toBe(100);
    expect(oldBoiler.age).toBe(20);
    expect(oldBoiler.score).toBeGreaterThan(alarm.score);
    expect(compareByPriority({ ...alarm, id: "alarm" }, { ...oldBoiler, id: "old" })).toBeLessThan(0);
  });

  it("caps age and counts a repeat only inside the prior 30 days", () => {
    expect(agePoints("2026-11-18")).toBe(11);
    expect(agePoints("2026-11-29")).toBe(0);
    expect(agePoints("2026-12-05", "2026-12-05")).toBe(0);
    expect(agePoints("2021-12-04")).toBe(20);
    expect(repeatPoints("2026-11-18", ["2026-11-13"])).toBe(15);
    expect(repeatPoints("2026-11-18", ["2026-10-19"])).toBe(15);
    expect(repeatPoints("2026-11-18", ["2026-10-18"])).toBe(0);
    expect(repeatPoints("2026-11-18", ["2026-11-18"])).toBe(0);
    expect(conditionPoints("Critical")).toBe(20);
    expect(conditionPoints("Poor")).toBe(10);
    expect(conditionPoints("Fair")).toBe(0);
    expect(conditionPoints("Good")).toBe(0);
  });

  it("does not read distance into the score", () => {
    const left = scoreParts({
      description: "Lights out in room 209",
      dateOpened: "2026-11-29",
      conditionLabel: "Fair",
    });
    const right = scoreParts({
      description: "Lights out in room 209",
      dateOpened: "2026-11-29",
      conditionLabel: "Fair",
    });
    expect(left.score).toBe(right.score);
    expect(Object.keys(left)).not.toContain("distance");
  });

  it("matches the real Quincy rows, including sort order", () => {
    const { raw, systemRows } = loadQuincy();
    const ranked = rankBuilding(raw, systemRows, "2026-12-05");
    const byId = new Map(ranked.map((ticket) => [ticket.id, ticket]));
    expect(byId.get("WO-S-015588")?.score.score).toBe(146);
    expect(byId.get("WO-S-015585")?.score.score).toBe(140);
    expect(byId.get("WO-S-015664")?.score.score).toBe(85);
    expect(byId.get("WO-S-015797")?.score.score).toBe(55);

    const recent = ranked.filter((ticket) => ticket.status !== "Closed" && ticket.dateOpened >= "2026-01-01");
    expect(recent[0]?.id).toBe("WO-S-015588");
    expect(recent.map((ticket) => ticket.id)).toEqual(
      expect.arrayContaining(["WO-S-015588", "WO-S-015585", "WO-S-015664", "WO-S-015797"]),
    );
    const ids = recent.map((ticket) => ticket.id);
    expect(ids.indexOf("WO-S-015588")).toBeLessThan(ids.indexOf("WO-S-015585"));
    expect(ids.indexOf("WO-S-015585")).toBeLessThan(ids.indexOf("WO-S-015664"));
    expect(ids.indexOf("WO-S-015664")).toBeLessThan(ids.indexOf("WO-S-015797"));
    expect(byId.get("WO-S-015496")?.score.stale).toBe(true);
    expect(byId.get("WO-S-015588")?.score.stale).toBe(false);
  });

  it("confirms Quincy from its own published coordinate and does not add the modular enrollment", () => {
    const { buildings } = loadQuincy();
    const quincy = buildings.find((row) => row.BUILDING_ID === "BPS-123")!;
    const upper = buildings.find((row) => row.BUILDING_ID === "BPS-126")!;
    expect(quincy.ENROLLMENT_SY2026).toBe(upper.ENROLLMENT_SY2026);
    const nearest = nearestBuilding(
      Number(quincy.LAT),
      Number(quincy.LON),
      buildings.map((row) => ({
        id: row.BUILDING_ID,
        name: row.SCHOOL_NAME_BUILDBPS,
        lat: Number(row.LAT),
        lon: Number(row.LON),
      })),
    );
    expect(nearest?.building.id).toBe("BPS-123");
  });
});
