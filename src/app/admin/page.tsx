"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FloorPlan, type Pin } from "@/components/FloorPlan";
import { dayLabel, money, when } from "@/lib/format";
import { routeOrder } from "@/lib/routing";

type Ticket = {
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
  };
};

type Quote = {
  id: string;
  vendorName: string;
  address: string;
  amountUsd: number;
  quotedOn: string;
  responsible: boolean;
  responsibilityNote: string;
  lowestPrice: boolean;
  lowestResponsible: boolean;
};

type Detail = {
  ticket: Ticket;
  solicitation: {
    id: string;
    at: string;
    actor: string;
    scope: string;
    provider: string;
    simulated: boolean;
    quotes: Quote[];
  } | null;
  audit: {
    id: string;
    at: string;
    actor: string;
    action: string;
    reason: string;
    detail: { quote?: { vendorName?: string; amountUsd?: number } } | null;
  }[];
};

type QueuePayload = {
  building: {
    id: string;
    name: string;
    address: string;
    neighborhood: string;
    yearBuilt: string;
    condition2015: string;
    enrollment: number | null;
    enrollmentAlsoOn: { id: string; name: string }[];
    eui: number | null;
    energyStar: number | null;
    source: "DERIVED";
  };
  systems: { system: string; conditionLabel: string; repairCostUsd: number | null; deficiency: string; source: string }[];
  tickets: Ticket[];
  counts: { tickets: number; open: number; stale: number; recent: number };
};

type BuildingOption = { id: string; name: string };

