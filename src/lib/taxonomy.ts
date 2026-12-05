/**
 * Issue types taken from DESCRIPTION text in SIMULATED_work_orders.csv.
 * Urgency tiers follow the team's priority formula. The in-house / outsource
 * column in the plan is guidance for the sourcing rule, not a file field.
 */

export const TRADES = [
  "HVAC",
  "Plumbing",
  "Electrical",
  "Carpentry",
  "Grounds",
  "Roofing",
  "Life safety",
  "Elevator",
] as const;

export type Trade = (typeof TRADES)[number];

export type Tier = "life" | "security" | "health" | "access" | "ops" | "cosmetic";

export type Statute = "c.149" | "c.30-39M" | "c.30B";

export type Issue = {
  id: string;
  label: string;
  trade: Trade;
  tier: Tier;
  /** U in the score. Life safety 100, security 90, health/heat/water 80, accessibility 70, operations 40, cosmetic 15. */
  urgency: number;
  /** SYSTEM name in SIMULATED_building_systems.csv, when this ticket type maps to one. */
  system: string | null;
  /** Licensed trade the district has not shown it staffs. Always outsource. */
  licensed: boolean;
  /** Short reset, kept in-house even when the trade backlog is jammed. */
  reset: boolean;
  /** May become a campaign when the matched system is Poor or Critical. */
  campaign: boolean;
  statute: Statute;
};

export const TIER_LABEL: Record<Tier, string> = {
  life: "Life safety",
  security: "Security",
  health: "Health / heat / water",
  access: "Accessibility",
  ops: "Operations / comfort",
  cosmetic: "Cosmetic",
};

/** Lower rank sorts first. Distance is not a tier and is not a score term. */
export const TIER_RANK: Record<Tier, number> = {
  life: 0,
  security: 1,
  health: 2,
  access: 3,
  ops: 4,
  cosmetic: 5,
};

