"use client";

import { useState } from "react";
import { FloorPlan, type Pin } from "@/components/FloorPlan";
import { dayLabel, money, when } from "@/lib/format";
import { getPhoneAgent, shortlist, type ScriptedCall } from "@/lib/phoneAgent";
import { isoToday } from "@/lib/priority";

type Ticket = {
  id: string;
  dateOpened: string;
  trade: string;
  description: string;
  status: string;
  origin: "seed" | "report";
  room: string | null;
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
    issueLabel: string;
  };
  recommendation: {
    path: "in-house" | "outsource";
    reasons: string[];
    estimateUsd: number;
    statute: string;
    procurementSummary: string;
    quotesRequired: number;
    publicNotice: boolean;
    laborHours?: number;
    materialUsd?: number;
    laborCostUsd?: number;
    etaDays?: number;
    crew?: string;
  };
};

type Quote = {
  id: string;
  vendorId?: string;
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
  solicitation: { quotes: Quote[]; simulated: boolean; scope: string } | null;
  audit: { id: string; at: string; actor: string; action: string; reason: string }[];
};

type Phase = "idle" | "dialing" | "connected" | "quoted";

export function Dashboard({
  tickets,
  pins,
  selectedId,
  highlightId,
  detail,
  actor,
  reason,
  ack,
  busy,
  error,
  onSelect,
  setActor,
  setReason,
  setAck,
  onQuotes,
  onDecide,
}: {
  tickets: Ticket[];
  pins: Pin[];
  selectedId: string | null;
  highlightId: string | null;
  detail: Detail | null;
  actor: string;
  reason: string;
  ack: boolean;
  busy: boolean;
  error: string;
  onSelect: (id: string) => void;
  setActor: (value: string) => void;
  setReason: (value: string) => void;
  setAck: (value: boolean) => void;
  onQuotes: () => void;
  onDecide: (action: "approve" | "deny" | "assign-in-house", quoteId?: string) => void;
}) {
  const ticket = tickets.find((item) => item.id === selectedId) ?? tickets[0];
  const newestLive = tickets.reduce((best, item) => {
    if (item.origin !== "report") return best;
    const number = Number(item.id.replace(/^\D+/, ""));
    return number > best ? number : best;
  }, 0);
  const [phases, setPhases] = useState<Record<string, Phase>>({});
  const [calls, setCalls] = useState<Record<string, ScriptedCall>>({});
  const [calling, setCalling] = useState(false);
  const rec = ticket?.recommendation;
  const licensed = ticket?.trade === "Elevator" || ticket?.trade === "Life safety";
  const roster = ticket ? shortlist(ticket.trade, licensed || /fire alarm|sprinkler|elevator|lift/i.test(ticket.description)) : [];

  async function runCall(vendorId: string) {
    if (!ticket || !rec) return;
    const agent = getPhoneAgent();
    setPhases((current) => ({ ...current, [vendorId]: "dialing" }));
    await wait(700);
    setPhases((current) => ({ ...current, [vendorId]: "connected" }));
    await wait(800);
    const scripted = agent.script({
      vendorId,
      scope: ticket.score.issueLabel,
      estimateUsd: Math.max(rec.estimateUsd, 500),
      quotedOn: isoToday(),
    });
    setCalls((current) => ({ ...current, [vendorId]: scripted }));
    setPhases((current) => ({ ...current, [vendorId]: "quoted" }));
  }

  async function callAll() {
    setCalling(true);
    for (const card of roster) {
      await runCall(card.id);
    }
    setCalling(false);
    if (!detail?.solicitation) onQuotes();
  }

  return (
    <div className="board">
      <section className="card queue-col">
        <h2>Queue</h2>
        <p className="tiny">Warm scores are more urgent. Distance is not in the score.</p>
        {tickets.slice(0, 18).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`qitem ${item.id === ticket?.id ? "on" : ""} ${item.id === highlightId || Number(item.id.replace(/^\D+/, "")) === newestLive ? "fresh" : ""}`}
            onClick={() => onSelect(item.id)}
          >
            <span className={`score tier-${item.score.tier}`}>{item.score.score}</span>
            <span>
              <strong>{item.score.issueLabel}</strong>
              <br />
              <span className="tiny">
                {item.origin === "report" ? "Live" : "Simulated"} · {dayLabel(item.dateOpened)}
                {item.room ? ` · room ${item.room}` : ""}
              </span>
            </span>
          </button>
        ))}
      </section>
      <section className="card plan-col">
        <h2>Quincy</h2>
        <FloorPlan pins={pins} selectedId={ticket?.id} onPickPin={onSelect} />
      </section>
      <aside className="card detail-col" data-hold>
        {!ticket || !rec ? (
          <p>Select a ticket.</p>
        ) : (
          <>
            <p className="tiny">{ticket.origin === "report" ? "Live report" : "Simulated ticket"} · {ticket.id}</p>
            <h2>{ticket.score.issueLabel}</h2>
            <p className={`score tier-${ticket.score.tier}`}>Priority {ticket.score.score}</p>
            <p>{ticket.description}</p>
            <div className="parts">
              <span className={`part ${ticket.score.tier}`}>U {ticket.score.urgency}</span>
              <span className="part">Affected {ticket.score.affected}</span>
              <span className="part">System {ticket.score.condition}</span>
              <span className="part">Repeat {ticket.score.repeat}</span>
              <span className="part">Age {ticket.score.age}{ticket.score.ageCapped ? " capped" : ""}</span>
            </div>
            <p>
              <span className={rec.path === "outsource" ? "chip out" : "chip in"}>
                {rec.path === "outsource" ? "Outsource" : "In-house"}
              </span>
            </p>
            <p className="tiny">{rec.reasons.find((line) => !line.startsWith("Rule, not"))}</p>

            {rec.path === "in-house" ? (
              <div className="reply">
                <h3>In-house estimate</h3>
                <p className="tiny">Simulated. Labor rate $85/hour is not in the ticket file. Materials are the median for this issue type.</p>
                <p>{rec.crew ?? ticket.trade}</p>
                <p>Hours {rec.laborHours ?? "—"} · labor {money(rec.laborCostUsd ?? 0)}</p>
                <p>Materials {money(rec.materialUsd ?? 0)}</p>
                <p>
                  <strong>Total {money((rec.laborCostUsd ?? 0) + (rec.materialUsd ?? 0))}</strong>
                </p>
                <p className="tiny">Target about {rec.etaDays ?? "—"} days, from the priority tier and this trade’s open 2026 backlog.</p>
                <label className="field">
                  Your name
                  <input value={actor} onChange={(event) => setActor(event.target.value)} />
                </label>
                <label className="field">
                  Reason
                  <input value={reason} onChange={(event) => setReason(event.target.value)} />
                </label>
                <button className="pill inhouse" type="button" disabled={busy} onClick={() => onDecide("assign-in-house")}>
                  Assign
                </button>
              </div>
            ) : (
              <div className="reply">
                <h3>Outsource</h3>
                <p className="tiny">
                  {rec.statute}. {rec.procurementSummary}
                  {rec.publicNotice ? " Public notice applies." : ""}
                  {rec.quotesRequired ? ` ${rec.quotesRequired} written responses.` : ""}
                </p>
                <p className="tiny">Simulated vendors. The phone numbers are not real. Nothing is dialed.</p>
                {roster.map((card) => {
                  const phase = phases[card.id] ?? "idle";
                  const call = calls[card.id];
                  return (
                    <div key={card.id} className="vendor">
                      <strong>{card.name}</strong>
                      <p className="tiny">
                        {card.trades} · {card.miles} mi · {card.rating.toFixed(1)} · {card.phone}
                      </p>
                      <p className="tiny">
                        {phase === "idle" ? "Not called" : phase === "dialing" ? "Dialing…" : phase === "connected" ? "Connected" : "Quote received"}
                      </p>
                      {call ? (
                        <>
                          {call.transcript.map((line) => (
                            <p key={line.line} className="tiny">
                              {line.who}: {line.line}
                            </p>
                          ))}
                          <p>
                            {money(call.amountUsd)} · earliest {call.earliestDate}
                          </p>
                        </>
                      ) : null}
                      <button className="pill ghost" type="button" disabled={calling || phase === "dialing" || phase === "connected"} onClick={() => void runCall(card.id)}>
                        Call
                      </button>
                    </div>
                  );
                })}
                <button className="pill" type="button" disabled={calling} onClick={() => void callAll()}>
                  {calling ? "Calling…" : "Call all 3"}
                </button>
                {detail?.solicitation ? (
                  <div>
                    <h3>Quotes</h3>
                    {detail.solicitation.quotes.map((quote) => (
                      <p key={quote.id} className="tiny">
                        {quote.vendorName} · {money(quote.amountUsd)} · {quote.responsible ? "Responsible" : "Not responsible"}
                        {quote.lowestResponsible ? " · lowest responsible" : ""}
                        {quote.lowestPrice ? " · lowest price" : ""}
                        <button className="pill approve" type="button" disabled={busy} onClick={() => onDecide("approve", quote.id)}>
                          Approve
                        </button>
                      </p>
                    ))}
                    {!detail.solicitation.quotes.every((quote) => quote.responsible) ? (
                      <label className="tiny">
                        <input type="checkbox" checked={ack} onChange={(event) => setAck(event.target.checked)} /> I know this firm may not be responsible
                      </label>
                    ) : null}
                    <button className="pill deny" type="button" disabled={busy} onClick={() => onDecide("deny")}>
                      Deny
                    </button>
                  </div>
                ) : null}
                <label className="field">
                  Your name
                  <input value={actor} onChange={(event) => setActor(event.target.value)} />
                </label>
                <label className="field">
                  Reason
                  <input value={reason} onChange={(event) => setReason(event.target.value)} />
                </label>
              </div>
            )}
            {error ? <p className="err">{error}</p> : null}
            {detail?.audit.map((entry) => (
              <p key={entry.id} className="tiny">
                <span className={`decision-${entry.action}`}>{entry.action}</span> · {entry.actor} · {when(entry.at)} · {entry.reason}
              </p>
            ))}
          </>
        )}
      </aside>
    </div>
  );
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
