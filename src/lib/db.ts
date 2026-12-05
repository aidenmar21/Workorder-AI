import fs from "node:fs";
import path from "node:path";
import { parseCsvObjects } from "./csv";
import { isoToday } from "./priority";
import { rankBuilding, type RankedTicket, type RawTicket, type SystemRow } from "./rank";
import { TIER_LABEL, TRADES, issueById, type Trade } from "./taxonomy";
import { getQuoteProvider, lowestResponsibleQuote, type VendorQuote } from "./vendors";

type MemTicket = RawTicket & { photoPath: string | null; createdAt: string };
type MemBuilding = {
  id: string; name: string; address: string; neighborhood: string; lat: number; lon: number;
  yearBuilt: string; condition2015: string; enrollment: number | null; deseCode: string;
  eui: number | null; energyStar: number | null;
};
type MemSystem = SystemRow & { buildingId: string; group: string };
type MemSolicitation = {
  id: string; workOrderId: string; createdAt: string; actor: string; scope: string;
  statute: string; estimateUsd: number; provider: string; simulated: boolean; solicitedJson: string;
};
type MemQuote = {
  id: string; solicitationId: string; vendorId: string; vendorName: string; address: string;
  amountUsd: number; quotedOn: string; responded: boolean; responsible: boolean; responsibilityNote: string;
};
type MemAudit = {
  id: string; at: string; actor: string; action: string; workOrderId: string;
  solicitationId: string | null; quoteId: string | null; reason: string; detailJson: string | null;
};
type Store = {
  buildings: MemBuilding[];
  systems: MemSystem[];
  tickets: MemTicket[];
  solicitations: MemSolicitation[];
  quotes: MemQuote[];
  audits: MemAudit[];
  photos: Map<string, { bytes: Buffer; mime: string }>;
};

const globalStore = globalThis as unknown as { __workorderStore?: Store };