const ISSUES: Issue[] = [
  {
    id: "fire-alarm",
    label: "Fire alarm trouble",
    trade: "Life safety",
    tier: "life",
    urgency: 100,
    system: "Fire alarm & life safety",
    licensed: true,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "sprinkler",
    label: "Sprinkler damage",
    trade: "Life safety",
    tier: "life",
    urgency: 100,
    system: "Fire sprinklers",
    licensed: true,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "fire-door",
    label: "Fire door not closing",
    trade: "Life safety",
    tier: "life",
    urgency: 100,
    system: null,
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "exit-sign",
    label: "Exit sign out",
    trade: "Electrical",
    tier: "life",
    urgency: 100,
    system: null,
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "snow",
    label: "Snow or ice at main entrance",
    trade: "Grounds",
    tier: "life",
    urgency: 100,
    system: "Site paving, play areas & drainage",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.30-39M",
  },
  {
    id: "trip",
    label: "Trip hazard in play yard",
    trade: "Grounds",
    tier: "life",
    urgency: 100,
    system: "Site paving, play areas & drainage",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.30-39M",
  },
  {
    id: "lift",
    label: "Wheelchair lift stuck",
    trade: "Elevator",
    tier: "access",
    urgency: 70,
    system: "Elevator / vertical access",
    licensed: true,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "elevator",
    label: "Elevator out of service",
    trade: "Elevator",
    tier: "access",
    urgency: 70,
    system: "Elevator / vertical access",
    licensed: true,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "exterior-lock",
    label: "Exterior door will not lock",
    trade: "Carpentry",
    tier: "security",
    urgency: 90,
    system: "Secure entry",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "boiler",
    label: "Boiler lockout, reset needed",
    trade: "HVAC",
    tier: "health",
    urgency: 80,
    system: "Boiler / heating plant",
    licensed: false,
    reset: true,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "uneven",
    label: "Uneven heat, boiler running normally",
    trade: "HVAC",
    tier: "health",
    urgency: 80,
    system: "Heating distribution (piping, radiators)",
    licensed: false,
    reset: false,
    campaign: true,
    statute: "c.149",
  },
  {
    id: "steam",
    label: "Radiators cold or failed steam trap",
    trade: "HVAC",
    tier: "health",
    urgency: 80,
    system: "Heating distribution (piping, radiators)",
    licensed: false,
    reset: false,
    campaign: true,
    statute: "c.149",
  },
  {
    id: "no-heat",
    label: "No heat in a room",
    trade: "HVAC",
    tier: "health",
    urgency: 80,
    system: "Heating distribution (piping, radiators)",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "roof-water",
    label: "Roof leak into occupied space",
    trade: "Roofing",
    tier: "health",
    urgency: 80,
    system: "Roof",
    licensed: false,
    reset: false,
    campaign: true,
    statute: "c.149",
  },
  {
    id: "toilet",
    label: "Toilet clogged",
    trade: "Plumbing",
    tier: "health",
    urgency: 80,
    system: "Toilets & plumbing fixtures",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "low-water",
    label: "Low water pressure",
    trade: "Plumbing",
    tier: "health",
    urgency: 80,
    system: "Plumbing distribution",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "sink",
    label: "Sink leaking",
    trade: "Plumbing",
    tier: "health",
    urgency: 80,
    system: "Toilets & plumbing fixtures",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "roof-drain",
    label: "Roof drain clogged",
    trade: "Roofing",
    tier: "ops",
    urgency: 40,
    system: "Roof",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "rad-leak",
    label: "Radiator leaking",
    trade: "HVAC",
    tier: "ops",
    urgency: 40,
    system: "Heating distribution (piping, radiators)",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "too-hot",
    label: "Room too hot or valve stuck",
    trade: "HVAC",
    tier: "ops",
    urgency: 40,
    system: "Heating distribution (piping, radiators)",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "bottle",
    label: "Bottle filler not working",
    trade: "Plumbing",
    tier: "ops",
    urgency: 40,
    system: "Toilets & plumbing fixtures",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "fence",
    label: "Fence damaged at perimeter",
    trade: "Grounds",
    tier: "ops",
    urgency: 40,
    system: "Site paving, play areas & drainage",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.30-39M",
  },
  {
    id: "door",
    label: "Door hardware broken",
    trade: "Carpentry",
    tier: "ops",
    urgency: 40,
    system: null,
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "lights",
    label: "Lights out",
    trade: "Electrical",
    tier: "ops",
    urgency: 40,
    system: "Lighting",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "outlet",
    label: "Outlet not working",
    trade: "Electrical",
    tier: "ops",
    urgency: 40,
    system: "Electrical service & distribution",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "breaker",
    label: "Breaker tripping",
    trade: "Electrical",
    tier: "ops",
    urgency: 40,
    system: "Electrical service & distribution",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "thermostat",
    label: "Thermostat not responding",
    trade: "HVAC",
    tier: "ops",
    urgency: 40,
    system: "Controls / building automation",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "window",
    label: "Window will not close",
    trade: "Carpentry",
    tier: "ops",
    urgency: 40,
    system: "Windows & exterior doors",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "ceiling",
    label: "Broken ceiling tile",
    trade: "Carpentry",
    tier: "cosmetic",
    urgency: 15,
    system: null,
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "ventilator",
    label: "Unit ventilator noisy",
    trade: "HVAC",
    tier: "cosmetic",
    urgency: 15,
    system: "Ventilation / air handling",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "iaq",
    label: "Indoor air concern",
    trade: "HVAC",
    tier: "health",
    urgency: 80,
    system: "Ventilation / air handling",
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "general",
    label: "General repair",
    trade: "Carpentry",
    tier: "ops",
    urgency: 40,
    system: null,
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.149",
  },
  {
    id: "pests",
    label: "Pest report",
    trade: "Grounds",
    tier: "ops",
    urgency: 40,
    system: null,
    licensed: false,
    reset: false,
    campaign: false,
    statute: "c.30-39M",
  },
];

const BY_ID = new Map(ISSUES.map((issue) => [issue.id, issue]));

export function listIssues(): Issue[] {
  return ISSUES;
}

export function issueById(id: string): Issue | null {
  return BY_ID.get(id) ?? null;
}

type Rule = { id: string; test: (text: string) => boolean };

