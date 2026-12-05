"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Lock, MapPin, Shield, Users, X } from "lucide-react";
import { nearestBuilding } from "@/lib/geo";
import { publishLive } from "@/lib/liveSync";
import { SAMPLE_PHOTOS } from "@/lib/mockClassify";
import { TIER_LABEL, TRADES, type Tier, type Trade } from "@/lib/taxonomy";

type Building = { id: string; name: string; address: string; lat: number; lon: number };
type Similar = { id: string; description: string; dateOpened: string; trade: string };

const STUDENTS = [
  ["room", "One room"],
  ["floor", "A floor"],
  ["building", "The building"],
] as const;

export function PhoneReport({
  embedded = false,
  onClose,
  onFiled,
}: {
  embedded?: boolean;
  onClose?: () => void;
  onFiled?: (ticket: { id: string }) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [buildingId, setBuildingId] = useState("BPS-123");
  const [preview, setPreview] = useState<string | null>(null);
  const [sampleId, setSampleId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [finePointer, setFinePointer] = useState(false);
  const [tab, setTab] = useState<"work" | "similar">("work");
  const [similar, setSimilar] = useState<Similar[]>([]);
  const [issueId, setIssueId] = useState("");
  const [label, setLabel] = useState("");
  const [trade, setTrade] = useState<Trade>("Carpentry");
  const [tier, setTier] = useState<Tier>("ops");
  const [description, setDescription] = useState("");
  const [classifier, setClassifier] = useState("staff");
  const [room, setRoom] = useState("");
  const [floor, setFloor] = useState("2");
  const [showMap, setShowMap] = useState(false);
  const [students, setStudents] = useState<(typeof STUDENTS)[number][0]>("room");
  const [safety, setSafety] = useState(false);
  const [gpsNote, setGpsNote] = useState("Using the school pin.");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ id: string; score: number; tier: string } | null>(null);

  useEffect(() => {
    setFinePointer(window.matchMedia("(pointer: fine)").matches);
    const params = new URLSearchParams(window.location.search);
    if (params.get("building")) setBuildingId(params.get("building")!);
    const qrRoom = params.get("room");
    if (qrRoom && /^[1-4]\d{2}$/.test(qrRoom)) {
      setRoom(qrRoom);
      setFloor(qrRoom[0]);
    }
    fetch("/api/buildings")
      .then((response) => response.json())
      .then((payload: { buildings: Building[] }) => setBuildings(payload.buildings))
      .catch(() => setError("Could not load schools."));
    return () => stopCamera();
  }, []);

  const building = buildings.find((item) => item.id === buildingId);

  useEffect(() => {
    if (!issueId || !buildingId) return;
    fetch(`/api/work-orders?building=${encodeURIComponent(buildingId)}`)
      .then((response) => response.json())
      .then((payload: { tickets?: { id: string; description: string; dateOpened: string; trade: string; score: { issueId: string } }[] }) => {
        const rows = (payload.tickets ?? []).filter((ticket) => ticket.score.issueId === issueId).slice(0, 6);
        setSimilar(rows);
      })
      .catch(() => setSimilar([]));
  }, [issueId, buildingId]);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOn(false);
  }

  async function useImage(blob: Blob, name: string) {
    const scaled = await downscale(blob);
    const url = URL.createObjectURL(scaled);
    setPreview(url);
    setSampleId("");
    setFile(new File([scaled], name, { type: "image/jpeg" }));
    await classify(new File([scaled], name, { type: "image/jpeg" }), "");
  }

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
    setDescription(payload.suggestedDescription || "");
    setSafety(payload.issueId === "exterior-lock" || payload.tier === "life" || payload.tier === "security");
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      fileRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setCameraOn(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      fileRef.current?.click();
    }
  }

  async function shutter() {
    const video = videoRef.current;
    if (!video) return;
    const blob = await frameBlob(video);
    stopCamera();
    await useImage(blob, "camera.jpg");
  }

  function locate() {
    if (!navigator.geolocation) {
      setGpsNote("Using the school pin.");
      setShowMap(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nearest = nearestBuilding(position.coords.latitude, position.coords.longitude, buildings);
        if (nearest && nearest.meters < 200) {
          setBuildingId(nearest.building.id);
          setGpsNote(`GPS pin: ${nearest.building.name}.`);
        } else {
          setGpsNote(nearest ? `Nearest is ${nearest.building.name}. Using ${building?.name ?? "the selected school"}.` : "Using the school pin.");
        }
        setShowMap(true);
      },
      () => {
        setGpsNote("Location was blocked. Using the school pin.");
        setShowMap(true);
      },
      { enableHighAccuracy: true, timeout: 4000 },
    );
  }

  async function submit() {
    setBusy(true);
    setError("");
    const who = STUDENTS.find((item) => item[0] === students)?.[1] ?? "One room";
    const text = `${description}${room && !description.includes(room) ? ` Room ${room}.` : ""} Floor ${floor}. Students affected: ${who}.${safety ? " Safety risk." : ""}`;
    const body = new FormData();
    body.set("buildingId", buildingId);
    body.set("issueId", issueId || "general");
    body.set("trade", trade);
    body.set("description", text.trim());
    if (room) body.set("room", room);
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
    publishLive(payload.ticket);
    onFiled?.(payload.ticket);
    setSent({ id: payload.ticket.id, score: payload.ticket.score.score, tier: payload.ticket.score.tier });
  }

  const school = building ? project(building.lat, building.lon) : { x: 140, y: 90 };

  return (
    <div className={embedded ? "sheet embedded" : "sheet"}>
      <div className="sheet-top">
        <button
          type="button"
          className="close-pill"
          aria-label="Close"
          onClick={() => (onClose ? onClose() : (window.location.href = "/"))}
        >
          <X size={18} />
        </button>
      </div>
      {sent ? (
        <section className="note-card" style={{ padding: 16 }}>
          <h1 style={{ fontSize: 22, margin: "8px 0" }}>Sent to facilities</h1>
          <p>
            {sent.id}
            <br />
            <span className={`score tier-${sent.tier}`}>Priority {sent.score}</span>
          </p>
          <div className="track">
            <span className="on">Sent</span>
            <span className="on">Queued</span>
            <span>Assigned</span>
          </div>
        </section>
      ) : (
        <div className="sheet-body">
          <div className="photo-card">
            {cameraOn ? (
              <video ref={videoRef} muted playsInline />
            ) : preview ? (
              <img src={preview} alt="Problem" />
            ) : (
              <button type="button" className="photo-empty" onClick={() => (finePointer ? void startCamera() : fileRef.current?.click())}>
                Add a photo
              </button>
            )}
            <div className="photo-actions">
              {finePointer ? (
                <button type="button" className="pill ghost" onClick={() => (cameraOn ? void shutter() : void startCamera())}>
                  {cameraOn ? "Shutter" : preview ? "Retake" : "Take photo"}
                </button>
              ) : null}
              <button type="button" className="pill ghost" onClick={() => fileRef.current?.click()}>
                <ImagePlus size={14} /> {preview ? "Replace" : "Upload"}
              </button>
              {preview && !cameraOn ? (
                <button
                  type="button"
                  className="pill ghost"
                  onClick={() => {
                    setPreview(null);
                    setSampleId("");
                    setFile(null);
                  }}
                >
                  Remove
                </button>
              ) : null}
            </div>
            {!preview && !cameraOn ? (
              <div className="samples" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <p className="tiny" style={{ width: "100%", margin: 0 }}>One photo per report. Or try a sample:</p>
                {SAMPLE_PHOTOS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    aria-label={sample.label}
                    style={{ width: 52, height: 52, padding: 0, borderRadius: 10, overflow: "hidden", flex: "0 0 auto" }}
                    onClick={() => {
                      stopCamera();
                      setSampleId(sample.id);
                      setFile(null);
                      setPreview(sample.file);
                      void classify(null, sample.id);
                    }}
                  >
                    <img src={sample.file} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  </button>
                ))}
              </div>
            ) : null}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(event) => {
                const next = event.target.files?.[0];
                if (next) void useImage(next, next.name || "upload.jpg");
              }}
            />
          </div>

          <div className="sheet-tabs">
            <button type="button" className={tab === "work" ? "on" : ""} onClick={() => setTab("work")}>
              Work order
            </button>
            <button type="button" className={tab === "similar" ? "on" : ""} onClick={() => setTab("similar")}>
              Similar
            </button>
          </div>

          {tab === "similar" ? (
            <div className="note-card" style={{ padding: 14 }}>
              {similar.length === 0 ? <p className="tiny">No similar open tickets at this building.</p> : null}
              {similar.map((item) => (
                <p key={item.id} className="tiny">
                  <strong>{item.id}</strong> · {item.trade} · {item.dateOpened}
                  <br />
                  {item.description}
                </p>
              ))}
            </div>
          ) : (
            <>
              <label className="note-card">
                <textarea value={description} placeholder="Add a note" aria-label="Add a note" onChange={(event) => setDescription(event.target.value)} />
              </label>
              <button type="button" className="loc-card" onClick={locate}>
                <MapPin size={16} />
                <span>
                  {building?.name ?? "School"} · room {room || "—"} · floor {floor}
                  <br />
                  <span className="tiny">{gpsNote} Tap to set the pin. Coordinates are not saved.</span>
                </span>
              </button>
              {showMap && building ? (
                <svg className="minimap" viewBox="0 0 280 160" role="img" aria-label="School pin">
                  <rect width="280" height="160" fill="#f7f7f7" rx="12" />
                  {buildings.slice(0, 50).map((item) => {
                    const point = project(item.lat, item.lon);
                    if (point.x < 0 || point.x > 280 || point.y < 0 || point.y > 160) return null;
                    return <circle key={item.id} cx={point.x} cy={point.y} r="2" fill="#ddd" />;
                  })}
                  <circle cx={project(building.lat, building.lon).x} cy={project(building.lat, building.lon).y} r="6" fill="#111" />
                </svg>
              ) : null}
              {showMap ? (
                <label className="note-card" style={{ padding: 10 }}>
                  Room
                  <input
                    value={room}
                    inputMode="numeric"
                    aria-label="Room"
                    onChange={(event) => {
                      const next = event.target.value.replace(/\D/g, "").slice(0, 3);
                      setRoom(next);
                      if (/^[1-4]/.test(next)) setFloor(next[0]);
                    }}
                  />
                </label>
              ) : null}
              <div className="fact-row">
                <button type="button" className="fact" onClick={() => setTrade(TRADES[(TRADES.indexOf(trade) + 1) % TRADES.length])}>
                  {trade}
                </button>
                <button
                  type="button"
                  className={`fact tier-${tier}`}
                  onClick={() => {
                    const order: Tier[] = ["life", "security", "health", "access", "ops", "cosmetic"];
                    const next = order[(order.indexOf(tier) + 1) % order.length];
                    setTier(next);
                  }}
                >
                  {TIER_LABEL[tier]}
                </button>
                <button
                  type="button"
                  className="fact"
                  onClick={() => setStudents(students === "room" ? "floor" : students === "floor" ? "building" : "room")}
                >
                  <Users size={14} /> {STUDENTS.find((item) => item[0] === students)?.[1]}
                </button>
                <button type="button" className={safety ? "fact on" : "fact"} onClick={() => setSafety((value) => !value)}>
                  {safety ? <Shield size={14} /> : <Lock size={14} />} {safety ? "Safety risk" : "No safety flag"}
                </button>
              </div>
              {label ? <p className="tiny">Detected: {label}. Sample photos are labeled. Tap a chip to change it.</p> : null}
              {error ? <p className="err">{error}</p> : null}
              <button className="submit-wide" type="button" disabled={busy || description.trim().length < 8 || !issueId} onClick={() => void submit()}>
                {busy ? "Sending" : "Submit work order"}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function project(lat: number, lon: number) {
  return {
    x: ((lon - -71.19) / (-70.98 - -71.19)) * 280,
    y: ((42.41 - lat) / (42.41 - 42.22)) * 160,
  };
}

function frameBlob(video: HTMLVideoElement): Promise<Blob> {
  const longest = Math.max(video.videoWidth, video.videoHeight) || 1;
  const scale = Math.min(1, 900 / longest);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? new Blob()), "image/jpeg", 0.82));
}

async function downscale(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  const longest = Math.max(bitmap.width, bitmap.height) || 1;
  const scale = Math.min(1, 900 / longest);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((next) => resolve(next ?? blob), "image/jpeg", 0.82));
}