function num(value: string | null | undefined): number | null {
  if (value == null || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function seed(): Store {
  const dataDir = path.join(process.cwd(), "data");
  const buildings = parseCsvObjects(fs.readFileSync(path.join(dataDir, "DERIVED_school_buildings.csv"), "utf8"));
  const systems = parseCsvObjects(fs.readFileSync(path.join(dataDir, "SIMULATED_building_systems.csv"), "utf8"));
  const tickets = parseCsvObjects(fs.readFileSync(path.join(dataDir, "SIMULATED_work_orders.csv"), "utf8"));
  const store: Store = { buildings: [], systems: [], tickets: [], solicitations: [], quotes: [], audits: [], photos: new Map() };
  for (const row of buildings) {
    store.buildings.push({
      id: row.BUILDING_ID,
      name: row.SCHOOL_NAME_BUILDBPS,
      address: row.ADDRESS,
      neighborhood: row.NEIGHBORHOOD,
      lat: num(row.LAT) ?? 0,
      lon: num(row.LON) ?? 0,
      yearBuilt: row.YEAR_BUILT,
      condition2015: row.OVERALL_BUILDING_CONDITION_2015,
      enrollment: num(row.ENROLLMENT_SY2026),
      deseCode: row.DESE_SCHOOL_CODE,
      eui: num(row.SITE_EUI_KBTU_SF_2023),
      energyStar: num(row.ENERGY_STAR_SCORE_2023),
    });
  }
  for (const row of systems) {
    store.systems.push({
      buildingId: row.BUILDING_ID,
      system: row.SYSTEM,
      group: row.SYSTEM_GROUP,
      conditionLabel: row.CONDITION_LABEL,
      repairCostUsd: num(row.REPAIR_COST_USD),
      deficiency: row.DEFICIENCY,
      source: row.SOURCE || "SIMULATED",
    });
  }
  for (const row of tickets) {
    store.tickets.push({
      id: row.WORK_ORDER_ID,
      buildingId: row.BUILDING_ID,
      dateOpened: row.DATE_OPENED,
      trade: row.TRADE,
      filePriority: row.PRIORITY,
      description: row.DESCRIPTION,
      status: row.STATUS,
      dateClosed: row.DATE_CLOSED || null,
      laborHours: num(row.LABOR_HOURS),
      materialCostUsd: num(row.MATERIAL_COST_USD),
      source: row.SOURCE || "SIMULATED",
      origin: "seed",
      issueId: null,
      room: null,
      zoneId: null,
      classifier: null,
      photoPath: null,
      createdAt: row.DATE_OPENED,
    });
  }
  return store;
}

function memory(): Store {
  if (!globalStore.__workorderStore) globalStore.__workorderStore = seed();
  return globalStore.__workorderStore;
}

export type BuildingView = {
  id: string;
  name: string;
  address: string;
  neighborhood: string;
  lat: number;
  lon: number;
  yearBuilt: string;
  condition2015: string;
  enrollment: number | null;
  deseCode: string;
  enrollmentAlsoOn: { id: string; name: string }[];
  eui: number | null;
  energyStar: number | null;
  source: "DERIVED";
};

export type SystemView = {
  system: string;
  group: string;
  conditionLabel: string;
  repairCostUsd: number | null;
  deficiency: string;
  source: string;
};

export type QuoteView = {
  id: string;
  vendorId: string;
  vendorName: string;
  address: string;
  amountUsd: number;
  quotedOn: string;
  responded: boolean;
  responsible: boolean;
  responsibilityNote: string;
  simulated: true;
  lowestPrice: boolean;
  lowestResponsible: boolean;
};

export type AuditView = {
  id: string;
  at: string;
  actor: string;
  action: string;
  reason: string;
  solicitationId: string | null;
  quoteId: string | null;
  detail: Record<string, unknown> | null;
};

export type TicketView = {
  id: string;
  buildingId: string;
  dateOpened: string;
  trade: string;
  filePriority: string;
  description: string;
  status: string;
  source: string;
  origin: "seed" | "report";
  room: string | null;
  zoneId: string | null;
  classifier: string | null;
  photoUrl: string | null;
  point: { x: number; y: number; floor: number };
  score: {
    urgency: number;
    affected: number;
    condition: number;
    repeat: number;
    age: number;
    score: number;
    tier: string;
    tierLabel: string;
    ageCapped: boolean;
    stale: boolean;
    issueId: string;
    issueLabel: string;
  };
  recommendation: {
    path: "in-house" | "outsource";
    campaign: boolean;
    reasons: string[];
    estimateUsd: number;
    singleEstimateUsd: number;
    estimateBasis: string;
    statute: string;
    band: string;
    quotesRequired: number;
    publicNotice: boolean;
    procurementSummary: string;
    schoolDistrictCapNote: string;
    systemRepairUsd: number | null;
    conditionLabel: string | null;
    ruleNotAField: true;
    laborHours: number;
    materialUsd: number;
    laborCostUsd: number;
    etaDays: number;
    crew: string;
  };
};

function toView(ticket: RankedTicket, photoPath: string | null): TicketView {
  const photoUrl = photoPath
    ? photoPath.startsWith("/samples/")
      ? photoPath
      : `/api/photos/${ticket.id}`
    : null;
  return {
    id: ticket.id,
    buildingId: ticket.buildingId,
    dateOpened: ticket.dateOpened,
    trade: ticket.trade,
    filePriority: ticket.filePriority,
    description: ticket.description,
    status: ticket.status,
    source: ticket.source,
    origin: ticket.origin,
    room: ticket.room,
    zoneId: ticket.zoneId,
    classifier: ticket.classifier,
    photoUrl,
    point: ticket.point,
    score: {
      urgency: ticket.score.urgency,
      affected: ticket.score.affected,
      condition: ticket.score.condition,
      repeat: ticket.score.repeat,
      age: ticket.score.age,
      score: ticket.score.score,
      tier: ticket.score.tier,
      tierLabel: TIER_LABEL[ticket.score.tier],
      ageCapped: ticket.score.ageCapped,
      stale: ticket.score.stale,
      issueId: ticket.issue.id,
      issueLabel: ticket.issue.label,
    },
    recommendation: {
      path: ticket.recommendation.path,
      campaign: ticket.recommendation.campaign,
      reasons: ticket.recommendation.reasons,
      estimateUsd: ticket.recommendation.estimateUsd,
      singleEstimateUsd: ticket.recommendation.singleEstimateUsd,
      estimateBasis: ticket.recommendation.estimateBasis,
      statute: ticket.recommendation.procurement.statute,
      band: ticket.recommendation.procurement.band,
      quotesRequired: ticket.recommendation.procurement.quotesRequired,
      publicNotice: ticket.recommendation.procurement.publicNotice,
      procurementSummary: ticket.recommendation.procurement.summary,
      schoolDistrictCapNote: ticket.recommendation.procurement.schoolDistrictCapNote,
      systemRepairUsd: ticket.recommendation.systemRepairUsd,
      conditionLabel: ticket.recommendation.conditionLabel,
      ruleNotAField: true,
      laborHours: ticket.recommendation.laborHours,
      materialUsd: ticket.recommendation.materialUsd,
      laborCostUsd: ticket.recommendation.laborCostUsd,
      etaDays: ticket.recommendation.etaDays,
      crew: ticket.recommendation.crew,
    },
  };
}


function rankedFor(buildingId: string): { ranked: RankedTicket[]; photos: Map<string, string | null> } {
  const data = memory();
  const photos = new Map<string, string | null>();
  const tickets = data.tickets.filter((ticket) => ticket.buildingId === buildingId).map((ticket) => {
    photos.set(ticket.id, ticket.photoPath);
    const { photoPath: _photo, createdAt: _created, ...raw } = ticket;
    return raw;
  });
  const systems: SystemRow[] = data.systems
    .filter((system) => system.buildingId === buildingId)
    .map((system) => ({
      system: system.system,
      conditionLabel: system.conditionLabel,
      repairCostUsd: system.repairCostUsd,
      deficiency: system.deficiency,
      source: system.source,
    }));
  return { ranked: rankBuilding(tickets, systems, isoToday()), photos };
}

function buildingView(buildingId: string): BuildingView | null {
  const data = memory();
  const row = data.buildings.find((building) => building.id === buildingId);
  if (!row) return null;
  const siblings = data.buildings
    .filter((building) => building.deseCode && building.deseCode === row.deseCode && building.id !== buildingId)
    .map((building) => ({ id: building.id, name: building.name }));
  return { ...row, enrollmentAlsoOn: siblings, source: "DERIVED" };
}

export function listBuildings(): { id: string; name: string; address: string; lat: number; lon: number; neighborhood: string }[] {
  return memory()
    .buildings.slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((building) => ({
      id: building.id,
      name: building.name,
      address: building.address,
      lat: building.lat,
      lon: building.lon,
      neighborhood: building.neighborhood,
    }));
}

export function queueFor(buildingId: string) {
  const building = buildingView(buildingId);
  if (!building) return null;
  const data = memory();
  const { ranked, photos } = rankedFor(buildingId);
  const systems: SystemView[] = data.systems
    .filter((system) => system.buildingId === buildingId)
    .sort((a, b) => a.system.localeCompare(b.system))
    .map((system) => ({
      system: system.system,
      group: system.group,
      conditionLabel: system.conditionLabel,
      repairCostUsd: system.repairCostUsd,
      deficiency: system.deficiency,
      source: system.source,
    }));
  const openTickets = ranked.filter((ticket) => ticket.status !== "Closed");
  return {
    building,
    systems,
    tickets: openTickets.map((ticket) => toView(ticket, photos.get(ticket.id) ?? null)),
    counts: {
      tickets: ranked.length,
      open: openTickets.length,
      stale: openTickets.filter((ticket) => ticket.score.stale).length,
      recent: openTickets.filter((ticket) => !ticket.score.stale).length,
    },
  };
}

function quotesForSolicitation(solicitationId: string): QuoteView[] {
  const rows = memory()
    .quotes.filter((quote) => quote.solicitationId === solicitationId)
    .sort((a, b) => a.amountUsd - b.amountUsd);
  const quotes: VendorQuote[] = rows.map((row) => ({
    vendorId: row.vendorId,
    vendorName: row.vendorName,
    address: row.address,
    amountUsd: row.amountUsd,
    quotedOn: row.quotedOn,
    responded: row.responded,
    responsible: row.responsible,
    responsibilityNote: row.responsibilityNote,
    simulated: true as const,
  }));
  const cheap = quotes.filter((quote) => quote.responded).sort((a, b) => a.amountUsd - b.amountUsd)[0];
  const responsible = lowestResponsibleQuote(quotes);
  return rows.map((row) => ({
    id: row.id,
    vendorId: row.vendorId,
    vendorName: row.vendorName,
    address: row.address,
    amountUsd: row.amountUsd,
    quotedOn: row.quotedOn,
    responded: row.responded,
    responsible: row.responsible,
    responsibilityNote: row.responsibilityNote,
    simulated: true,
    lowestPrice: cheap?.vendorId === row.vendorId,
    lowestResponsible: responsible?.vendorId === row.vendorId,
  }));
}

export function ticketDetail(id: string) {
  const data = memory();
  const row = data.tickets.find((ticket) => ticket.id === id);
  if (!row) return null;
  const { ranked, photos } = rankedFor(row.buildingId);
  const ticket = ranked.find((item) => item.id === id);
  if (!ticket) return null;
  const solicitation = data.solicitations
    .filter((item) => item.workOrderId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const audit: AuditView[] = data.audits
    .filter((entry) => entry.workOrderId === id)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((entry) => ({
      id: entry.id,
      at: entry.at,
      actor: entry.actor,
      action: entry.action,
      reason: entry.reason,
      solicitationId: entry.solicitationId,
      quoteId: entry.quoteId,
      detail: entry.detailJson ? (JSON.parse(entry.detailJson) as Record<string, unknown>) : null,
    }));
  return {
    ticket: toView(ticket, photos.get(id) ?? null),
    solicitation: solicitation
      ? {
          id: solicitation.id,
          at: solicitation.createdAt,
          actor: solicitation.actor,
          scope: solicitation.scope,
          statute: solicitation.statute,
          estimateUsd: solicitation.estimateUsd,
          provider: solicitation.provider,
          simulated: solicitation.simulated,
          quotes: quotesForSolicitation(solicitation.id),
        }
      : null,
    audit,
  };
}

export function nextLiveId(): string {
  const current = memory()
    .tickets.filter((ticket) => ticket.id.startsWith("WO-LIVE-"))
    .reduce((max, ticket) => Math.max(max, Number(ticket.id.slice("WO-LIVE-".length)) || 0), 1000);
  return `WO-LIVE-${current + 1}`;
}

export function createReport(input: {
  buildingId: string;
  issueId: string;
  trade: string;
  description: string;
  room: string | null;
  zoneId: string | null;
  classifier: string;
  photo?: { bytes: Buffer; ext: string } | null;
  samplePhoto?: string | null;
}): TicketView {
  const data = memory();
  if (!buildingView(input.buildingId)) throw new Error("Unknown building.");
  const issue = issueById(input.issueId);
  if (!issue) throw new Error("Unknown issue type.");
  const trade = (TRADES as readonly string[]).includes(input.trade) ? input.trade : issue.trade;
  const id = nextLiveId();
  let photoPath: string | null = null;
  if (input.photo) {
    const mime = input.photo.ext === "png" ? "image/png" : input.photo.ext === "webp" ? "image/webp" : "image/jpeg";
    data.photos.set(id, { bytes: input.photo.bytes, mime });
    photoPath = `${id}.${input.photo.ext}`;
  } else if (input.samplePhoto) {
    photoPath = input.samplePhoto;
  }
  const today = isoToday();
  data.tickets.push({
    id,
    buildingId: input.buildingId,
    dateOpened: today,
    trade,
    filePriority: "",
    description: input.description,
    status: "Open",
    dateClosed: null,
    laborHours: null,
    materialCostUsd: null,
    source: "LIVE",
    origin: "report",
    issueId: input.issueId,
    room: input.room,
    zoneId: input.zoneId,
    classifier: input.classifier,
    photoPath,
    createdAt: new Date().toISOString(),
  });
  const detail = ticketDetail(id);
  if (!detail) throw new Error("Could not read the new work order.");
  return detail.ticket;
}

function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function solicitQuotes(workOrderId: string, actor: string) {
  const data = memory();
  const detail = ticketDetail(workOrderId);
  if (!detail) throw new Error("Work order not found.");
  const issue = issueById(detail.ticket.score.issueId);
  if (!issue) throw new Error("Issue type missing.");
  const trade = ((TRADES as readonly string[]).includes(detail.ticket.trade) ? detail.ticket.trade : issue.trade) as Trade;
  const provider = getQuoteProvider();
  const scope = `${detail.ticket.score.issueLabel}. ${detail.ticket.description}`.slice(0, 500);
  const draft = provider.solicit({
    workOrderId,
    trade,
    scope,
    estimateUsd: Math.max(detail.ticket.recommendation.estimateUsd, 500),
    licensedJob: issue.licensed,
    quotedOn: isoToday(),
  });
  const solicitationId = newId("SOL");
  const at = new Date().toISOString();
  data.solicitations.push({
    id: solicitationId,
    workOrderId,
    createdAt: at,
    actor,
    scope,
    statute: detail.ticket.recommendation.statute,
    estimateUsd: detail.ticket.recommendation.estimateUsd,
    provider: provider.id,
    simulated: draft.simulated,
    solicitedJson: JSON.stringify(draft.solicited.map((vendor) => ({ name: vendor.name, address: vendor.address }))),
  });
  for (const quote of draft.quotes) {
    data.quotes.push({
      id: newId("Q"),
      solicitationId,
      vendorId: quote.vendorId,
      vendorName: quote.vendorName,
      address: quote.address,
      amountUsd: quote.amountUsd,
      quotedOn: quote.quotedOn,
      responded: quote.responded,
      responsible: quote.responsible,
      responsibilityNote: quote.responsibilityNote,
    });
  }
  data.audits.push({
    id: newId("AUD"),
    at,
    actor,
    action: "solicit",
    workOrderId,
    solicitationId,
    quoteId: null,
    reason: "Requested prices from the simulated roster. No vendor was contacted.",
    detailJson: JSON.stringify({
      solicited: draft.solicited.map((vendor) => ({ name: vendor.name, address: vendor.address })),
      scope,
      responses: draft.quotes.map((quote) => ({
        name: quote.vendorName,
        date: quote.quotedOn,
        amountUsd: quote.amountUsd,
        responsible: quote.responsible,
      })),
      provider: provider.label,
      simulated: true,
    }),
  });
  return ticketDetail(workOrderId);
}

export function recordDecision(input: {
  workOrderId: string;
  actor: string;
  action: "approve" | "deny" | "assign-in-house";
  reason: string;
  quoteId?: string | null;
  acknowledgeNonResponsible?: boolean;
}) {
  const data = memory();
  const detail = ticketDetail(input.workOrderId);
  if (!detail) throw new Error("Work order not found.");
  const at = new Date().toISOString();
  let quote: QuoteView | null = null;
  let solicitationId: string | null = null;
  if (input.action === "approve") {
    if (!detail.solicitation) throw new Error("Request quotes before approving one.");
    quote = detail.solicitation.quotes.find((item) => item.id === input.quoteId) ?? null;
    if (!quote) throw new Error("Pick a quote on this solicitation.");
    if (!quote.responsible && !input.acknowledgeNonResponsible) {
      throw new Error("That firm is not marked responsible. Acknowledge it to approve anyway.");
    }
    solicitationId = detail.solicitation.id;
  }
  data.audits.push({
    id: newId("AUD"),
    at,
    actor: input.actor,
    action: input.action,
    workOrderId: input.workOrderId,
    solicitationId,
    quoteId: quote?.id ?? null,
    reason: input.reason,
    detailJson: JSON.stringify({
      decision: input.action,
      quote: quote
        ? {
            vendorName: quote.vendorName,
            address: quote.address,
            amountUsd: quote.amountUsd,
            quotedOn: quote.quotedOn,
            responsible: quote.responsible,
            lowestResponsible: quote.lowestResponsible,
          }
        : null,
      statute: detail.ticket.recommendation.statute,
      scope: detail.solicitation?.scope ?? detail.ticket.description,
      simulatedQuotes: true,
    }),
  });
  if (input.action === "approve" || input.action === "assign-in-house") {
    const ticket = data.tickets.find((item) => item.id === input.workOrderId);
    if (ticket) ticket.status = "Assigned";
  }
  return ticketDetail(input.workOrderId);
}

export function readPhoto(id: string): { bytes: Buffer; mime: string } | null {
  if (!/^WO-[A-Z0-9-]+$/.test(id)) return null;
  return memory().photos.get(id) ?? null;
}