/** Longer, more specific phrases win. Order is the taxonomy, not the file's Emergency tag. */
const RULES: Rule[] = [
  { id: "fire-alarm", test: (t) => t.includes("fire alarm") },
  { id: "sprinkler", test: (t) => t.includes("sprinkler") },
  { id: "fire-door", test: (t) => t.includes("fire door") },
  { id: "exit-sign", test: (t) => t.includes("exit sign") },
  { id: "snow", test: (t) => t.includes("snow") || t.includes("ice at main") },
  { id: "trip", test: (t) => t.includes("trip hazard") },
  { id: "lift", test: (t) => t.includes("wheelchair lift") || t.includes("lift stuck") },
  { id: "elevator", test: (t) => t.includes("elevator") },
  {
    id: "exterior-lock",
    test: (t) =>
      t.includes("will not lock") ||
      t.includes("won't lock") ||
      t.includes("wont lock") ||
      t.includes("exterior door") ||
      t.includes("front door") ||
      (t.includes("door") && t.includes("entrance") && !t.includes("fire door")),
  },
  { id: "boiler", test: (t) => t.includes("boiler lockout") },
  { id: "uneven", test: (t) => t.includes("uneven heat") },
  {
    id: "steam",
    test: (t) =>
      t.includes("steam trap") ||
      t.includes("radiators cold") ||
      t.includes("radiator not heating"),
  },
  { id: "no-heat", test: (t) => t.includes("no heat") },
  {
    id: "roof-water",
    test: (t) =>
      t.includes("water coming through") ||
      t.includes("leak at skylight") ||
      t.includes("roof leak") ||
      t.includes("skylight"),
  },
  { id: "toilet", test: (t) => t.includes("toilet") },
  { id: "low-water", test: (t) => t.includes("low water") || t.includes("no water") },
  { id: "sink", test: (t) => t.includes("sink") },
  { id: "roof-drain", test: (t) => t.includes("roof drain") || t.includes("clogged drain") },
  { id: "rad-leak", test: (t) => t.includes("radiator leaking") },
  {
    id: "too-hot",
    test: (t) => t.includes("too hot") || t.includes("valve stuck") || t.includes("no cooling"),
  },
  { id: "bottle", test: (t) => t.includes("bottle filler") },
  { id: "fence", test: (t) => t.includes("fence") },
  {
    id: "door",
    test: (t) =>
      t.includes("door hardware") ||
      t.includes("closet door") ||
      t.includes("broken door") ||
      (t.includes("door") && t.includes("closet")),
  },
  { id: "lights", test: (t) => t.includes("lights out") || t.includes("light out") },
  { id: "outlet", test: (t) => t.includes("outlet") },
  { id: "breaker", test: (t) => t.includes("breaker") },
  { id: "thermostat", test: (t) => t.includes("thermostat") },
  { id: "window", test: (t) => t.includes("window") },
  { id: "ceiling", test: (t) => t.includes("ceiling tile") },
  { id: "ventilator", test: (t) => t.includes("ventilator") },
  { id: "iaq", test: (t) => t.includes("air quality") || t.includes("indoor air") },
  { id: "pests", test: (t) => t.includes("pest") || t.includes("roach") || t.includes("mouse") },
];

export function classifyText(description: string): Issue | null {
  const text = description.toLowerCase();
  for (const rule of RULES) {
    if (rule.test(text)) {
      const issue = BY_ID.get(rule.id);
      if (issue) return issue;
    }
  }
  return null;
}

/**
 * Who is affected (S). Building-wide outage +40, instructional or a whole
 * floor +15, circulation +10, utility or storage 0. A roof drain with no
 * room is treated as building-level (+15), matching the worked example.
 */
export function affectedPoints(description: string, issue: Issue): number {
  const text = description.toLowerCase();
  if (issue.id === "boiler" || issue.id === "fire-alarm") return 40;
  if (/closet|storage|boiler room|custodial/.test(text)) return 0;
  if (/stair|corridor|entrance|perimeter/.test(text)) return 10;
  if (/room|floor|gym|library|cafeteria|auditorium|wing|addition|play yard|classroom/.test(text)) {
    return 15;
  }
  if (issue.id === "roof-drain" || issue.id === "roof-water") return 15;
  if (issue.id === "trip") return 15;
  return 0;
}
