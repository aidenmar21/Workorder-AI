import { affectedPoints, classifyText, issueById, TIER_RANK, type Issue, type Tier } from "./taxonomy";

/** Last DATE_OPENED in SIMULATED_work_orders.csv. Age for older tickets is frozen here. */
export const SCORE_AS_OF = "2026-11-29";

export const AGE_CAP = 20;

export type ScoreParts = {
  issue: Issue;
  tier: Tier;
  urgency: number;
  affected: number;
  condition: number;
  repeat: number;
  age: number;
  score: number;
  ageCapped: boolean;
  stale: boolean;
};

export function utcDay(iso: string): number {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function daysBetween(startIso: string, endIso: string): number {
  return Math.round((utcDay(endIso) - utcDay(startIso)) / 86_400_000);
}

export function addDays(iso: string, days: number): string {
  const next = new Date(utcDay(iso) + days * 86_400_000);
  return next.toISOString().slice(0, 10);
}

export function isoToday(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** +1 per day open, capped at 20. Tickets on or before 29 Nov 2026 use that as-of date. */
export function agePoints(dateOpened: string, today = isoToday()): number {
  const end = dateOpened <= SCORE_AS_OF ? SCORE_AS_OF : today;
  const days = daysBetween(dateOpened, end);
  return Math.max(0, Math.min(AGE_CAP, days));
}

export function conditionPoints(label: string | null | undefined): number {
  if (label === "Critical") return 20;
  if (label === "Poor") return 10;
  return 0;
}

/** +15 when another ticket of the same type at this building opened in the previous 30 days. */
export function repeatPoints(dateOpened: string, priorOpenDates: string[]): number {
  const start = addDays(dateOpened, -30);
  return priorOpenDates.some((opened) => opened >= start && opened < dateOpened) ? 15 : 0;
}

export function isStaleBacklog(dateOpened: string, status: string): boolean {
  return status !== "Closed" && dateOpened < "2026-01-01";
}

export function scoreParts(input: {
  description: string;
  issueId?: string | null;
  dateOpened: string;
  status?: string;
  conditionLabel?: string | null;
  priorSameTypeDates?: string[];
  today?: string;
  /** Room from a QR code or a floor-plan tap, used when the description does not name it. */
  room?: string | null;
}): ScoreParts {
  const issue = (input.issueId && issueById(input.issueId)) || classifyText(input.description);
  if (!issue) {
    throw new Error(`No issue type for: ${input.description}`);
  }
  const urgency = issue.urgency;
  const place = input.room ? `${input.description} room ${input.room}` : input.description;
  const affected = affectedPoints(place, issue);
  const condition = conditionPoints(input.conditionLabel);
  const repeat = repeatPoints(input.dateOpened, input.priorSameTypeDates ?? []);
  const rawAge = daysBetween(
    input.dateOpened,
    input.dateOpened <= SCORE_AS_OF ? SCORE_AS_OF : input.today ?? isoToday(),
  );
  const age = agePoints(input.dateOpened, input.today);
  return {
    issue,
    tier: issue.tier,
    urgency,
    affected,
    condition,
    repeat,
    age,
    score: urgency + affected + condition + repeat + age,
    ageCapped: rawAge > AGE_CAP,
    stale: isStaleBacklog(input.dateOpened, input.status ?? "Open"),
  };
}

/** Urgency tier first, then the score. Walking distance is intentionally absent. */
export function compareByPriority(
  a: { tier: Tier; score: number; id: string },
  b: { tier: Tier; score: number; id: string },
): number {
  const tier = TIER_RANK[a.tier] - TIER_RANK[b.tier];
  if (tier !== 0) return tier;
  if (a.score !== b.score) return b.score - a.score;
  return a.id.localeCompare(b.id);
}
