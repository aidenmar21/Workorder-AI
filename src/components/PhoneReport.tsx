"use client";

import { useEffect, useState } from "react";
import { FloorPlan } from "@/components/FloorPlan";
import { nearestBuilding } from "@/lib/geo";
import { SAMPLE_PHOTOS } from "@/lib/mockClassify";
import { listIssues, type Trade } from "@/lib/taxonomy";

type Building = { id: string; name: string; address: string; lat: number; lon: number };

const STEPS = ["Photo", "Issue", "Details", "Place"];
const ZONE_ROOM: Record<string, string> = { "f3-b": "310", "f2-b": "214", "f2-a": "209", "f1-d": "128" };

export function PhoneReport() {
  const [step, setStep] = useState(0);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [buildingId, setBuildingId] = useState("BPS-123");
  const [file, setFile] = useState<File | null>(null);
  const [extra, setExtra] = useState(false);
  const [sampleId, setSampleId] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [issueId, setIssueId] = useState("");
  const [trade, setTrade] = useState<Trade>("HVAC");
  const [tierLabel, setTierLabel] = useState("");
  const [tier, setTier] = useState("health");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [classifier, setClassifier] = useState("mock");
  const [room, setRoom] = useState("");
  const [floor, setFloor] = useState("2");
  const [zoneId, setZoneId] = useState("");
  const [students, setStudents] = useState<"room" | "floor" | "building">("room");
  const [gpsNote, setGpsNote] = useState("Using the school pin.");
  const [userPin, setUserPin] = useState<{ x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ id: string; score: number; tier: string } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const building = params.get("building");
    const qrRoom = params.get("room");
    if (building) setBuildingId(building);
    if (qrRoom && /^[1-4]\d{2}$/.test(qrRoom)) {
      setRoom(qrRoom);
      setFloor(qrRoom[0]);
    }
    fetch("/api/buildings")
      .then((response) => response.json())
      .then((payload: { buildings: Building[] }) => setBuildings(payload.buildings))
      .catch(() => setError("Could not load schools."));
  }, []);

  const building = buildings.find((item) => item.id === buildingId);
  const issues = listIssues();

  async function classify(nextFile: File | null, nextSample: string) {
    setError("");
    setBusy(true);
    const body = new FormData();
    if (nextSample) body.set("sampleId", nextSample);
    if (nextFile && !nextSample) body.set("file", nextFile);
    const response = await fetch("/api/classify", { method: "POST", body });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(payload.error || "Could not read that photo.");
      return;
    }
    setClassifier(payload.classifier || "mock");
    if (payload.issueId) setIssueId(payload.issueId);
    if (payload.label) setLabel(payload.label);
    if (payload.trade) setTrade(payload.trade);
    if (payload.tier) setTier(payload.tier);
    if (payload.tierLabel) setTierLabel(payload.tierLabel);
    if (payload.suggestedDescription) setDescription(payload.suggestedDescription);
    setStep(1);
  }

  function locate() {
    if (!navigator.geolocation || buildings.length === 0) {
      setGpsNote("Location is off. Using the school pin.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nearest = nearestBuilding(position.coords.latitude, position.coords.longitude, buildings);
        const pin = project(position.coords.latitude, position.coords.longitude);
        setUserPin(pin);
        if (nearest && nearest.meters < 150) {
          setBuildingId(nearest.building.id);
          setGpsNote(`GPS puts you at ${nearest.building.name}.`);
        } else if (nearest) {
          setGpsNote(`Nearest school is ${nearest.building.name}, about ${Math.round(nearest.meters)} m away. Keeping ${building?.name ?? "this building"}.`);
        }
      },
      () => setGpsNote("Location was blocked. Using the school pin."),
      { enableHighAccuracy: true, timeout: 4000 },
    );
  }

  async function submit() {
    setBusy(true);
    setError("");
    const who = students === "building" ? " Affects the building." : students === "floor" ? " Affects the whole floor." : " Affects one classroom.";
    const floorBit = floor ? ` Floor ${floor}.` : "";
    const text = `${description}${room && !description.includes(room) ? ` Room ${room}.` : ""}${floorBit}${who}`;
    const body = new FormData();
    body.set("buildingId", buildingId);
    body.set("issueId", issueId);
    body.set("trade", trade);
    body.set("description", text.trim());
    if (room) body.set("room", room);
    if (zoneId) body.set("zoneId", zoneId);
    body.set("classifier", classifier);
    if (sampleId) body.set("sampleId", sampleId);
    if (file && !sampleId) body.set("file", file);
    const response = await fetch("/api/report", { method: "POST", body });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(payload.error || "Could not send that.");
      return;
    }
    setSent({ id: payload.ticket.id, score: payload.ticket.score.score, tier: payload.ticket.score.tier });
  }

  const school = building ? project(building.lat, building.lon) : { x: 140, y: 90 };

  return (
    <main className="phone">
      <div className="dots" aria-label="Progress">
        {STEPS.map((name, index) => (
          <i key={name} className={sent || index <= step ? "on" : ""} title={name} />
        ))}
      </div>
      <p className="tiny" style={{ textAlign: "center", margin: "8px 0 14px" }}>
        {sent ? "Sent" : STEPS[step]}
      </p>

      {sent ? (
        <section className="card">
          <h1 style={{ fontSize: 22, margin: "4px 0 8px" }}>Sent to facilities</h1>
          <p>
            {sent.id}
            <br />
            <span className={`score tier-${sent.tier}`}>Priority {sent.score}</span>
          </p>
          <div className="track" aria-label="Status">
            <span className="on">Sent</span>
            <span className="on">Queued</span>
            <span>Assigned</span>
          </div>
          <a className="pill" href={`/?building=${buildingId}&ticket=${sent.id}`} style={{ marginTop: 16 }}>
            See the desk
          </a>
        </section>
      ) : null}

      {!sent && step === 0 ? (
        <section>
          <label className="capture">
            {preview ? <img src={preview} alt="" /> : <span>Take or upload a photo</span>}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(event) => {
                const next = event.target.files?.[0] ?? null;
                setSampleId("");
                setFile(next);
                setPreview(next ? URL.createObjectURL(next) : null);
                if (next) void classify(next, "");
              }}
            />
          </label>
          <div className="samples big">
            {SAMPLE_PHOTOS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                aria-label={sample.label}
                onClick={() => {
                  setSampleId(sample.id);
                  setFile(null);
                  setPreview(sample.file);
                  void classify(null, sample.id);
                }}
              >
                <img src={sample.file} alt="" />
              </button>
            ))}
          </div>
          <p className="tiny">Do not photograph students. A photo of a person is refused and not stored.</p>
        </section>
      ) : null}

      {!sent && step === 1 ? (
        <section className="card" data-hold>
          <p className="tiny">{classifier === "grok" ? "Grok" : "Sample classifier"} · confirm or remove</p>
          {issueId ? (
            <p className="chips-row">
              <span className={`chip ${tier}`}>{label || "Issue"}</span>
              <span className="chip">{trade}</span>
              <span className={`chip ${tier}`}>{tierLabel || "Priority"}</span>
              <button type="button" className="tiny" onClick={() => setIssueId("")} aria-label="Remove the detected issue">
                Remove
              </button>
            </p>
          ) : (
            <label className="field">
              Issue
              <select
                value={issueId}
                onChange={(event) => {
                  const next = issues.find((issue) => issue.id === event.target.value);
                  setIssueId(event.target.value);
                  if (next) {
                    setTrade(next.trade);
                    setLabel(next.label);
                    setTier(next.tier);
                    setTierLabel(next.tier);
                    if (!description) setDescription(next.label);
                  }
                }}
              >
                <option value="">Choose</option>
                {issues.map((issue) => (
                  <option key={issue.id} value={issue.id}>
                    {issue.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="tiny" onClick={() => setExtra(true)}>
            {extra ? "Extra photo noted" : "Add another photo"}
          </button>
          <div className="actions">
            <button type="button" className="pill ghost" onClick={() => setStep(0)}>
              Back
            </button>
            <button type="button" className="pill" disabled={!issueId} onClick={() => setStep(2)}>
              Next
            </button>
          </div>
        </section>
      ) : null}

      {!sent && step === 2 ? (
        <section className="card" data-hold>
          <label className="field">
            What should facilities do?
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <label className="field">
            Room
            <input value={room} inputMode="numeric" onChange={(event) => {
              const next = event.target.value.replace(/\D/g, "").slice(0, 3);
              setRoom(next);
              if (/^[1-4]/.test(next)) setFloor(next[0]);
            }} />
          </label>
          <label className="field">
            Floor
            <select value={floor} onChange={(event) => setFloor(event.target.value)}>
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3</option>
            </select>
          </label>
          <p className="tiny">Students affected</p>
          <div className="actions">
            {(
              [
                ["room", "One room"],
                ["floor", "A floor"],
                ["building", "The building"],
              ] as const
            ).map(([id, text]) => (
              <button key={id} type="button" className={students === id ? "pill" : "pill ghost"} onClick={() => setStudents(id)}>
                {text}
              </button>
            ))}
          </div>
          <div className="plan-card">
            <FloorPlan
              pins={[]}
              onPickZone={(zone) => {
                setZoneId(zone.id);
                const hinted = ZONE_ROOM[zone.id];
                if (hinted) {
                  setRoom(hinted);
                  setFloor(hinted[0]);
                } else if (zone.floor >= 1 && zone.floor <= 3) setFloor(String(zone.floor));
              }}
            />
          </div>
          <div className="actions">
            <button type="button" className="pill ghost" onClick={() => setStep(1)}>
              Back
            </button>
            <button type="button" className="pill" disabled={description.trim().length < 8} onClick={() => { setStep(3); locate(); }}>
              Next
            </button>
          </div>
        </section>
      ) : null}

      {!sent && step === 3 ? (
        <section className="card" data-hold>
          <p className="tiny">{gpsNote} Coordinates are not saved.</p>
          <svg className="minimap" viewBox="0 0 280 180" role="img" aria-label="School pin">
            <rect width="280" height="180" fill="#f3f3f3" rx="12" />
            {buildings.slice(0, 40).map((item) => {
              const point = project(item.lat, item.lon);
              if (point.x < 0 || point.x > 280 || point.y < 0 || point.y > 180) return null;
              return <circle key={item.id} cx={point.x} cy={point.y} r="2" fill="#d0d0d0" />;
            })}
            {userPin ? <circle cx={userPin.x} cy={userPin.y} r="4" fill="#5b4dff" /> : null}
            <circle cx={school.x} cy={school.y} r="6" fill="#111" />
          </svg>
          <p>
            <strong>{building?.name ?? "School"}</strong>
            <br />
            <span className="tiny">
              {building?.address} · room {room || "—"} · floor {floor}
            </span>
          </p>
          {error ? <p className="err">{error}</p> : null}
          <div className="actions">
            <button type="button" className="pill ghost" onClick={() => setStep(2)}>
              Back
            </button>
            <button type="button" className="pill" disabled={busy || !issueId} onClick={() => void submit()}>
              {busy ? "Sending" : "Submit"}
            </button>
          </div>
        </section>
      ) : null}
      {busy && !sent ? <p className="tiny">Working…</p> : null}
    </main>
  );
}

function project(lat: number, lon: number) {
  const x = ((lon - -71.19) / (-70.98 - -71.19)) * 280;
  const y = ((42.41 - lat) / (42.41 - 42.22)) * 180;
  return { x, y };
}
