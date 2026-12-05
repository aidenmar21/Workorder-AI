import { classifyText, issueById, type Issue } from "./taxonomy";

export const SAMPLE_PHOTOS: { id: string; file: string; label: string; issueId: string }[] = [
  { id: "broken-door-lock", file: "/samples/broken-door-lock.png", label: "Door lock", issueId: "exterior-lock" },
  { id: "leaking-sink", file: "/samples/leaking-sink.png", label: "Leaking sink", issueId: "sink" },
  { id: "cold-radiator", file: "/samples/cold-radiator.png", label: "Cold radiator", issueId: "steam" },
  { id: "ceiling-tile", file: "/samples/ceiling-tile.png", label: "Ceiling tile", issueId: "ceiling" },
  { id: "outlet", file: "/samples/outlet.png", label: "Outlet", issueId: "outlet" },
  { id: "window", file: "/samples/window.png", label: "Window", issueId: "window" },
];

const FACE_TEXT = /\b(face|faces|student|students|child|children|kid|kids|selfie|portrait|people|person)\b/i;

export function textSuggestsFace(filename: string, note: string): boolean {
  return FACE_TEXT.test(filename) || FACE_TEXT.test(note);
}

function fromFilename(filename: string): Issue | null {
  const name = filename.toLowerCase();
  if (name.includes("sink")) return issueById("sink");
  if (name.includes("radiator") || name.includes("steam")) return issueById("steam");
  if (name.includes("ceiling") || name.includes("tile")) return issueById("ceiling");
  if (name.includes("outlet")) return issueById("outlet");
  if (name.includes("window")) return issueById("window");
  if (name.includes("lock") || name.includes("exterior") || name.includes("front-door") || name.includes("front_door")) {
    return issueById("exterior-lock");
  }
  if (name.includes("door")) return issueById("door");
  return null;
}

export type MockClassification = {
  issue: Issue | null;
  source: "sample" | "filename" | "note" | "none";
  facesDetected: boolean;
  summary: string;
};

/** Deterministic prefill used whenever the vision key is missing or the call fails. */
export function mockClassify(input: { filename?: string; note?: string; sampleId?: string }): MockClassification {
  const filename = input.filename ?? "";
  const note = input.note ?? "";
  const facesDetected = textSuggestsFace(filename, note);
  if (input.sampleId) {
    const sample = SAMPLE_PHOTOS.find((item) => item.id === input.sampleId);
    const issue = sample ? issueById(sample.issueId) : null;
    if (issue) {
      return {
        issue,
        source: "sample",
        facesDetected,
        summary: `Sample photo “${sample?.label}”. No vision call.`,
      };
    }
  }
  const fromNote = note.trim() ? classifyText(note) : null;
  if (fromNote) {
    return { issue: fromNote, source: "note", facesDetected, summary: "Matched the note to the ticket taxonomy." };
  }
  const named = fromFilename(filename);
  if (named) {
    return { issue: named, source: "filename", facesDetected, summary: "Matched the file name. The photo itself was not read." };
  }
  return {
    issue: null,
    source: "none",
    facesDetected,
    summary: "The mock classifier could not tell. Pick a type or add a short description.",
  };
}
