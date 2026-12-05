"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Image as ImageIcon,
  LayoutList,
  Map,
  MapPin,
  MoreHorizontal,
  Paperclip,
  Search,
  SquarePen,
} from "lucide-react";
import { Dashboard } from "@/components/Dashboard";
import { FloorPlan, type Pin } from "@/components/FloorPlan";
import { IPhoneFrame } from "@/components/IPhoneFrame";
import { PhoneReport } from "@/components/PhoneReport";
import { readLive } from "@/lib/liveSync";
import { nearestBuilding } from "@/lib/geo";
import { dayLabel, money, when } from "@/lib/format";
import { SAMPLE_PHOTOS } from "@/lib/mockClassify";
import { routeOrder } from "@/lib/routing";
import { TRADES, listIssues, type Trade } from "@/lib/taxonomy";

export type View = "desk" | "report" | "plan" | "approvals";

type Building = { id: string; name: string; address: string; lat: number; lon: number };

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
    estimateBasis: string;
    statute: string;
    quotesRequired: number;
    publicNotice: boolean;
    procurementSummary: string;
    schoolDistrictCapNote: string;
    systemRepairUsd: number | null;
    conditionLabel: string | null;
    laborHours?: number;
    materialUsd?: number;
    laborCostUsd?: number;
    etaDays?: number;
    crew?: string;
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
  solicitation: { id: string; at: string; actor: string; scope: string; simulated: boolean; quotes: Quote[] } | null;
  audit: { id: string; at: string; actor: string; action: string; reason: string; detail: { quote?: { vendorName?: string; amountUsd?: number } } | null }[];
};

type QueuePayload = {
  building: { id: string; name: string; address: string; enrollment: number | null; enrollmentAlsoOn: { id: string; name: string }[] };
  tickets: Ticket[];
  counts: { recent: number; stale: number };
};

const ZONE_ROOM: Record<string, string> = { "f3-b": "310", "f2-b": "214", "f2-a": "209", "f1-d": "128" };

function shortHandle(name: string) {
  return (name.split(",")[0] || "school").split(" ")[0].toLowerCase();
}

function tradeClass(trade: string) {
  return `trade-${trade.toLowerCase().replace(/\s+/g, "-")}`;
}