export default function AdminPage() {
  const [options, setOptions] = useState<BuildingOption[]>([]);
  const [buildingId, setBuildingId] = useState("BPS-123");
  const [queue, setQueue] = useState<QueuePayload | null>(null);
  const [showStale, setShowStale] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [actor, setActor] = useState("");
  const [reason, setReason] = useState("");
  const [quoteId, setQuoteId] = useState("");
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [routeFrom, setRouteFrom] = useState<string | null>(null);

  const loadQueue = useCallback(async (id: string) => {
    const response = await fetch(`/api/work-orders?building=${encodeURIComponent(id)}`);
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error || "Could not load the queue.");
      return;
    }
    setQueue(payload);
    setError("");
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    const response = await fetch(`/api/work-orders/${encodeURIComponent(id)}`);
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error || "Could not load that ticket.");
      return;
    }
    setDetail(payload);
    const responsible = payload.solicitation?.quotes?.find((quote: Quote) => quote.lowestResponsible);
    if (responsible) setQuoteId(responsible.id);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const building = params.get("building") || "BPS-123";
    const ticket = params.get("ticket");
    setBuildingId(building);
    if (ticket) setSelectedId(ticket);
    fetch("/api/buildings")
      .then((response) => response.json())
      .then((payload: { buildings: BuildingOption[] }) => setOptions(payload.buildings))
      .catch(() => setError("Could not load buildings."));
  }, []);

  useEffect(() => {
    void loadQueue(buildingId);
    const timer = window.setInterval(() => {
      if (document.activeElement?.closest("[data-hold-refresh]")) return;
      void loadQueue(buildingId);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [buildingId, loadQueue]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  const visible = useMemo(() => {
    const tickets = queue?.tickets ?? [];
    return showStale ? tickets : tickets.filter((ticket) => !ticket.score.stale);
  }, [queue, showStale]);

  const pins: Pin[] = visible.map((ticket) => ({
    id: ticket.id,
    x: ticket.point.x,
    y: ticket.point.y,
    floor: ticket.point.floor,
    tier: ticket.score.tier,
    label: `${ticket.id} · ${ticket.score.issueLabel} · ${ticket.score.score}`,
  }));

  const route = useMemo(() => {
    if (!routeFrom) return [];
    const start = visible.find((ticket) => ticket.id === routeFrom);
    if (!start) return [];
    return routeOrder(
      start.point,
      visible.map((ticket) => ({ ...ticket.point, id: ticket.id })),
    ).map((point) => visible.find((ticket) => ticket.id === point.id)!);
  }, [routeFrom, visible]);

  const matchedSystem = detail
    ? queue?.systems.find((system) =>
        detail.ticket.recommendation.conditionLabel
          ? system.system.length > 0 && system.conditionLabel === detail.ticket.recommendation.conditionLabel && system.repairCostUsd === detail.ticket.recommendation.systemRepairUsd
          : false,
      )
    : undefined;

  async function requestQuotes() {
    if (!detail) return;
    setBusy(true);
    setError("");
    const response = await fetch("/api/quotes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workOrderId: detail.ticket.id, actor }),
    });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(payload.error || "Could not request quotes.");
      return;
    }
    setDetail(payload);
    const responsible = payload.solicitation?.quotes?.find((quote: Quote) => quote.lowestResponsible);
    if (responsible) setQuoteId(responsible.id);
  }

  async function decide(action: "approve" | "deny" | "assign-in-house") {
    if (!detail) return;
    setBusy(true);
    setError("");
    const response = await fetch("/api/decisions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workOrderId: detail.ticket.id,
        actor,
        action,
        reason,
        quoteId: action === "approve" ? quoteId : undefined,
        acknowledgeNonResponsible: ack,
      }),
    });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(payload.error || "Could not record the decision.");
      return;
    }
    setDetail(payload);
    setReason("");
    setAck(false);
    void loadQueue(buildingId);
  }

  const ticket = detail?.ticket;
  const selectedQuote = detail?.solicitation?.quotes.find((quote) => quote.id === quoteId);

  return (
    <main className="wrap" style={{ paddingBottom: "2rem" }}>
      <div className="split">
        <div>
          <p className="kicker">Facilities desk</p>
          <h1 className="page-title">{queue?.building.name ?? "Work orders"}</h1>
          <p className="small muted">
            {queue ? (
              <>
                <span className="chip der">Derived</span> {queue.building.address}. {queue.building.neighborhood}. Built{" "}
                {queue.building.yearBuilt}. 2015 condition {queue.building.condition2015}.
                {queue.building.enrollment != null ? ` Enrollment on this row: ${queue.building.enrollment}.` : ""}
                {queue.building.enrollmentAlsoOn.length > 0
                  ? ` Also printed on ${queue.building.enrollmentAlsoOn.map((item) => `${item.name} (${item.id})`).join(", ")}. Do not add those rows.`
                  : ""}
                {queue.building.eui != null ? ` Site EUI ${queue.building.eui}, ENERGY STAR ${queue.building.energyStar}.` : ""}
              </>
            ) : (
              "Loading the queue…"
            )}
          </p>
        </div>
        <label>
          Building
          <select
            value={buildingId}
            onChange={(event) => {
              setBuildingId(event.target.value);
              setSelectedId(null);
              setRouteFrom(null);
            }}
          >
            {options.map((building) => (
              <option key={building.id} value={building.id}>
                {building.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="small">
        {queue
          ? `${queue.counts.recent} open since 2026. ${queue.counts.stale} older simulated opens are hidden unless you show them. ${queue.counts.tickets.toLocaleString("en-US")} tickets on file for this building, source SIMULATED except anything filed today.`
          : null}
      </p>
      <label className="small">
        <input type="checkbox" checked={showStale} onChange={(event) => setShowStale(event.target.checked)} /> Show
        2021–2025 simulated backlog (age is capped at 20 so it cannot outrank a new life-safety job by years alone)
      </label>
      {error ? <div className="callout bad">{error}</div> : null}

      <div className="desk">
        <section>
          <FloorPlan pins={pins} selectedId={selectedId} onPickPin={(id) => setSelectedId(id)} />
          <p className="small muted">
            Pins are open jobs. Color is the urgency tier. Walking distance is not in the score. A technician’s route
            is a separate list.
          </p>
          <div className="panel" style={{ marginTop: "0.6rem" }}>
            <div className="split">
              <h2>Ranked queue</h2>
              <span className="small muted">Tier, then score</span>
            </div>
            <div className="queue">
              {visible.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  className={item.id === selectedId ? "qrow active" : "qrow"}
                  onClick={() => setSelectedId(item.id)}
                >
                  <span className="muted">{index + 1}</span>
                  <span>
                    <strong>{item.score.issueLabel}</strong>
                    <br />
                    <span className="small">
                      {item.id} · {item.trade} · {dayLabel(item.dateOpened)} · {item.status}
                      {item.filePriority ? ` · file tag ${item.filePriority}` : ""}
                    </span>
                    <br />
                    <span className="small muted">{item.description}</span>
                  </span>
                  <span className="score">
                    {item.score.score}
                    <br />
                    <span className="small">{item.recommendation.path === "outsource" ? "Outsource" : "In-house"}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <aside className="panel" data-hold-refresh>
          {!ticket ? (
            <p>Select a pin or a row. The score breakdown and the procurement rule show here.</p>
          ) : (
            <>
              <p className="chips">
                <span className={ticket.origin === "report" ? "chip live" : "chip sim"}>
                  {ticket.origin === "report" ? "Live report" : "Simulated"}
                </span>
                {ticket.score.stale ? <span className="chip stale">Stale backlog</span> : null}
                <span className="chip">{ticket.score.tierLabel}</span>
                {ticket.classifier ? <span className="chip">{ticket.classifier}</span> : null}
              </p>
              <h2>
                {ticket.score.score} · {ticket.score.issueLabel}
              </h2>
              <p>
                {ticket.id} · {ticket.description}
              </p>
              {ticket.photoUrl ? (
                <img src={ticket.photoUrl} alt="" style={{ width: "100%", maxHeight: 180, objectFit: "cover" }} />
              ) : null}
              <div className="parts" aria-label="Score breakdown">
                <span className="part">U {ticket.score.urgency}</span>
                <span className="part">Affected {ticket.score.affected}</span>
                <span className="part">System {ticket.score.condition}</span>
                <span className="part">Repeat {ticket.score.repeat}</span>
                <span className="part">
                  Age {ticket.score.age}
                  {ticket.score.ageCapped ? " capped" : ""}
                </span>
              </div>
              <p className="small">
                Sorted by tier first, then this total. Distance is not a term. The file’s own “{ticket.filePriority || "none"}” tag is not the sort key.
                {ticket.score.ageCapped ? " Age stopped at 20 days so a year-old ticket cannot outrun a new fire alarm by seniority." : ""}
              </p>
              <p>
                <button className="btn secondary" type="button" onClick={() => setRouteFrom(ticket.id)}>
                  Route from here
                </button>
              </p>
              {routeFrom === ticket.id && route.length > 0 ? (
                <ol className="small">
                  {route.slice(0, 6).map((stop) => (
                    <li key={stop.id}>
                      {stop.id} · {stop.score.issueLabel} (priority score {stop.score.score}, floor {stop.point.floor})
                    </li>
                  ))}
                </ol>
              ) : null}

              <h3>{ticket.recommendation.path === "outsource" ? "Outsource" : "In-house"}</h3>
              <p className="small">
                <span className="chip sim">Simulated estimate</span> {money(ticket.recommendation.estimateUsd)}.{" "}
                {ticket.recommendation.estimateBasis}
              </p>
              {ticket.recommendation.systemRepairUsd != null ? (
                <p className="small">
                  <span className="chip sim">Simulated system</span> {ticket.recommendation.conditionLabel}, repair{" "}
                  {money(ticket.recommendation.systemRepairUsd)}.
                  {matchedSystem?.deficiency ? ` ${matchedSystem.deficiency}` : ""} This capital figure is not the work
                  order price.
                </p>
              ) : null}
              <ul className="small">
                {ticket.recommendation.reasons.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="small">
                <span className="chip pub">Public law</span> {ticket.recommendation.statute}. {ticket.recommendation.procurementSummary}
              </p>
              <p className="small muted">{ticket.recommendation.schoolDistrictCapNote}</p>

              <label htmlFor="actor">Your name</label>
              <input id="actor" value={actor} onChange={(event) => setActor(event.target.value)} placeholder="Facilities administrator" />
              <label htmlFor="reason">Reason</label>
              <textarea id="reason" value={reason} onChange={(event) => setReason(event.target.value)} />

              <div className="actions">
                {ticket.recommendation.path === "in-house" ? (
                  <button className="btn pine" type="button" disabled={busy} onClick={() => void decide("assign-in-house")}>
                    Sign off: keep in-house
                  </button>
                ) : null}
                <button className="btn secondary" type="button" disabled={busy} onClick={() => void requestQuotes()}>
                  Request simulated quotes
                </button>
              </div>

              {detail?.solicitation ? (
                <div>
                  <h3>Quotes</h3>
                  <p className="small">
                    <span className="chip sim">Simulated</span> {detail.solicitation.provider}. Asked by {detail.solicitation.actor}{" "}
                    at {when(detail.solicitation.at)}. No phone call was placed. Scope: {detail.solicitation.scope}
                  </p>
                  {detail.solicitation.quotes.map((quote) => (
                    <label key={quote.id} className={quote.lowestResponsible ? "quote best" : quote.lowestPrice ? "quote cheap" : "quote"}>
                      <input
                        type="radio"
                        name="quote"
                        checked={quoteId === quote.id}
                        onChange={() => {
                          setQuoteId(quote.id);
                          setAck(false);
                        }}
                      />
                      <span>
                        <strong>{quote.vendorName}</strong> · {money(quote.amountUsd)} · {dayLabel(quote.quotedOn)}
                        <br />
                        <span className="small">{quote.address}</span>
                        <br />
                        <span className="small">
                          {quote.responsible ? "Responsible on the simulated roster" : "Not responsible"}
                          {quote.lowestPrice ? " · lowest price" : ""}
                          {quote.lowestResponsible ? " · lowest responsible" : ""}
                          . {quote.responsibilityNote}
                        </span>
                      </span>
                    </label>
                  ))}
                  {selectedQuote && !selectedQuote.responsible ? (
                    <label className="small">
                      <input type="checkbox" checked={ack} onChange={(event) => setAck(event.target.checked)} /> I am
                      approving a firm the roster does not mark responsible.
                    </label>
                  ) : null}
                  <div className="actions">
                    <button className="btn" type="button" disabled={busy} onClick={() => void decide("approve")}>
                      Approve selected quote
                    </button>
                    <button className="btn danger" type="button" disabled={busy} onClick={() => void decide("deny")}>
                      Deny quotes
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="audit">
                <h3>Audit log</h3>
                {detail && detail.audit.length === 0 ? <p className="small">No decisions yet.</p> : null}
                <ul>
                  {detail?.audit.map((entry) => (
                    <li key={entry.id}>
                      <strong>{entry.action}</strong> · {entry.actor} · {when(entry.at)}
                      <br />
                      <span className="small">{entry.reason}</span>
                      {entry.detail?.quote?.vendorName ? (
                        <span className="small">
                          {" "}
                          · {entry.detail.quote.vendorName} {entry.detail.quote.amountUsd != null ? money(entry.detail.quote.amountUsd) : ""}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </aside>
      </div>
      <details className="panel" style={{ marginTop: "1rem" }}>
        <summary>How the score is calculated</summary>
        <p>
          Score = urgency + who is affected + system condition + repeat + age. Life safety 100, security 90, health / heat
          / water 80, accessibility 70, operations 40, cosmetic 15. Affected is +40 for a building-wide outage, +15 for
          instructional rooms or a floor, +10 for stairs, corridors, and entrances, and 0 for a closet or storage.
          System condition is +20 Critical or +10 Poor from the simulated systems file. Repeat is +15 when the same type
          opened at this building in the previous 30 days. Age is +1 per day, capped at 20, measured as of 29 November
          2026 for tickets opened on or before that day. The queue sorts by tier, then by score. A broken front door
          (security) outranks a closet door (operations) even if the closet ticket is older.
        </p>
      </details>
    </main>
  );
}
