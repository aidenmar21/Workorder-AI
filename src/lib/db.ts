import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseCsvObjects } from "./csv";
import { isoToday } from "./priority";
import { rankBuilding, type RankedTicket, type RawTicket, type SystemRow } from "./rank";
import { TIER_LABEL, TRADES, issueById, type Trade } from "./taxonomy";
import { getQuoteProvider, lowestResponsibleQuote, type VendorQuote } from "./vendors";

type SqlRow = Record<string, unknown>;

const root = process.cwd();
const dataDir = path.join(root, "data");
const uploadDir = path.join(dataDir, "uploads");
const dbPath = path.join(dataDir, "app.db");

const globalDb = globalThis as unknown as { __workorderDb?: DatabaseSync };

function num(value: string | null | undefined): number | null {
  if (value == null || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function open(): DatabaseSync {
  if (globalDb.__workorderDb) return globalDb.__workorderDb;
  fs.mkdirSync(uploadDir, { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS buildings (
      building_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      address TEXT,
      neighborhood TEXT,
      lat REAL,
      lon REAL,
      year_built TEXT,
      condition_2015 TEXT,
      enrollment INTEGER,
      dese_code TEXT,
      eui REAL,
      energy_star INTEGER,
      source TEXT
    );
    CREATE TABLE IF NOT EXISTS systems (
      building_id TEXT,
      system TEXT,
      system_group TEXT,
      condition_label TEXT,
      repair_cost_usd REAL,
      deficiency TEXT,
      source TEXT,
      PRIMARY KEY (building_id, system)
    );
    CREATE TABLE IF NOT EXISTS work_orders (
      id TEXT PRIMARY KEY,
      building_id TEXT NOT NULL,
      date_opened TEXT NOT NULL,
      trade TEXT NOT NULL,
      file_priority TEXT,
      description TEXT NOT NULL,
      status TEXT NOT NULL,
      date_closed TEXT,
      labor_hours REAL,
      material_cost_usd REAL,
      source TEXT NOT NULL,
      origin TEXT NOT NULL,
      issue_id TEXT,
      room TEXT,
      zone_id TEXT,
      classifier TEXT,
      photo_path TEXT,
      created_at TEXT
    );
    CREATE INDEX IF NOT EXISTS work_orders_building ON work_orders (building_id, status);
    CREATE TABLE IF NOT EXISTS solicitations (
      id TEXT PRIMARY KEY,
      work_order_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      actor TEXT NOT NULL,
      scope TEXT NOT NULL,
      statute TEXT,
      estimate_usd REAL,
      provider TEXT NOT NULL,
      simulated INTEGER NOT NULL,
      solicited_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS quotes (
      id TEXT PRIMARY KEY,
      solicitation_id TEXT NOT NULL,
      vendor_id TEXT,
      vendor_name TEXT NOT NULL,
      address TEXT NOT NULL,
      amount_usd REAL NOT NULL,
      quoted_on TEXT NOT NULL,
      responded INTEGER NOT NULL,
      responsible INTEGER NOT NULL,
      responsibility_note TEXT,
      simulated INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      at TEXT NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      work_order_id TEXT NOT NULL,
      solicitation_id TEXT,
      quote_id TEXT,
      reason TEXT NOT NULL,
      detail_json TEXT
    );
  `);
  const count = db.prepare("SELECT COUNT(*) AS n FROM work_orders").get() as { n: number };
  if (count.n === 0) seed(db);
  globalDb.__workorderDb = db;
  return db;
}

function seed(db: DatabaseSync) {
  const buildings = parseCsvObjects(fs.readFileSync(path.join(dataDir, "DERIVED_school_buildings.csv"), "utf8"));
  const systems = parseCsvObjects(fs.readFileSync(path.join(dataDir, "SIMULATED_building_systems.csv"), "utf8"));
  const tickets = parseCsvObjects(fs.readFileSync(path.join(dataDir, "SIMULATED_work_orders.csv"), "utf8"));
  const insertBuilding = db.prepare(`INSERT INTO buildings (
    building_id, name, address, neighborhood, lat, lon, year_built, condition_2015,
    enrollment, dese_code, eui, energy_star, source
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DERIVED')`);
  const insertSystem = db.prepare(`INSERT INTO systems (
    building_id, system, system_group, condition_label, repair_cost_usd, deficiency, source
  ) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const insertTicket = db.prepare(`INSERT INTO work_orders (
    id, building_id, date_opened, trade, file_priority, description, status, date_closed,
    labor_hours, material_cost_usd, source, origin, issue_id, room, zone_id, classifier, photo_path, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'seed', NULL, NULL, NULL, NULL, NULL, ?)`);

  db.exec("BEGIN");
  try {
    for (const row of buildings) {
      insertBuilding.run(
        row.BUILDING_ID,
        row.SCHOOL_NAME_BUILDBPS,
        row.ADDRESS,
        row.NEIGHBORHOOD,
        num(row.LAT),
        num(row.LON),
        row.YEAR_BUILT,
        row.OVERALL_BUILDING_CONDITION_2015,
        num(row.ENROLLMENT_SY2026),
        row.DESE_SCHOOL_CODE,
        num(row.SITE_EUI_KBTU_SF_2023),
        num(row.ENERGY_STAR_SCORE_2023),
      );
    }
    for (const row of systems) {
      insertSystem.run(
        row.BUILDING_ID,
        row.SYSTEM,
        row.SYSTEM_GROUP,
        row.CONDITION_LABEL,
        num(row.REPAIR_COST_USD),
        row.DEFICIENCY,
        row.SOURCE || "SIMULATED",
      );
    }
    for (const row of tickets) {
      insertTicket.run(
        row.WORK_ORDER_ID,
        row.BUILDING_ID,
        row.DATE_OPENED,
        row.TRADE,
        row.PRIORITY,
        row.DESCRIPTION,
        row.STATUS,
        row.DATE_CLOSED || null,
        num(row.LABOR_HOURS),
        num(row.MATERIAL_COST_USD),
        row.SOURCE || "SIMULATED",
        row.DATE_OPENED,
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function ticketFromRow(row: SqlRow): RawTicket {
  return {
    id: String(row.id),
    buildingId: String(row.building_id),
    dateOpened: String(row.date_opened),
    trade: String(row.trade),
    filePriority: String(row.file_priority ?? ""),
    description: String(row.description),
    status: String(row.status),
    dateClosed: row.date_closed ? String(row.date_closed) : null,
    laborHours: row.labor_hours == null ? null : Number(row.labor_hours),
    materialCostUsd: row.material_cost_usd == null ? null : Number(row.material_cost_usd),
    source: String(row.source),
    origin: row.origin === "report" ? "report" : "seed",
    issueId: row.issue_id ? String(row.issue_id) : null,
    room: row.room ? String(row.room) : null,
    zoneId: row.zone_id ? String(row.zone_id) : null,
    classifier: row.classifier ? String(row.classifier) : null,
  };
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

function rankedFor(db: DatabaseSync, buildingId: string): { ranked: RankedTicket[]; photos: Map<string, string | null> } {
  const ticketRows = db.prepare("SELECT * FROM work_orders WHERE building_id = ?").all(buildingId) as SqlRow[];
  const systemRows = db.prepare("SELECT * FROM systems WHERE building_id = ?").all(buildingId) as SqlRow[];
  const photos = new Map<string, string | null>();
  const tickets = ticketRows.map((row) => {
    photos.set(String(row.id), row.photo_path ? String(row.photo_path) : null);
    return ticketFromRow(row);
  });
  const systems: SystemRow[] = systemRows.map((row) => ({
    system: String(row.system),
    conditionLabel: String(row.condition_label ?? ""),
    repairCostUsd: row.repair_cost_usd == null ? null : Number(row.repair_cost_usd),
    deficiency: String(row.deficiency ?? ""),
    source: String(row.source ?? "SIMULATED"),
  }));
  return { ranked: rankBuilding(tickets, systems, isoToday()), photos };
}

function buildingView(db: DatabaseSync, buildingId: string): BuildingView | null {
  const row = db.prepare("SELECT * FROM buildings WHERE building_id = ?").get(buildingId) as SqlRow | undefined;
  if (!row) return null;
  const siblings = (
    db.prepare(
      "SELECT building_id, name FROM buildings WHERE dese_code = ? AND dese_code != '' AND building_id != ?",
    ).all(String(row.dese_code ?? ""), buildingId) as SqlRow[]
  ).map((sibling) => ({ id: String(sibling.building_id), name: String(sibling.name) }));
  return {
    id: String(row.building_id),
    name: String(row.name),
    address: String(row.address ?? ""),
    neighborhood: String(row.neighborhood ?? ""),
    lat: Number(row.lat),
    lon: Number(row.lon),
    yearBuilt: String(row.year_built ?? ""),
    condition2015: String(row.condition_2015 ?? ""),
    enrollment: row.enrollment == null ? null : Number(row.enrollment),
    deseCode: String(row.dese_code ?? ""),
    enrollmentAlsoOn: siblings,
    eui: row.eui == null ? null : Number(row.eui),
    energyStar: row.energy_star == null ? null : Number(row.energy_star),
    source: "DERIVED",
  };
}

export function listBuildings(): { id: string; name: string; address: string; lat: number; lon: number; neighborhood: string }[] {
  const db = open();
  const rows = db.prepare(
    "SELECT building_id, name, address, lat, lon, neighborhood FROM buildings ORDER BY name",
  ).all() as SqlRow[];
  return rows.map((row) => ({
    id: String(row.building_id),
    name: String(row.name),
    address: String(row.address ?? ""),
    lat: Number(row.lat),
    lon: Number(row.lon),
    neighborhood: String(row.neighborhood ?? ""),
  }));
}

export function queueFor(buildingId: string) {
  const db = open();
  const building = buildingView(db, buildingId);
  if (!building) return null;
  const { ranked, photos } = rankedFor(db, buildingId);
  const systems = (db.prepare("SELECT * FROM systems WHERE building_id = ? ORDER BY system").all(buildingId) as SqlRow[]).map(
    (row): SystemView => ({
      system: String(row.system),
      group: String(row.system_group ?? ""),
      conditionLabel: String(row.condition_label ?? ""),
      repairCostUsd: row.repair_cost_usd == null ? null : Number(row.repair_cost_usd),
      deficiency: String(row.deficiency ?? ""),
      source: String(row.source ?? "SIMULATED"),
    }),
  );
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

function quotesForSolicitation(db: DatabaseSync, solicitationId: string): QuoteView[] {
  const rows = db.prepare("SELECT * FROM quotes WHERE solicitation_id = ? ORDER BY amount_usd").all(solicitationId) as SqlRow[];
  const quotes: VendorQuote[] = rows.map((row) => ({
    vendorId: String(row.vendor_id ?? ""),
    vendorName: String(row.vendor_name),
    address: String(row.address),
    amountUsd: Number(row.amount_usd),
    quotedOn: String(row.quoted_on),
    responded: Number(row.responded) === 1,
    responsible: Number(row.responsible) === 1,
    responsibilityNote: String(row.responsibility_note ?? ""),
    simulated: true as const,
  }));
  const cheap = quotes.filter((quote) => quote.responded).sort((a, b) => a.amountUsd - b.amountUsd)[0];
  const responsible = lowestResponsibleQuote(quotes);
  return rows.map((row) => ({
    id: String(row.id),
    vendorId: String(row.vendor_id ?? ""),
    vendorName: String(row.vendor_name),
    address: String(row.address),
    amountUsd: Number(row.amount_usd),
    quotedOn: String(row.quoted_on),
    responded: Number(row.responded) === 1,
    responsible: Number(row.responsible) === 1,
    responsibilityNote: String(row.responsibility_note ?? ""),
    simulated: true,
    lowestPrice: cheap?.vendorId === String(row.vendor_id ?? ""),
    lowestResponsible: responsible?.vendorId === String(row.vendor_id ?? ""),
  }));
}

export function ticketDetail(id: string) {
  const db = open();
  const row = db.prepare("SELECT * FROM work_orders WHERE id = ?").get(id) as SqlRow | undefined;
  if (!row) return null;
  const buildingId = String(row.building_id);
  const { ranked, photos } = rankedFor(db, buildingId);
  const ticket = ranked.find((item) => item.id === id);
  if (!ticket) return null;
  const solicitation = db
    .prepare("SELECT * FROM solicitations WHERE work_order_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(id) as SqlRow | undefined;
  const audit = (db.prepare("SELECT * FROM audit_log WHERE work_order_id = ? ORDER BY at DESC").all(id) as SqlRow[]).map(
    (entry): AuditView => ({
      id: String(entry.id),
      at: String(entry.at),
      actor: String(entry.actor),
      action: String(entry.action),
      reason: String(entry.reason),
      solicitationId: entry.solicitation_id ? String(entry.solicitation_id) : null,
      quoteId: entry.quote_id ? String(entry.quote_id) : null,
      detail: entry.detail_json ? (JSON.parse(String(entry.detail_json)) as Record<string, unknown>) : null,
    }),
  );
  return {
    ticket: toView(ticket, photos.get(id) ?? null),
    solicitation: solicitation
      ? {
          id: String(solicitation.id),
          at: String(solicitation.created_at),
          actor: String(solicitation.actor),
          scope: String(solicitation.scope),
          statute: String(solicitation.statute ?? ""),
          estimateUsd: Number(solicitation.estimate_usd ?? 0),
          provider: String(solicitation.provider),
          simulated: Number(solicitation.simulated) === 1,
          quotes: quotesForSolicitation(db, String(solicitation.id)),
        }
      : null,
    audit,
  };
}

export function nextLiveId(db = open()): string {
  const row = db.prepare("SELECT id FROM work_orders WHERE id LIKE 'WO-LIVE-%' ORDER BY id DESC LIMIT 1").get() as
    | { id: string }
    | undefined;
  const current = row ? Number(row.id.slice("WO-LIVE-".length)) : 1000;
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
  const db = open();
  if (!buildingView(db, input.buildingId)) throw new Error("Unknown building.");
  const issue = issueById(input.issueId);
  if (!issue) throw new Error("Unknown issue type.");
  const trade = (TRADES as readonly string[]).includes(input.trade) ? input.trade : issue.trade;
  const id = nextLiveId(db);
  let photoPath: string | null = null;
  if (input.photo) {
    const filename = `${id}.${input.photo.ext}`;
    fs.writeFileSync(path.join(uploadDir, filename), input.photo.bytes);
    photoPath = filename;
  } else if (input.samplePhoto) {
    photoPath = input.samplePhoto;
  }
  const today = isoToday();
  db.prepare(`INSERT INTO work_orders (
    id, building_id, date_opened, trade, file_priority, description, status, date_closed,
    labor_hours, material_cost_usd, source, origin, issue_id, room, zone_id, classifier, photo_path, created_at
  ) VALUES (?, ?, ?, ?, '', ?, 'Open', NULL, NULL, NULL, 'LIVE', 'report', ?, ?, ?, ?, ?, ?)`).run(
    id,
    input.buildingId,
    today,
    trade,
    input.description,
    input.issueId,
    input.room,
    input.zoneId,
    input.classifier,
    photoPath,
    new Date().toISOString(),
  );
  const detail = ticketDetail(id);
  if (!detail) throw new Error("Could not read the new work order.");
  return detail.ticket;
}

function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function solicitQuotes(workOrderId: string, actor: string) {
  const db = open();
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
  db.exec("BEGIN");
  try {
    db.prepare(`INSERT INTO solicitations (
      id, work_order_id, created_at, actor, scope, statute, estimate_usd, provider, simulated, solicited_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      solicitationId,
      workOrderId,
      at,
      actor,
      scope,
      detail.ticket.recommendation.statute,
      detail.ticket.recommendation.estimateUsd,
      provider.id,
      draft.simulated ? 1 : 0,
      JSON.stringify(draft.solicited.map((vendor) => ({ name: vendor.name, address: vendor.address }))),
    );
    const insertQuote = db.prepare(`INSERT INTO quotes (
      id, solicitation_id, vendor_id, vendor_name, address, amount_usd, quoted_on, responded, responsible, responsibility_note, simulated
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`);
    const quoteIds: Record<string, string> = {};
    for (const quote of draft.quotes) {
      const quoteId = newId("Q");
      quoteIds[quote.vendorId] = quoteId;
      insertQuote.run(
        quoteId,
        solicitationId,
        quote.vendorId,
        quote.vendorName,
        quote.address,
        quote.amountUsd,
        quote.quotedOn,
        quote.responded ? 1 : 0,
        quote.responsible ? 1 : 0,
        quote.responsibilityNote,
      );
    }
    const record = {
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
    };
    db.prepare(`INSERT INTO audit_log (
      id, at, actor, action, work_order_id, solicitation_id, quote_id, reason, detail_json
    ) VALUES (?, ?, ?, 'solicit', ?, ?, NULL, ?, ?)`).run(
      newId("AUD"),
      at,
      actor,
      workOrderId,
      solicitationId,
      "Requested prices from the simulated roster. No vendor was contacted.",
      JSON.stringify(record),
    );
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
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
  const db = open();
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
  const detailJson = {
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
  };
  db.exec("BEGIN");
  try {
    db.prepare(`INSERT INTO audit_log (
      id, at, actor, action, work_order_id, solicitation_id, quote_id, reason, detail_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      newId("AUD"),
      at,
      input.actor,
      input.action,
      input.workOrderId,
      solicitationId,
      quote?.id ?? null,
      input.reason,
      JSON.stringify(detailJson),
    );
    if (input.action === "approve" || input.action === "assign-in-house") {
      db.prepare("UPDATE work_orders SET status = 'Assigned' WHERE id = ?").run(input.workOrderId);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return ticketDetail(input.workOrderId);
}

export function readPhoto(id: string): { bytes: Buffer; mime: string } | null {
  if (!/^WO-[A-Z0-9-]+$/.test(id)) return null;
  const db = open();
  const row = db.prepare("SELECT photo_path FROM work_orders WHERE id = ?").get(id) as SqlRow | undefined;
  if (!row?.photo_path) return null;
  const stored = String(row.photo_path);
  if (stored.includes("..") || stored.includes("/") || stored.includes("\\")) return null;
  const full = path.join(uploadDir, stored);
  if (!full.startsWith(uploadDir)) return null;
  if (!fs.existsSync(full)) return null;
  const ext = path.extname(full).toLowerCase();
  const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/jpeg";
  return { bytes: fs.readFileSync(full), mime };
}
