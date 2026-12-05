import { textSuggestsFace } from "@/lib/mockClassify";
import { TIER_LABEL } from "@/lib/taxonomy";
import { classifyPhoto } from "@/lib/vision";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const form = await request.formData();
  const note = String(form.get("note") ?? "");
  const sampleId = String(form.get("sampleId") ?? "");
  const file = form.get("file");
  let bytes: Buffer | undefined;
  let mime: string | undefined;
  let filename = "";
  if (file instanceof File && file.size > 0) {
    if (file.size > 4_000_000) return Response.json({ error: "Photo is over 4 MB." }, { status: 413 });
    filename = file.name;
    mime = file.type || "image/jpeg";
    bytes = Buffer.from(await file.arrayBuffer());
  }
  if (textSuggestsFace(filename, note)) {
    return Response.json(
      {
        error: "This photo or note looks like it includes a person. Do not photograph students or staff. Take the picture of the broken thing only.",
        facesDetected: true,
      },
      { status: 422 },
    );
  }
  const result = await classifyPhoto({
    filename,
    note,
    sampleId: sampleId || undefined,
    bytes: sampleId ? undefined : bytes,
    mime,
  });
  if (result.facesDetected) {
    return Response.json(
      {
        error: "A person is in the frame. The photo was not stored. Retake it so only the fixture or the damage shows.",
        facesDetected: true,
      },
      { status: 422 },
    );
  }
  return Response.json({
    classifier: result.classifier,
    model: result.model,
    source: result.source,
    summary: result.summary,
    facesDetected: false,
    issueId: result.issue?.id ?? null,
    label: result.issue?.label ?? null,
    trade: result.issue?.trade ?? null,
    tier: result.issue?.tier ?? null,
    tierLabel: result.issue ? TIER_LABEL[result.issue.tier] : null,
    suggestedDescription: note.trim().length >= 8 ? note.trim() : result.description || result.issue?.label || "",
  });
}
