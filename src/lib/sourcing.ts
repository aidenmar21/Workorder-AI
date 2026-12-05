import type { Issue, Statute } from "./taxonomy";

/**
 * Labor rate is not in the ticket file. It is a labeled simulated assumption
 * used only to turn median hours into a job estimate.
 */
export const SIMULATED_LABOR_RATE_USD = 85;

/** Open 2026 tickets of one trade at one building. At or above this, the shop is jammed. */
export const JAM_THRESHOLD = 8;

/**
 * Simulated campaign allowances. These are not bids and not the system repair
 * cost. They exist so a repeating distribution or roof-leak job can cross
 * $10,000 even though historical ticket material stays under $2,000.
 */
export const SIMULATED_CAMPAIGN_USD: Record<string, number> = {
  steam: 18_500,
  uneven: 18_500,
  "roof-water": 22_000,
};

export const SCHOOL_DISTRICT_CAP_NOTE =
  "M.G.L. c.30B §4 lets a municipal or regional school district use written quotations up to $100,000. Other municipal departments stop at $50,000. BPS is a school district, so the $100,000 figure applies when the district is buying a supply or service. Building repair follows c.149, which leaves the written-response band at $50,000. Award goes to the lowest responsible quotation. A person decides. The model does not award.";

export type ProcurementBandId =
  | "sound-practice"
  | "written-quotes"
  | "sealed-bids"
  | "advertised-bids"
  | "filed-sub-bids";

export type ProcurementBand = {
  statute: Statute;
  band: ProcurementBandId;
  quotesRequired: number;
  publicNotice: boolean;
  summary: string;
  schoolDistrictCapNote: string;
};

export function procurementBand(statute: Statute, estimateUsd: number): ProcurementBand {
  const schoolDistrictCapNote = SCHOOL_DISTRICT_CAP_NOTE;
  if (estimateUsd < 10_000) {
    return {
      statute,
      band: "sound-practice",
      quotesRequired: 0,
      publicNotice: false,
      schoolDistrictCapNote,
      summary:
        "Under $10,000: sound business practices, and a written record if anyone is asked for a price. Three quotes are not required by the statute.",
    };
  }
  if (statute === "c.30B") {
    if (estimateUsd <= 100_000) {
      return {
        statute,
        band: "written-quotes",
        quotesRequired: 3,
        publicNotice: false,
        schoolDistrictCapNote,
        summary:
          "$10,000 to $100,000, school district, c.30B §4: written quotations from at least three vendors who customarily sell the supply or service. Keep who was asked, their addresses, the purchase description, and the date and amount of each quote.",
      };
    }
    return {
      statute,
      band: "advertised-bids",
      quotesRequired: 3,
      publicNotice: true,
      schoolDistrictCapNote,
      summary: "Over $100,000: advertised bids under c.30B §5. The school-district written-quote ceiling is $100,000.",
    };
  }
  if (statute === "c.30-39M") {
    if (estimateUsd <= 50_000) {
      return {
        statute,
        band: "written-quotes",
        quotesRequired: 3,
        publicNotice: true,
        schoolDistrictCapNote,
        summary:
          "$10,000 to $50,000, c.30 §39M: public notification and written responses from at least three persons. Notice may be skipped when at least two written responses come from a statewide or blanket vendor list.",
      };
    }
    return {
      statute,
      band: "sealed-bids",
      quotesRequired: 3,
      publicNotice: true,
      schoolDistrictCapNote,
      summary: "Over $50,000: the competitive bid procedure in c.30 §39M.",
    };
  }
  if (estimateUsd <= 50_000) {
    return {
      statute: "c.149",
      band: "written-quotes",
      quotesRequired: 3,
      publicNotice: true,
      schoolDistrictCapNote,
      summary:
        "Building repair $10,000 to $50,000, c.149 §44A: public notification, a scope of work, and written responses from at least three persons who customarily do the work. Award to the responsible person at the lowest price.",
    };
  }
  if (estimateUsd <= 150_000) {
    return {
      statute: "c.149",
      band: "sealed-bids",
      quotesRequired: 3,
      publicNotice: true,
      schoolDistrictCapNote,
      summary: "$50,000.01 to $150,000: competitive sealed bids following c.30 §39M.",
    };
  }
  return {
    statute: "c.149",
    band: "filed-sub-bids",
    quotesRequired: 3,
    publicNotice: true,
    schoolDistrictCapNote,
    summary: "Over $150,000: the formal c.149 filed-sub-bid process. Roof, boiler, elevator, and fire-protection capital jobs usually sit here, not under c.30B.",
  };
}

const SLA_DAYS: Record<string, number> = {
  life: 1,
  security: 1,
  health: 2,
  access: 3,
  ops: 5,
  cosmetic: 10,
};

/** Simulated target, not a promise. Backlog adds a little time when the trade is busy. */
export function etaDays(tier: string, tradeOpen2026: number): number {
  return (SLA_DAYS[tier] ?? 5) + Math.min(8, Math.floor(tradeOpen2026 / 3));
}

export type Recommendation = {
  path: "in-house" | "outsource";
  /** True when the path came from a rule in this file, which it always does. */
  ruleNotAField: true;
  campaign: boolean;
  reasons: string[];
  estimateUsd: number;
  singleEstimateUsd: number;
  estimateBasis: string;
  procurement: ProcurementBand;
  systemRepairUsd: number | null;
  conditionLabel: string | null;
  laborHours: number;
  materialUsd: number;
  laborCostUsd: number;
  etaDays: number;
  crew: string;
};

