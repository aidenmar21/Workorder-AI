import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseCsvObjects } from "./csv";
import { rankBuilding, type RawTicket, type SystemRow } from "./rank";
import { procurementBand, recommend, SIMULATED_LABOR_RATE_USD, singleTicketEstimate } from "./sourcing";
import { issueById } from "./taxonomy";
import { lowestPriceQuote, lowestResponsibleQuote, simulatedRoster } from "./vendors";

describe("in-house vs outsource rule", () => {
  it("outsources licensed trades even when the ticket is cheap", () => {
    const elevator = recommend({
      issue: issueById("elevator")!,
      singleEstimateUsd: 400,
      conditionLabel: "Fair",
      systemRepairUsd: 272_000,
      sameTypeCount: 5,
      sameTypeOpen: 1,
      tradeOpen2026: 0,
    });
    expect(elevator.path).toBe("outsource");
    expect(elevator.estimateUsd).toBe(400);
    expect(elevator.procurement.quotesRequired).toBe(0);
    expect(elevator.ruleNotAField).toBe(true);

    const alarm = recommend({
      issue: issueById("fire-alarm")!,
      singleEstimateUsd: 380,
      conditionLabel: "Good",
      systemRepairUsd: 65_000,
      sameTypeCount: 3,
      sameTypeOpen: 0,
      tradeOpen2026: 0,
    });
    expect(alarm.path).toBe("outsource");
    expect(issueById("fire-door") && recommend({
      issue: issueById("fire-door")!,
      singleEstimateUsd: 400,
      conditionLabel: null,
      systemRepairUsd: null,
      sameTypeCount: 2,
      sameTypeOpen: 0,
      tradeOpen2026: 0,
    }).path).toBe("in-house");
  });

  it("turns a repeating Quincy steam-trap pattern into a campaign above $10,000", () => {
    const single = singleTicketEstimate(252, 2.95);
    expect(single).toBe(Math.round(252 + 2.95 * SIMULATED_LABOR_RATE_USD));
    expect(single).toBeLessThan(10_000);
    const result = recommend({
      issue: issueById("steam")!,
      singleEstimateUsd: single,
      conditionLabel: "Poor",
      systemRepairUsd: 3_768_000,
      sameTypeCount: 59,
      sameTypeOpen: 3,
      tradeOpen2026: 9,
    });
    expect(result.path).toBe("outsource");
    expect(result.campaign).toBe(true);
    expect(result.estimateUsd).toBe(18_500);
    expect(result.procurement.statute).toBe("c.149");
    expect(result.procurement.quotesRequired).toBe(3);
    expect(result.procurement.publicNotice).toBe(true);
    expect(result.reasons[0]).toMatch(/not a column/i);
  });

  it("keeps a boiler reset and a clogged drain in-house", () => {
    const reset = recommend({
      issue: issueById("boiler")!,
      singleEstimateUsd: 490,
      conditionLabel: "Good",
      systemRepairUsd: 210_000,
      sameTypeCount: 30,
      sameTypeOpen: 2,
      tradeOpen2026: 9,
    });
    expect(reset.path).toBe("in-house");
    expect(reset.estimateUsd).toBeLessThan(10_000);

    const drain = recommend({
      issue: issueById("roof-drain")!,
      singleEstimateUsd: 430,
      conditionLabel: "Poor",
      systemRepairUsd: 2_544_000,
      sameTypeCount: 15,
      sameTypeOpen: 1,
      tradeOpen2026: 1,
    });
    expect(drain.path).toBe("in-house");
    expect(drain.campaign).toBe(false);
  });

  it("outsources a jammed routine trade and a roof leak into occupied space", () => {
    const jammed = recommend({
      issue: issueById("no-heat")!,
      singleEstimateUsd: 450,
      conditionLabel: "Poor",
      systemRepairUsd: 3_768_000,
      sameTypeCount: 4,
      sameTypeOpen: 1,
      tradeOpen2026: 9,
    });
    expect(jammed.path).toBe("outsource");
    expect(jammed.campaign).toBe(false);
    expect(jammed.estimateUsd).toBe(450);
    expect(jammed.procurement.quotesRequired).toBe(0);

    const quiet = recommend({
      issue: issueById("no-heat")!,
      singleEstimateUsd: 450,
      conditionLabel: "Poor",
      systemRepairUsd: 3_768_000,
      sameTypeCount: 4,
      sameTypeOpen: 1,
      tradeOpen2026: 2,
    });
    expect(quiet.path).toBe("in-house");

    const leak = recommend({
      issue: issueById("roof-water")!,
      singleEstimateUsd: 500,
      conditionLabel: "Poor",
      systemRepairUsd: 2_544_000,
      sameTypeCount: 3,
      sameTypeOpen: 1,
      tradeOpen2026: 1,
    });
    expect(leak.path).toBe("outsource");
    expect(leak.estimateUsd).toBe(22_000);
  });

  it("applies the school-district $100,000 cap only on c.30B, and c.149 / c.30 bands on repair", () => {
    expect(procurementBand("c.149", 9_999).band).toBe("sound-practice");
    expect(procurementBand("c.149", 10_000)).toMatchObject({ band: "written-quotes", quotesRequired: 3, publicNotice: true });
    expect(procurementBand("c.149", 50_000).band).toBe("written-quotes");
    expect(procurementBand("c.149", 50_000.01).band).toBe("sealed-bids");
    expect(procurementBand("c.149", 150_000).band).toBe("sealed-bids");
    expect(procurementBand("c.149", 150_000.01).band).toBe("filed-sub-bids");
    expect(procurementBand("c.30B", 100_000)).toMatchObject({ band: "written-quotes", quotesRequired: 3 });
    expect(procurementBand("c.30B", 100_000.01).band).toBe("advertised-bids");
    expect(procurementBand("c.30-39M", 50_000).band).toBe("written-quotes");
    expect(procurementBand("c.30-39M", 50_000.01).band).toBe("sealed-bids");
    expect(procurementBand("c.30B", 20_000).schoolDistrictCapNote).toMatch(/\$100,000/);

    const snow = recommend({
      issue: issueById("snow")!,
      singleEstimateUsd: 470,
      conditionLabel: "Good",
      systemRepairUsd: 86_000,
      sameTypeCount: 5,
      sameTypeOpen: 1,
      tradeOpen2026: 1,
    });
    expect(snow.path).toBe("in-house");
    expect(snow.procurement.statute).toBe("c.30-39M");
  });

  it("asks the simulated roster and does not treat the cheapest firm as responsible", () => {
    const draft = simulatedRoster.solicit({
      workOrderId: "WO-S-015585",
      trade: "HVAC",
      scope: "Steam-trap campaign, rooms 310-313, Josiah Quincy Elementary",
      estimateUsd: 18_500,
      licensedJob: false,
      quotedOn: "2026-12-05",
    });
    expect(draft.simulated).toBe(true);
    expect(draft.solicited).toHaveLength(3);
    expect(draft.quotes.every((quote) => quote.address.length > 0)).toBe(true);
    const cheapest = lowestPriceQuote(draft.quotes);
    const responsible = lowestResponsibleQuote(draft.quotes);
    expect(cheapest?.vendorId).toBe("low-bid");
    expect(cheapest?.responsible).toBe(false);
    expect(responsible?.vendorId).toBe("harbor");
    expect(responsible?.amountUsd).toBeGreaterThan(cheapest!.amountUsd);
  });

  it("recommends outsource for the real Quincy steam-trap ticket and in-house for the boiler reset", () => {
    const root = path.join(__dirname, "..", "..");
    const tickets = parseCsvObjects(readFileSync(path.join(root, "data/SIMULATED_work_orders.csv"), "utf8"));
    const systems = parseCsvObjects(readFileSync(path.join(root, "data/SIMULATED_building_systems.csv"), "utf8"));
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
        origin: "seed",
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
    const ranked = rankBuilding(raw, systemRows, "2026-12-05");
    const steam = ranked.find((ticket) => ticket.id === "WO-S-015585");
    const boiler = ranked.find((ticket) => ticket.id === "WO-S-015588");
    const lights = ranked.find((ticket) => ticket.id === "WO-S-015797");
    expect(steam?.recommendation.path).toBe("outsource");
    expect(steam?.recommendation.estimateUsd).toBeGreaterThanOrEqual(10_000);
    expect(boiler?.recommendation.path).toBe("in-house");
    expect(lights?.recommendation.path).toBe("in-house");
    expect(lights?.recommendation.estimateUsd).toBeLessThan(10_000);
  });
});
