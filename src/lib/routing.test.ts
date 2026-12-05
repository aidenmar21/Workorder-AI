import { describe, expect, it } from "vitest";
import { locate } from "./floorplan";
import { compareByPriority } from "./priority";
import { routeOrder, travelDistance } from "./routing";

describe("routing order", () => {
  it("walks nearest-next and ignores priority", () => {
    const boiler = { id: "boiler", x: 40, y: 400, floor: 1, tier: "health" as const, score: 146 };
    const steam = { id: "steam", x: 120, y: 180, floor: 3, tier: "health" as const, score: 140 };
    const lights = { id: "lights", x: 90, y: 180, floor: 2, tier: "ops" as const, score: 55 };
    const jobs = [boiler, steam, lights];
    const priority = [...jobs].sort(compareByPriority).map((job) => job.id);
    expect(priority).toEqual(["boiler", "steam", "lights"]);

    const start = { x: 130, y: 180, floor: 3 };
    const route = routeOrder(start, jobs).map((job) => job.id);
    expect(route).toEqual(["steam", "lights", "boiler"]);
    expect(route).not.toEqual(priority);
    expect(travelDistance(start, steam)).toBeLessThan(travelDistance(start, lights));
    expect(travelDistance(start, lights)).toBeLessThan(travelDistance(start, boiler));
  });

  it("places Quincy rooms 310-313 on floor 3, nearer to each other than to room 209", () => {
    const trap = locate("Radiators cold in rooms 310-313; steam trap suspected");
    const next = locate("Radiators cold in rooms 312-315; steam trap suspected");
    const lights = locate("Lights out in room 209");
    expect(trap.floor).toBe(3);
    expect(lights.floor).toBe(2);
    const start = { x: trap.x, y: trap.y, floor: 3 };
    const route = routeOrder(start, [
      { ...lights, id: "lights" },
      { ...next, id: "trap" },
    ]).map((job) => job.id);
    expect(route[0]).toBe("trap");
  });
});
