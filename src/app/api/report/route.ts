import { createReport } from "@/lib/db";
import { textSuggestsFace } from "@/lib/mockClassify";
import { classifyPhoto } from "@/lib/vision";
import { SAMPLE_PHOTOS } from "@/lib/mockClassify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export async function POST(request: Request) {
  const form = await request.formData();
  const buildingId = String(form.get("buildingId") ?? "");
  const issueId = String(form.get("issueId") ?? "");
  const trade = String(form.get("trade") ?? "");
  const description = String(form.get("description") ?? "").trim();
  const roomRaw = String(form.get("room") ?? "").trim();
  const zoneId = String(form.get("zoneId") ?? "").trim().slice(0, 40);
  const classifier = String(form.get("classifier") ?? "staff");
  const sampleId = String(form.get("sampleId") ?? "");
  const file = form.get("file");

  if (description.length < 8) {
    return Response.json({ error: "Add a short description (at least a few words)." }, { status: 400 });
  }
  if (description.length > 500) return Response.json({ error: "Description is too long." }, { status: 400 });
  const room = roomRaw ? roomRaw : null;
  if (room && !/^[1-4]\d{2}$/.test(room)) {
    return Response.json({ error: "Room numbers in this schematic run from 100 to 417." }, { status: 400 });
  }

  let photo: { bytes: Buffer; ext: string } | null = null;
  let filename = "";
  if (file instanceof File && file.size > 0 && !sampleId) {
    if (file.size > 4_000_000) return Response.json({ error: "Photo is over 4 MB." }, { status: 413 });
    filename = file.name;
    const mime = file.type || "image/jpeg";
    const ext = EXT[mime];
    if (!ext) return Response.json({ error: "Use a JPEG, PNG, or WebP photo." }, { status: 400 });
    const bytes = Buffer.from(await file.arrayBuffer());
    if (textSuggestsFace(filename, description)) {
      return Response.json(
        { error: "Do not submit a photo of a student or staff member. Photograph the problem only." },
        { status: 422 },
      );
    }
    const check = await classifyPhoto({ filename, note: description, bytes, mime });
    if (check.facesDetected) {
      return Response.json(
        { error: "A person is in the frame. The photo was not stored." },
        { status: 422 },
      );
    }
    photo = { bytes, ext };
  }

  const sample = SAMPLE_PHOTOS.find((item) => item.id === sampleId);
  try {
    const ticket = createReport({
      buildingId,
      issueId,
      trade,
      description,
      room,
      zoneId: zoneId || null,
      classifier: ["mock", "grok", "mock-fallback", "staff"].includes(classifier) ? classifier : "staff",
      photo,
      samplePhoto: sample ? sample.file : null,
    });
    return Response.json({ ticket });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not file the work order.";
    return Response.json({ error: message }, { status: 400 });
  }
}