export function Shell({ view }: { view: View }) {
  const router = useRouter();
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [buildingId, setBuildingId] = useState("BPS-123");
  const [queue, setQueue] = useState<QueuePayload | null>(null);
  const [showStale, setShowStale] = useState(false);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"queue" | "route">("queue");
  const [routeFrom, setRouteFrom] = useState<string | null>(null);
  const [pinId, setPinId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [justFiled, setJustFiled] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [extra, setExtra] = useState<Ticket[]>([]);
  const [phoneOpen, setPhoneOpen] = useState(true);
  const seenIds = useRef<Set<string> | null>(null);
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sampleId, setSampleId] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [issueId, setIssueId] = useState("");
  const [trade, setTrade] = useState<Trade>("HVAC");
  const [description, setDescription] = useState("");
  const [room, setRoom] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [classifier, setClassifier] = useState("staff");
  const [analysis, setAnalysis] = useState("");
  const [gps, setGps] = useState("");
  const [actor, setActor] = useState("");
  const [reason, setReason] = useState("");
  const [ack, setAck] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const issues = useMemo(() => listIssues(), []);

  const loadQueue = useCallback(async (id: string) => {
    const response = await fetch(`/api/work-orders?building=${encodeURIComponent(id)}`);
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error || "Could not load the queue.");
      return;
    }
    setQueue(payload);
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    const response = await fetch(`/api/work-orders/${encodeURIComponent(id)}`);
    const payload = await response.json();
    if (!response.ok) return;
    setDetail(payload);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const building = params.get("building");
    const qrRoom = params.get("room");
    const ticket = params.get("ticket");
    if (building) setBuildingId(building);
    if (qrRoom && /^[1-4]\d{2}$/.test(qrRoom)) setRoom(qrRoom);
    if (ticket) {
      setOpenId(ticket);
      setPinId(ticket);
      setJustFiled(ticket);
    }
    fetch("/api/buildings")
      .then((response) => response.json())
      .then((payload: { buildings: Building[] }) => setBuildings(payload.buildings))
      .catch(() => setError("Could not load buildings."));
  }, []);

  useEffect(() => {
    void loadQueue(buildingId);
    const timer = window.setInterval(() => {
      if (document.activeElement?.closest("[data-hold]")) return;
      void loadQueue(buildingId);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [buildingId, loadQueue]);

  useEffect(() => {
    if (openId) void loadDetail(openId);
    else setDetail(null);
  }, [openId, loadDetail]);

  useEffect(() => {
    if (!queue) return;
    const ids = queue.tickets.map((ticket) => ticket.id);
    if (seenIds.current) {
      const fresh = queue.tickets.filter((ticket) => !seenIds.current?.has(ticket.id) && ticket.origin === "report");
      if (fresh[0]) {
        setHighlightId(fresh[0].id);
        setOpenId(fresh[0].id);
        setJustFiled(fresh[0].id);
      }
    }
    seenIds.current = new Set(ids);
  }, [queue]);

  const building = buildings.find((item) => item.id === buildingId);
  const handle = shortHandle(queue?.building.name || building?.name || "quincy");

  useEffect(() => {
    const apply = (ticket: Ticket) => {
      setExtra((current) => [ticket, ...current.filter((item) => item.id !== ticket.id)]);
      setHighlightId(ticket.id);
      setOpenId(ticket.id);
      setJustFiled(ticket.id);
    };
    setExtra(readLive() as Ticket[]);
    const onCustom = (event: Event) => apply((event as CustomEvent<Ticket>).detail);
    window.addEventListener("wo-live", onCustom);
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("workorder-ai");
      channel.onmessage = (message) => apply(message.data as Ticket);
    } catch {
      channel = null;
    }
    return () => {
      window.removeEventListener("wo-live", onCustom);
      channel?.close();
    };
  }, []);

  const ranked = useMemo(() => {
    const tickets = (queue?.tickets ?? []).filter((ticket) => showStale || !ticket.score.stale);
    const q = query.trim().toLowerCase();
    return tickets.filter((ticket) => {
      if (!q) return true;
      return `${ticket.id} ${ticket.description} ${ticket.trade} ${ticket.score.issueLabel}`.toLowerCase().includes(q);
    });
  }, [queue, showStale, query]);

  const feed = useMemo(() => {
    const known = new Set(ranked.map((ticket) => ticket.id));
    let list = [...extra.filter((ticket) => !known.has(ticket.id)), ...ranked];
    if (view === "approvals") list = list.filter((ticket) => ticket.recommendation.path === "outsource");
    if (view === "plan" && pinId) list = list.filter((ticket) => ticket.id === pinId);
    if (view === "desk" && mode === "route" && list.length > 1) {
      const start = list.find((ticket) => ticket.id === routeFrom) ?? list[0];
      const ordered = routeOrder(
        start.point,
        list.map((ticket) => ({ ...ticket.point, id: ticket.id })),
      );
      list = ordered.map((point) => list.find((ticket) => ticket.id === point.id)!).filter(Boolean);
    }
    if (justFiled) {
      const fresh = list.find((ticket) => ticket.id === justFiled);
      if (fresh) list = [fresh, ...list.filter((ticket) => ticket.id !== justFiled)];
    }
    return list;
  }, [ranked, extra, view, pinId, mode, routeFrom, justFiled]);

  const pins: Pin[] = ranked.map((ticket) => ({
    id: ticket.id,
    x: ticket.point.x,
    y: ticket.point.y,
    floor: ticket.point.floor,
    tier: ticket.score.tier,
    label: `${ticket.id} · ${ticket.score.score}`,
  }));

  function href(path: string) {
    const params = new URLSearchParams();
    if (buildingId) params.set("building", buildingId);
    if (room) params.set("room", room);
    const text = params.toString();
    return text ? `${path}?${text}` : path;
  }

  async function classify(nextFile: File | null, nextSample: string) {
    setError("");
    setBusy(true);
    const body = new FormData();
    body.set("note", note);
    if (nextSample) body.set("sampleId", nextSample);
    if (nextFile && !nextSample) body.set("file", nextFile);
    const response = await fetch("/api/classify", { method: "POST", body });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setAnalysis("");
      setError(payload.error || "Could not read that photo.");
      return;
    }
    setClassifier(payload.classifier || "mock");
    setAnalysis(payload.summary || "");
    if (payload.issueId) setIssueId(payload.issueId);
    if (payload.trade) setTrade(payload.trade);
    setDescription(payload.suggestedDescription || description);
  }

  function useGps() {
    if (!navigator.geolocation) {
      setGps("This browser has no location service.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nearest = nearestBuilding(position.coords.latitude, position.coords.longitude, buildings);
        if (!nearest) return;
        const meters = Math.round(nearest.meters);
        if (nearest.building.id === buildingId) {
          setGps(`GPS agrees: ${nearest.building.name}, about ${meters} m. Too coarse for a room.`);
        } else {
          setGps(`Nearest school is ${nearest.building.name} (${meters} m). Indoor GPS cannot place a room.`);
        }
      },
      () => setGps("Location was blocked. The building stays on the one you picked."),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  async function submit() {
    setError("");
    setBusy(true);
    const body = new FormData();
    body.set("buildingId", buildingId);
    body.set("issueId", issueId);
    body.set("trade", trade);
    const text = room && !description.includes(room) ? `${description} Room ${room}.` : description;
    body.set("description", text);
    if (room) body.set("room", room);
    if (zoneId) body.set("zoneId", zoneId);
    body.set("classifier", classifier);
    if (sampleId) body.set("sampleId", sampleId);
    if (file && !sampleId) body.set("file", file);
    const response = await fetch("/api/report", { method: "POST", body });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(payload.error || "Could not file that.");
      return;
    }
    const id = payload.ticket.id as string;
    setJustFiled(id);
    setOpenId(id);
    setNote("");
    setDescription("");
    setAnalysis("");
    setPreview(null);
    setSampleId("");
    setFile(null);
    await loadQueue(buildingId);
    if (view !== "desk") router.push(`/?building=${buildingId}&ticket=${id}`);
  }

  async function requestQuotes(workOrderId: string) {
    setBusy(true);
    setError("");
    const response = await fetch("/api/quotes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workOrderId, actor }),
    });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(payload.error || "Could not request quotes.");
      return;
    }
    setDetail(payload);
  }

  async function decide(workOrderId: string, action: "approve" | "deny" | "assign-in-house", quoteId?: string) {
    setBusy(true);
    setError("");
    const response = await fetch("/api/decisions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workOrderId, actor, action, reason, quoteId, acknowledgeNonResponsible: ack }),
    });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(payload.error || "Could not record that.");
      return;
    }
    setDetail(payload);
    setReason("");
    setAck(false);
    void loadQueue(buildingId);
  }

  const nav = [
    { id: "desk" as const, href: href("/"), label: "Desk", icon: LayoutList },
    { id: "report" as const, href: href("/report"), label: "Report", icon: SquarePen },
    { id: "plan" as const, href: href("/plan"), label: "Floor plan", icon: Map },
    { id: "approvals" as const, href: href("/approvals"), label: "Approvals", icon: BadgeCheck },
  ];

  return (
    <div className="shell">
      <aside className="side">
        <a className="brand" href={href("/")}>
          <span className="mark" aria-hidden>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M2 3.5h10M2 7h7M2 10.5h5" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </span>
          <strong>Workorder</strong>
        </a>
        {nav.map((item) => (
          <a key={item.id} className={view === item.id ? "nav-item active" : "nav-item"} href={item.href}>
            <item.icon />
            {item.label}
          </a>
        ))}
        <label className="tiny" style={{ margin: "12px 8px 0" }}>
          Building
          <select className="building-select" value={buildingId} onChange={(event) => setBuildingId(event.target.value)} aria-label="Building">
            {buildings.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="side-grow" />
        <div className="who">
          <span className="avatar">Q</span>
          Quincy desk
        </div>
      </aside>

      <div className="main">
        <header className="top">
          <label className="search">
            <Search size={16} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label="Search work orders" />
          </label>
        </header>

        {view === "desk" ? (
          <div className="stage">
            {phoneOpen ? (
              <div className="dock">
                <button type="button" className="tiny" onClick={() => setPhoneOpen(false)}>
                  Hide phone
                </button>
                <IPhoneFrame docked>
                  <PhoneReport embedded onClose={() => setPhoneOpen(false)} />
                </IPhoneFrame>
              </div>
            ) : (
              <button type="button" className="pill ghost" onClick={() => setPhoneOpen(true)}>
                Show phone
              </button>
            )}
          <Dashboard
            tickets={feed}
            pins={pins}
            selectedId={openId}
            highlightId={highlightId ?? justFiled}
            detail={openId && detail?.ticket.id === openId ? detail : null}
            actor={actor}
            reason={reason}
            ack={ack}
            busy={busy}
            error={error}
            onSelect={(id) => {
              setOpenId(id);
              setPinId(id);
            }}
            setActor={setActor}
            setReason={setReason}
            setAck={setAck}
            onQuotes={() => {
              if (openId) void requestQuotes(openId);
            }}
            onDecide={(action, quoteId) => {
              if (openId) void decide(openId, action, quoteId);
            }}
          />
          </div>
        ) : null}

        <div className={view === "desk" ? "column desk-narrow" : "column"}>
          <label className="building-select mobile-only">
            <select value={buildingId} onChange={(event) => setBuildingId(event.target.value)} aria-label="Building">
              {buildings.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>

          {view === "desk" || view === "report" ? (
            <Composer
              note={note}
              setNote={setNote}
              description={description}
              setDescription={setDescription}
              issueId={issueId}
              setIssueId={setIssueId}
              trade={trade}
              setTrade={setTrade}
              room={room}
              setRoom={setRoom}
              analysis={analysis}
              classifier={classifier}
              preview={preview}
              gps={gps}
              error={error}
              busy={busy}
              issues={issues}
              buildingLabel={queue?.building.name || building?.name || "Josiah Quincy Elementary"}
              showPlan={view === "report"}
              pins={pins}
              onSample={(id) => {
                const sample = SAMPLE_PHOTOS.find((item) => item.id === id);
                setSampleId(id);
                setFile(null);
                setPreview(sample?.file ?? null);
                void classify(null, id);
              }}
              onFile={(selected) => {
                setSampleId("");
                setFile(selected);
                setPreview(selected ? URL.createObjectURL(selected) : null);
                if (selected) void classify(selected, "");
              }}
              onGps={useGps}
              onZone={(zone) => {
                setZoneId(zone.id);
                const hinted = ZONE_ROOM[zone.id];
                if (hinted) setRoom(hinted);
              }}
              onSubmit={() => void submit()}
            />
          ) : null}

          {view === "desk" ? (
            <div className="tabs">
              <button type="button" className={mode === "queue" ? "on" : ""} onClick={() => setMode("queue")}>
                Queue
              </button>
              <div className="right">
                <button
                  type="button"
                  className={mode === "route" ? "on" : ""}
                  onClick={() => {
                    setMode("route");
                    setRouteFrom(openId ?? feed[0]?.id ?? null);
                  }}
                >
                  Route
                </button>
                <button type="button" onClick={() => setShowStale((value) => !value)}>
                  {showStale ? "Hide older" : "Older"}
                </button>
              </div>
            </div>
          ) : null}

          {view === "plan" ? (
            <>
              <div className="card warm">A schematic of the spaces named in Quincy tickets. Not a measured drawing.</div>
              <div className="card plan-card">
                <FloorPlan
                  pins={pins}
                  selectedId={pinId}
                  onPickPin={(id) => {
                    setPinId(id);
                    setOpenId(id);
                  }}
                />
                <p className="tiny">Tap a dot to filter the list. Distance is only for the route tab, not the score.</p>
                {pinId ? (
                  <button type="button" className="tiny" onClick={() => setPinId(null)}>
                    Show every open pin
                  </button>
                ) : null}
              </div>
            </>
          ) : null}

          {view === "approvals" ? <p className="tiny">Outsource recommendations. A person approves or denies. Nothing is awarded automatically.</p> : null}

          {mode === "route" && view === "desk" ? (
            <p className="tiny">Walking order from {routeFrom || "the first open job"}. Priority scores are unchanged.</p>
          ) : null}

          {view === "report" ? null : feed.map((ticket) => (
            <Post
              key={ticket.id}
              ticket={ticket}
              handle={handle}
              open={openId === ticket.id}
              detail={openId === ticket.id ? detail : null}
              actor={actor}
              reason={reason}
              ack={ack}
              busy={busy}
              error={openId === ticket.id ? error : ""}
              onToggle={() => setOpenId(openId === ticket.id ? null : ticket.id)}
              onRoute={() => {
                setRouteFrom(ticket.id);
                setMode("route");
                if (view !== "desk") router.push(href("/"));
              }}
              onMap={() => {
                setPinId(ticket.id);
                router.push(href("/plan"));
              }}
              setActor={setActor}
              setReason={setReason}
              setAck={setAck}
              onQuotes={() => void requestQuotes(ticket.id)}
              onDecide={(action, quoteId) => void decide(ticket.id, action, quoteId)}
            />
          ))}
          {view !== "report" && feed.length === 0 ? <p className="tiny">Nothing in this list.</p> : null}
          {view !== "report" && queue ? (
            <p className="tiny">
              {queue.counts.recent} open since 2026
              {queue.building.enrollment != null ? ` · enrollment ${queue.building.enrollment} on this row` : ""}
              {queue.building.enrollmentAlsoOn.length
                ? ` · also printed on ${queue.building.enrollmentAlsoOn.map((item) => item.id).join(", ")}`
                : ""}
              . Derived building. Simulated tickets, except anything filed here.
            </p>
          ) : null}
        </div>
      </div>

      <nav className="tabbar">
        {nav.map((item) => (
          <a key={item.id} className={view === item.id ? "active" : ""} href={item.href}>
            <item.icon />
            {item.label}
          </a>
        ))}
      </nav>
    </div>
  );
}

function Composer(props: {
  note: string;
  setNote: (value: string) => void;
  description: string;
  setDescription: (value: string) => void;
  issueId: string;
  setIssueId: (value: string) => void;
  trade: Trade;
  setTrade: (value: Trade) => void;
  room: string;
  setRoom: (value: string) => void;
  analysis: string;
  classifier: string;
  preview: string | null;
  gps: string;
  error: string;
  busy: boolean;
  issues: ReturnType<typeof listIssues>;
  buildingLabel: string;
  showPlan: boolean;
  pins: Pin[];
  onSample: (id: string) => void;
  onFile: (file: File | null) => void;
  onGps: () => void;
  onZone: (zone: { id: string }) => void;
  onSubmit: () => void;
}) {
  return (
    <section className="card composer" data-hold>
      <div className="composer-row">
        <span className="avatar sm">Q</span>
        <textarea
          value={props.description}
          placeholder="What needs fixing?"
          aria-label="What needs fixing?"
          onChange={(event) => {
            props.setNote(event.target.value);
            props.setDescription(event.target.value);
          }}
        />
      </div>
      {props.preview ? <img className="preview" src={props.preview} alt="" /> : null}
      <div className="samples" aria-label="Sample photos">
        {SAMPLE_PHOTOS.map((sample) => (
          <button key={sample.id} type="button" onClick={() => props.onSample(sample.id)} aria-label={sample.label}>
            <img src={sample.file} alt="" />
          </button>
        ))}
      </div>
      <div className="split">
        <div className="icon-row">
          <label className="icon-btn" aria-label="Add a photo">
            <ImageIcon />
            <input
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(event) => props.onFile(event.target.files?.[0] ?? null)}
            />
          </label>
          <span className="icon-btn" aria-hidden>
            <Paperclip />
          </span>
        </div>
        <button className="pill" type="button" disabled={props.busy || !props.issueId || props.description.trim().length < 8} onClick={props.onSubmit}>
          {props.busy ? "Sending" : "Submit"}
        </button>
      </div>
      <p className="tiny">
        Do not photograph students. Photos of a person are refused and not stored. {props.buildingLabel}. Room {props.room || "—"}.{" "}
        <button type="button" onClick={props.onGps}>
          Confirm building with GPS
        </button>
        . Coordinates are not saved.
      </p>
      {props.gps ? <p className="tiny">{props.gps}</p> : null}
      {props.error ? <p className="err">{props.error}</p> : null}
      {props.analysis ? (
        <div className="thread">
          <div className="reply">
            <div className="post-top">
              <span className="avatar sm trade-hvac">AI</span>
              <span className="handle">Analysis</span>
              <span className="tiny">{props.classifier === "grok" ? "Grok" : "Mock"}</span>
            </div>
            <p className="post-body">{props.analysis}</p>
            <label className="field">
              Issue
              <select
                value={props.issueId}
                onChange={(event) => {
                  props.setIssueId(event.target.value);
                  const next = props.issues.find((issue) => issue.id === event.target.value);
                  if (next) props.setTrade(next.trade);
                }}
              >
                <option value="">Choose</option>
                {props.issues.map((issue) => (
                  <option key={issue.id} value={issue.id}>
                    {issue.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Trade
              <select value={props.trade} onChange={(event) => props.setTrade(event.target.value as Trade)}>
                {TRADES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Description
              <textarea value={props.description} onChange={(event) => props.setDescription(event.target.value)} />
            </label>
            <label className="field">
              Room
              <input value={props.room} inputMode="numeric" onChange={(event) => props.setRoom(event.target.value.replace(/\D/g, "").slice(0, 3))} />
            </label>
          </div>
        </div>
      ) : null}
      {props.showPlan ? (
        <div className="card plan-card" style={{ marginTop: 10 }}>
          <FloorPlan pins={props.pins} onPickZone={props.onZone} />
          <p className="tiny">Tap a space to set the room. QR links can set it too.</p>
        </div>
      ) : null}
    </section>
  );
}

function Post({
  ticket,
  handle,
  open,
  detail,
  actor,
  reason,
  ack,
  busy,
  error,
  onToggle,
  onRoute,
  onMap,
  setActor,
  setReason,
  setAck,
  onQuotes,
  onDecide,
}: {
  ticket: Ticket;
  handle: string;
  open: boolean;
  detail: Detail | null;
  actor: string;
  reason: string;
  ack: boolean;
  busy: boolean;
  error: string;
  onToggle: () => void;
  onRoute: () => void;
  onMap: () => void;
  setActor: (value: string) => void;
  setReason: (value: string) => void;
  setAck: (value: boolean) => void;
  onQuotes: () => void;
  onDecide: (action: "approve" | "deny" | "assign-in-house", quoteId?: string) => void;
}) {
  const reasonLine = ticket.recommendation.reasons.find((line) => !line.startsWith("Rule, not")) ?? ticket.recommendation.reasons[0];
  return (
    <article className="card">
      <div className="post-top">
        <span className={`avatar sm ${tradeClass(ticket.trade)}`}>{ticket.trade.slice(0, 1)}</span>
        <div>
          <div>
            <span className="handle">@{handle}</span> <span className="tiny">{dayLabel(ticket.dateOpened)}</span>
          </div>
        </div>
        <span className={`score tier-${ticket.score.tier}`}>Priority {ticket.score.score}</span>
        <button type="button" className="quiet" aria-label="Open" onClick={onToggle}>
          <MoreHorizontal />
        </button>
      </div>
      <p className="post-body">{ticket.description}</p>
      {ticket.photoUrl ? <img src={ticket.photoUrl} alt="" style={{ borderRadius: 12, maxHeight: 180, objectFit: "cover", width: "100%" }} /> : null}
      <p className="edited">
        {ticket.origin === "report" ? "Live" : "Simulated"} · {ticket.trade} ·{" "}
        <span className={`chip ${ticket.score.tier}`}>{ticket.score.tierLabel}</span>{" "}
        <span className={ticket.recommendation.path === "outsource" ? "chip out" : "chip in"}>
          {ticket.recommendation.path === "outsource" ? "Outsource" : "In-house"}
        </span>
        {ticket.room ? ` · room ${ticket.room}` : ""} · {ticket.status}
        {ticket.score.stale ? " · older backlog" : ""}
      </p>
      <div className="icon-row">
        <button type="button" className="icon-btn" aria-label="Details" onClick={onToggle}>
          <SquarePen />
        </button>
        <button type="button" className="icon-btn" aria-label="Route from here" onClick={onRoute}>
          <MapPin />
        </button>
        <button type="button" className="icon-btn" aria-label="Show on the plan" onClick={onMap}>
          <Map />
        </button>
      </div>
      {open ? (
        <div className="thread" data-hold>
          <div className="reply">
            <div className="handle">Score</div>
            <p className="tiny">
              Tier first, then this total. The file tag {ticket.filePriority || "none"} is not the sort. Walking distance is not in the score.
            </p>
            <div className="parts">
              <span className={`part ${ticket.score.tier}`}>U {ticket.score.urgency}</span>
              <span className="part">Affected {ticket.score.affected}</span>
              <span className="part">System {ticket.score.condition}</span>
              <span className="part">Repeat {ticket.score.repeat}</span>
              <span className="part">Age {ticket.score.age}{ticket.score.ageCapped ? " capped" : ""}</span>
            </div>
          </div>
          <div className="reply">
            <div className={ticket.recommendation.path === "outsource" ? "handle decision-solicit" : "handle decision-assign-in-house"}>
              {ticket.recommendation.path === "outsource" ? "Outsource" : "In-house"}
            </div>
            <p className="post-body">{reasonLine}</p>
            <p className="tiny">
              {money(ticket.recommendation.estimateUsd)} simulated estimate. {ticket.recommendation.estimateBasis}
            </p>
            {ticket.recommendation.systemRepairUsd != null ? (
              <p className="tiny">
                System {ticket.recommendation.conditionLabel}, simulated repair {money(ticket.recommendation.systemRepairUsd)}. Not this work order.
              </p>
            ) : null}
            <p className="tiny">
              Public · {ticket.recommendation.statute}. {ticket.recommendation.procurementSummary}
              {ticket.recommendation.publicNotice ? " Public notice applies." : ""}
              {ticket.recommendation.quotesRequired ? ` ${ticket.recommendation.quotesRequired} written responses.` : ""}
            </p>
            <p className="tiny">{ticket.recommendation.schoolDistrictCapNote}</p>
            <label className="field">
              Your name
              <input value={actor} onChange={(event) => setActor(event.target.value)} />
            </label>
            <label className="field">
              Reason
              <input value={reason} onChange={(event) => setReason(event.target.value)} />
            </label>
            <div className="actions">
              {ticket.recommendation.path === "in-house" ? (
                <button className="pill inhouse" type="button" disabled={busy} onClick={() => onDecide("assign-in-house")}>
                  Keep in-house
                </button>
              ) : null}
              <button className="pill ghost" type="button" disabled={busy} onClick={onQuotes}>
                Get quotes
              </button>
            </div>
          </div>
          {detail?.solicitation
            ? detail.solicitation.quotes.map((quote) => (
                <div className="reply" key={quote.id}>
                  <div className="handle">{quote.vendorName}</div>
                  <p className="post-body">
                    {money(quote.amountUsd)} · {dayLabel(quote.quotedOn)}
                  </p>
                  <p className="tiny">
                    Simulated · {quote.address}. {quote.responsible ? "Responsible" : "Not responsible"}.
                    {quote.lowestPrice ? " Lowest price." : ""}
                    {quote.lowestResponsible ? " Lowest responsible." : ""} {quote.responsibilityNote}
                  </p>
                  {!quote.responsible ? (
                    <label className="tiny">
                      <input type="checkbox" checked={ack} onChange={(event) => setAck(event.target.checked)} /> Approve even though this firm is not marked responsible
                    </label>
                  ) : null}
                  <div className="actions">
                    <button className="pill approve" type="button" disabled={busy} onClick={() => onDecide("approve", quote.id)}>
                      Approve
                    </button>
                  </div>
                </div>
              ))
            : null}
          {detail?.solicitation ? (
            <div className="reply">
              <button className="pill deny" type="button" disabled={busy} onClick={() => onDecide("deny")}>
                Deny quotes
              </button>
            </div>
          ) : null}
          {detail?.audit.map((entry) => (
            <div className="reply" key={entry.id}>
              <div className={`handle decision-${entry.action}`}>Audit · {entry.action}</div>
              <p className="tiny">
                {entry.actor} · {when(entry.at)}
                {entry.detail?.quote?.vendorName ? ` · ${entry.detail.quote.vendorName}` : ""}
                {entry.detail?.quote?.amountUsd != null ? ` ${money(entry.detail.quote.amountUsd)}` : ""}
              </p>
              <p className="post-body">{entry.reason}</p>
            </div>
          ))}
          {error ? <p className="err">{error}</p> : null}
        </div>
      ) : null}
    </article>
  );
}
