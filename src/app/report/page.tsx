"use client";

import { useEffect, useMemo, useState } from "react";
import { FloorPlan } from "@/components/FloorPlan";
import { nearestBuilding } from "@/lib/geo";
import { SAMPLE_PHOTOS } from "@/lib/mockClassify";
import { TRADES, listIssues, type Trade } from "@/lib/taxonomy";

type Building = { id: string; name: string; address: string; lat: number; lon: number; neighborhood: string };

type Prefill = {
  classifier: string;
  summary: string;
  issueId: string | null;
  trade: Trade | null;
  tierLabel: string | null;
  suggestedDescription: string;
};

const ZONE_ROOM: Record<string, string> = {
  "f3-b": "310",
  "f2-b": "214",
  "f2-a": "209",
  "f1-d": "128",
};

export default function ReportPage() {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [buildingId, setBuildingId] = useState("BPS-123");
  const [room, setRoom] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [zoneLabel, setZoneLabel] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sampleId, setSampleId] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [issueId, setIssueId] = useState("");
  const [trade, setTrade] = useState<Trade>("HVAC");
  const [description, setDescription] = useState("");
  const [gps, setGps] = useState<string>("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filed, setFiled] = useState<{ id: string; buildingId: string } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const building = params.get("building");
    const qrRoom = params.get("room");
    if (building) setBuildingId(building);
    if (qrRoom && /^[1-4]\d{2}$/.test(qrRoom)) setRoom(qrRoom);
    fetch("/api/buildings")
      .then((response) => response.json())
      .then((payload: { buildings: Building[] }) => setBuildings(payload.buildings))
      .catch(() => setError("Could not load the building list."));
  }, []);

  const issues = useMemo(() => listIssues(), []);
  const selectedBuilding = buildings.find((building) => building.id === buildingId);

  async function classify(nextFile: File | null, nextSample: string) {
    setError("");
    setBusy(true);
    setFiled(null);
    const body = new FormData();
    body.set("note", note);
    if (nextSample) body.set("sampleId", nextSample);
    if (nextFile && !nextSample) body.set("file", nextFile);
    const response = await fetch("/api/classify", { method: "POST", body });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setPrefill(null);
      setError(payload.error || "Could not read that photo.");
      return;
    }
    setPrefill(payload);
    if (payload.issueId) setIssueId(payload.issueId);
    if (payload.trade) setTrade(payload.trade);
    setDescription(payload.suggestedDescription || "");
  }

  function useSample(id: string) {
    const sample = SAMPLE_PHOTOS.find((item) => item.id === id);
    if (!sample) return;
    setSampleId(id);
    setFile(null);
    setPreview(sample.file);
    void classify(null, id);
  }

  function onFile(selected: File | null) {
    setSampleId("");
    setFile(selected);
    if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setPreview(selected ? URL.createObjectURL(selected) : null);
    if (selected) void classify(selected, "");
  }

  function useGps() {
    if (!navigator.geolocation) {
      setGps("This browser has no location service.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nearest = nearestBuilding(position.coords.latitude, position.coords.longitude, buildings);
        if (!nearest) {
          setGps("No building coordinates are loaded.");
          return;
        }
        const meters = Math.round(nearest.meters);
        if (nearest.building.id === buildingId) {
          setGps(`GPS agrees this is ${nearest.building.name} (about ${meters} m). It still cannot see the room.`);
        } else {
          setGps(
            `Nearest published building is ${nearest.building.name} (${nearest.building.id}), about ${meters} m away. Indoor GPS is too coarse for a room. Stay on ${selectedBuilding?.name ?? buildingId} unless you mean to switch.`,
          );
        }
      },
      () => setGps("Location was blocked. Choose the building yourself. The room still comes from the QR code or the plan."),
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
    const roomBit = room ? ` Room ${room}.` : "";
    const text = description.includes(room) || !room ? description : `${description}${roomBit}`;
    body.set("description", text);
    if (room) body.set("room", room);
    if (zoneId) body.set("zoneId", zoneId);
    body.set("classifier", prefill?.classifier || "staff");
    if (sampleId) body.set("sampleId", sampleId);
    if (file && !sampleId) body.set("file", file);
    const response = await fetch("/api/report", { method: "POST", body });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(payload.error || "Could not file the report.");
      return;
    }
    setFiled({ id: payload.ticket.id, buildingId: payload.ticket.buildingId });
  }

  return (
    <main className="narrow" style={{ padding: "1rem 0 2rem" }}>
      <p className="kicker">Reporter · mobile</p>
      <h1 className="page-title">What is broken?</h1>
      <div className="callout">
        <strong>Privacy.</strong> Photograph the fixture, the door, or the damage. Do not photograph students or staff.
        Photos with a person in the frame are rejected and not stored. GPS is used only in this browser to name the
        nearest building. The coordinates are not saved.
      </div>

      {filed ? (
        <div className="callout ok">
          <p>
            Filed <strong>{filed.id}</strong>. It is in the live queue now.
          </p>
          <a className="btn" href={`/admin?building=${filed.buildingId}&ticket=${filed.id}`}>
            Show it on the desk
          </a>
        </div>
      ) : null}

      <p className="small">Bundled samples, or a photo from this phone.</p>
      <div className="samples">
        {SAMPLE_PHOTOS.map((sample) => (
          <button key={sample.id} type="button" onClick={() => useSample(sample.id)} aria-label={sample.label}>
            <img src={sample.file} alt="" />
            <span>{sample.label}</span>
          </button>
        ))}
      </div>
      <label className="file-btn">
        Take or upload a photo
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(event) => onFile(event.target.files?.[0] ?? null)}
        />
      </label>
      {preview ? (
        <p>
          <img src={preview} alt="Selected problem" style={{ width: "100%", marginTop: "0.6rem" }} />
        </p>
      ) : null}
      <label htmlFor="note">Optional note for the classifier</label>
      <input id="note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="steam trap, cold radiator" />

      {prefill ? (
        <div className="callout">
          <span className="chip">{prefill.classifier === "grok" ? "Grok" : "Mock classifier"}</span> {prefill.summary}
          {prefill.tierLabel ? ` Suggested tier: ${prefill.tierLabel}.` : ""}
        </div>
      ) : null}
      {error ? <div className="callout bad">{error}</div> : null}

      <label htmlFor="issue">Issue type</label>
      <select
        id="issue"
        value={issueId}
        onChange={(event) => {
          const next = issues.find((issue) => issue.id === event.target.value);
          setIssueId(event.target.value);
          if (next) {
            setTrade(next.trade);
            if (!description.trim()) setDescription(next.label);
          }
        }}
      >
        <option value="">Choose a type</option>
        {issues.map((issue) => (
          <option key={issue.id} value={issue.id}>
            {issue.label}
          </option>
        ))}
      </select>
      <label htmlFor="trade">Trade</label>
      <select id="trade" value={trade} onChange={(event) => setTrade(event.target.value as Trade)}>
        {TRADES.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
      <label htmlFor="description">Description</label>
      <textarea id="description" value={description} onChange={(event) => setDescription(event.target.value)} />

      <label htmlFor="building">Building</label>
      <select id="building" value={buildingId} onChange={(event) => setBuildingId(event.target.value)}>
        {buildings.map((building) => (
          <option key={building.id} value={building.id}>
            {building.name} ({building.id})
          </option>
        ))}
      </select>
      <p className="small muted">
        {selectedBuilding
          ? `${selectedBuilding.address}. Coordinates are derived, not a live survey.`
          : "Loading buildings…"}
      </p>
      <button className="btn secondary" type="button" onClick={useGps}>
        Confirm building with GPS
      </button>
      {gps ? <p className="small">{gps}</p> : null}

      <label htmlFor="room">Room</label>
      <input
        id="room"
        inputMode="numeric"
        value={room}
        onChange={(event) => setRoom(event.target.value.replace(/[^\d]/g, "").slice(0, 3))}
        placeholder="214"
      />
      <p className="small muted">
        {zoneLabel ? `Tapped: ${zoneLabel}. ` : ""}
        From the QR code, or tap the schematic. Rooms in the tickets run from 100 to 417.
      </p>
      <FloorPlan
        pins={[]}
        onPickZone={(zone) => {
          setZoneId(zone.id);
          setZoneLabel(zone.label);
          const hinted = ZONE_ROOM[zone.id];
          if (hinted) setRoom(hinted);
        }}
      />

      <div className="actions">
        <button className="btn block" type="button" disabled={busy || !issueId || description.trim().length < 8} onClick={() => void submit()}>
          {busy ? "Working…" : "Submit work order"}
        </button>
      </div>
    </main>
  );
}
