import { locate } from "./floorplan";
import { compareByPriority, scoreParts } from "./priority";
import { recommend, singleTicketEstimate, type Recommendation } from "./sourcing";
import { classifyText, issueById, type Issue, type Trade } from "./taxonomy";

export type RawTicket = {
  id: string;
  buildingId: string;
  dateOpened: string;
  trade: string;
  filePriority: string;
  description: string;
  status: string;
  dateClosed: string | null;
  laborHours: number | null;
  materialCostUsd: number | null;
  source: string;
  origin: "seed" | "report";
  issueId: string | null;
  room: string | null;
  zoneId: string | null;
  classifier: string | null;
};

export type SystemRow = {
  system: string;
  conditionLabel: string;
  repairCostUsd: number | null;
  deficiency: string;
  source: string;
};

export type RankedTicket = RawTicket & {
  score: ReturnType<typeof scoreParts>;
  recommendation: Recommendation;
  point: { x: number; y: number; floor: number };
  issue: Issue;
};

const KNOWN_TRADES = new Set<Trade>([
  "HVAC",
  "Plumbing",
  "Electrical",
  "Carpentry",
  "Grounds",
  "Roofing",
  "Life safety",
  "Elevator",
]);

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function resolveIssue(ticket: RawTicket): Issue | null {
  if (ticket.issueId) {
    const chosen = issueById(ticket.issueId);
    if (chosen) return chosen;
  }
  return classifyText(ticket.description);
}

export function rankBuilding(tickets: RawTicket[], systems: SystemRow[], today?: string): RankedTicket[] {
  const systemByName = new Map(systems.map((system) => [system.system, system]));
  const prepared = tickets.map((ticket) => ({ ticket, issue: resolveIssue(ticket) }));

  const datesByType = new Map<string, string[]>();
  const materialsByType = new Map<string, number[]>();
  const hoursByType = new Map<string, number[]>();
  const openByTrade = new Map<string, number>();
  const countByType = new Map<string, number>();
  const openByType = new Map<string, number>();

  for (const { ticket, issue } of prepared) {
    if (!issue) continue;
    const dates = datesByType.get(issue.id) ?? [];
    dates.push(ticket.dateOpened);
    datesByType.set(issue.id, dates);
    countByType.set(issue.id, (countByType.get(issue.id) ?? 0) + 1);
    if (ticket.status !== "Closed") {
      openByType.set(issue.id, (openByType.get(issue.id) ?? 0) + 1);
      if (ticket.dateOpened >= "2026-01-01") {
        openByTrade.set(ticket.trade, (openByTrade.get(ticket.trade) ?? 0) + 1);
      }
    } else {
      if (ticket.materialCostUsd != null) {
        const bucket = materialsByType.get(issue.id) ?? [];
        bucket.push(ticket.materialCostUsd);
        materialsByType.set(issue.id, bucket);
      }
      if (ticket.laborHours != null) {
        const bucket = hoursByType.get(issue.id) ?? [];
        bucket.push(ticket.laborHours);
        hoursByType.set(issue.id, bucket);
      }
    }
  }

  const ranked: RankedTicket[] = [];
  for (const { ticket, issue } of prepared) {
    if (!issue) continue;
    const system = issue.system ? systemByName.get(issue.system) : undefined;
    // repeatPoints counts only dates strictly before this ticket, so including
    // this row's own date does not award a repeat to itself.
    const parts = scoreParts({
      description: ticket.description,
      issueId: issue.id,
      dateOpened: ticket.dateOpened,
      status: ticket.status,
      conditionLabel: system?.conditionLabel ?? null,
      priorSameTypeDates: datesByType.get(issue.id) ?? [],
      today,
      room: ticket.room,
    });
    const materialMedian = median(materialsByType.get(issue.id) ?? []) ?? 210;
    const hoursMedian = median(hoursByType.get(issue.id) ?? []) ?? 2.5;
    const single = singleTicketEstimate(materialMedian, hoursMedian);
    const recommendation = recommend({
      issue,
      singleEstimateUsd: single,
      conditionLabel: system?.conditionLabel ?? null,
      systemRepairUsd: system?.repairCostUsd ?? null,
      sameTypeCount: countByType.get(issue.id) ?? 0,
      sameTypeOpen: openByType.get(issue.id) ?? 0,
      tradeOpen2026: openByTrade.get(ticket.trade) ?? 0,
      medianHours: hoursMedian,
      medianMaterialUsd: materialMedian,
    });
    const point = locate(ticket.description, ticket.room, ticket.zoneId);
    const trade = KNOWN_TRADES.has(ticket.trade as Trade) ? ticket.trade : issue.trade;
    ranked.push({
      ...ticket,
      trade,
      score: parts,
      recommendation,
      point: { x: point.x, y: point.y, floor: point.floor },
      issue,
    });
  }

  ranked.sort((a, b) => compareByPriority({ ...a.score, id: a.id }, { ...b.score, id: b.id }));
  return ranked;
}