function isCampaign(issue: Issue, conditionLabel: string | null, sameTypeCount: number, sameTypeOpen: number): boolean {
  if (!issue.campaign) return false;
  if (conditionLabel !== "Poor" && conditionLabel !== "Critical") return false;
  if (issue.id === "roof-water") return true;
  return sameTypeCount >= 10 || sameTypeOpen >= 2;
}

/**
 * In-house or outsource. The work-order file has no such column. Do not infer
 * it from material cost: every recorded material amount is under $2,000.
 */
export function recommend(input: {
  issue: Issue;
  singleEstimateUsd: number;
  conditionLabel: string | null;
  systemRepairUsd: number | null;
  sameTypeCount: number;
  sameTypeOpen: number;
  tradeOpen2026: number;
  medianHours?: number;
  medianMaterialUsd?: number;
}): Recommendation {
  const campaign = isCampaign(input.issue, input.conditionLabel, input.sameTypeCount, input.sameTypeOpen);
  const campaignUsd = SIMULATED_CAMPAIGN_USD[input.issue.id] ?? 0;
  const estimateUsd = campaign ? Math.max(input.singleEstimateUsd, campaignUsd) : input.singleEstimateUsd;
  const procurement = procurementBand(input.issue.statute, estimateUsd);
  const jammed = input.tradeOpen2026 >= JAM_THRESHOLD;
  const repair =
    input.systemRepairUsd != null
      ? `The simulated system repair is $${Math.round(input.systemRepairUsd).toLocaleString("en-US")}. That is a capital figure, not this work order.`
      : "No matching system row.";
  const conditionBit = input.conditionLabel
    ? `Matched system condition is ${input.conditionLabel}.`
    : "No system condition is matched to this type.";

  const reasons: string[] = [
    "Rule, not a column. SIMULATED_work_orders.csv has no in-house or contractor field.",
  ];
  let path: Recommendation["path"] = "in-house";

  if (input.issue.licensed) {
    path = "outsource";
    reasons.push(
      `${input.issue.label} is treated as a licensed trade (elevator, wheelchair lift, fire alarm, or sprinkler). No staffing file shows those licenses in-house, so the default is a contractor regardless of the ticket's material cost.`,
    );
  } else if (campaign) {
    path = "outsource";
    reasons.push(
      `${input.issue.label} is a repeating campaign on a ${input.conditionLabel} system (${input.sameTypeCount} tickets of this type at the building, ${input.sameTypeOpen} not closed). The simulated campaign estimate is $${estimateUsd.toLocaleString("en-US")}, above $10,000, even though past ticket material is far below that.`,
    );
  } else if (estimateUsd >= 10_000) {
    path = "outsource";
    reasons.push(`The estimated job is $${estimateUsd.toLocaleString("en-US")}, which is at least $10,000.`);
  } else if (jammed && !input.issue.reset && input.issue.tier !== "life") {
    path = "outsource";
    reasons.push(
      `${input.issue.trade} has ${input.tradeOpen2026} tickets opened in 2026 that are still not closed at this building (jammed at ${JAM_THRESHOLD} or more). The dollar estimate stays under $10,000, so three quotes are not legally required, but the shop does not have room for another routine call.`,
    );
  } else if (input.issue.reset) {
    reasons.push(
      "In-house first. A boiler reset is a short job. The heating plant being Good means this ticket is not a plant replacement. An elevated HVAC backlog does not move a reset to a contractor.",
    );
  } else {
    reasons.push(
      `In-house. Routine ${input.issue.trade.toLowerCase()} work under $10,000 stays with district staff when the trade is not jammed and the job is not a licensed trade or a capital campaign.`,
    );
  }

  reasons.push(conditionBit, repair, procurement.summary);

  const estimateBasis = campaign
    ? `Simulated campaign allowance of $${campaignUsd.toLocaleString("en-US")}, not a bid. Single-ticket estimate from median material plus ${SIMULATED_LABOR_RATE_USD}/hour simulated labor was $${Math.round(input.singleEstimateUsd).toLocaleString("en-US")}.`
    : `Simulated single-ticket estimate: median material of closed tickets of this type, plus median hours times $${SIMULATED_LABOR_RATE_USD}/hour. The labor rate is not in the file.`;

  const laborHours = input.medianHours ?? 2.5;
  const laborCostUsd = Math.round(laborHours * SIMULATED_LABOR_RATE_USD);
  const materialUsd = input.medianMaterialUsd ?? Math.max(0, Math.round(input.singleEstimateUsd - laborCostUsd));
  return {
    path,
    ruleNotAField: true,
    campaign,
    reasons,
    estimateUsd,
    singleEstimateUsd: input.singleEstimateUsd,
    estimateBasis,
    procurement,
    systemRepairUsd: input.systemRepairUsd,
    conditionLabel: input.conditionLabel,
    laborHours,
    materialUsd,
    laborCostUsd,
    etaDays: etaDays(input.issue.tier, input.tradeOpen2026),
    crew: laborHours > 4 ? `2 ${input.issue.trade} technicians` : `1 ${input.issue.trade} technician`,
  };
}

export function singleTicketEstimate(medianMaterial: number, medianHours: number): number {
  return Math.round(medianMaterial + medianHours * SIMULATED_LABOR_RATE_USD);
}
