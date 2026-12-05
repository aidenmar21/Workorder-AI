import { classifyText, issueById, type Issue } from "./taxonomy";

export const SAMPLE_PHOTOS: {
  id: string;
  file: string;
  label: string;
  issueId: string;
  description: string;
}[] = [
  {
    id: "cold-radiator",
    file: "/samples/cold-radiator.jpg",
    label: "Cold radiator",
    issueId: "steam",
    description: "Radiator is cold and wet at the valve. This room is not getting heat.",
  },
  {
    id: "broken-exterior-door",
    file: "/samples/broken-exterior-door.jpg",
    label: "Exterior door",
    issueId: "exterior-lock",
    description: "Exterior door will not latch or lock.",
  },
  {
    id: "leaking-sink",
    file: "/samples/leaking-sink.jpg",
    label: "Leaking sink",
    issueId: "sink",
    description: "Sink trap is leaking. Water is on the floor.",
  },
  {
    id: "ceiling-leak",
    file: "/samples/ceiling-leak.jpg",
    label: "Ceiling leak",
    issueId: "roof-water",
    description: "Ceiling tile is stained and cracked, and a tile is missing. Water is coming from above.",
  },
];

const FACE_TEXT = /\b(face|faces|student|students|child|children|kid|kids|selfie|portrait|people|person)\b/i;

export function textSuggestsFace(filename: string, note: string): boolean {
  return FACE_TEXT.test(filename) || FACE_TEXT.test(note);
}

function fromFilename(filename: string): Issue | null {
  const name = filename.toLowerCase();
  if (name.includes("ceiling-leak") || name.includes("ceiling_leak")) return issueById("roof-water");
  if (name.includes("sink")) return issueById("sink");
  if (name.includes("radiator") || name.includes("steam")) return issueById("steam");
  if (name.includes("ceiling") || name.includes("tile")) return issueById("ceiling");
  if (name.includes("outlet")) return issueById("outlet");
  if (name.includes("window")) return issueById("window");
  if (name.includes("exterior") || name.includes("lock") || name.includes("front-door") || name.includes("front_door")) {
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
  description?: string;
};

/** Deterministic prefill used whenever the vision key is missing or the call fails. */
export function mockClassify(input: { filename?: string; note?: string; sampleId?: string }): MockClassification {
  const filename = input.filename ?? "";
  const note = input.note ?? "";
  const facesDetected = textSuggestsFace(filename, note);
  if (input.sampleId) {
    const sample = SAMPLE_PHOTOS.find((item) => item.id === input.sampleId);
    const issue = sample ? issueById(sample.issueId) : null;
    if (issue && sample) {
      return {
        issue,
        source: "sample",
        facesDetected,
        summary: "Sample photo. No vision call.",
        description: sample.description,
      };
    }
  }
  const fromNote = note.trim() ? classifyText(note) : null;
  if (fromNote) {
    return { issue: fromNote, source: "note", facesDetected, summary: "Matched the note to the ticket taxonomy.", description: note.trim() };
  }
  const named = fromFilename(filename);
  if (named) {
    return { issue: named, source: "filename", facesDetected, summary: "Matched the file name. The photo itself was not read.", description: named.label };
  }
  const general = issueById("general");
  return {
    issue: general,
    source: "none",
    facesDetected,
    summary: "General repair. Tap the trade if this is wrong.",
    description: "General repair. Add what is broken.",
  };
}
