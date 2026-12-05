import { listIssues, issueById, type Issue } from "./taxonomy";
import { mockClassify, type MockClassification } from "./mockClassify";

export type Classification = MockClassification & {
  classifier: "mock" | "grok" | "mock-fallback";
  model: string | null;
};

function fallback(input: { filename?: string; note?: string; sampleId?: string }, modelTried: string | null): Classification {
  return { ...mockClassify(input), classifier: modelTried ? "mock-fallback" : "mock", model: modelTried };
}

function extractJson(text: string): { issueId?: string; facesDetected?: boolean; summary?: string } {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no json");
  return JSON.parse(raw.slice(start, end + 1)) as { issueId?: string; facesDetected?: boolean; summary?: string };
}

export async function classifyPhoto(input: {
  filename?: string;
  note?: string;
  sampleId?: string;
  bytes?: Buffer;
  mime?: string;
}): Promise<Classification> {
  // Bundled samples are diagrams. Keep them deterministic and free.
  if (input.sampleId || !input.bytes) {
    return fallback(input, null);
  }

  const apiKey = process.env.XAI_API_KEY?.trim();
  const model = process.env.XAI_VISION_MODEL?.trim() || "grok-4.7";
  if (!apiKey) return fallback(input, null);

  const base = (process.env.XAI_BASE_URL?.trim() || "https://api.x.ai/v1").replace(/\/$/, "");
  const catalog = listIssues()
    .map((issue) => `${issue.id}: ${issue.label} (${issue.trade})`)
    .join("\n");
  const prompt = [
    "You classify a facilities photo for a school work order.",
    "Return JSON only: {\"issueId\":\"...\",\"facesDetected\":false,\"summary\":\"one short sentence\"}",
    "issueId must be one of:",
    catalog,
    "If any person, face, student, or child is visible, set facesDetected true and do not describe them.",
    "summary is about the broken thing only. No names.",
    input.note ? `Staff note: ${input.note}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              {
                type: "image_url",
                image_url: {
                  url: `data:${input.mime || "image/jpeg"};base64,${input.bytes.toString("base64")}`,
                  detail: "low",
                },
              },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) return fallback(input, model);
    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = payload.choices?.[0]?.message?.content ?? "";
    const parsed = extractJson(text);
    const issue: Issue | null = parsed.issueId ? issueById(parsed.issueId) : null;
    if (!issue) return fallback(input, model);
    return {
      issue,
      source: "note",
      facesDetected: Boolean(parsed.facesDetected) || mockClassify(input).facesDetected,
      summary: parsed.summary?.slice(0, 240) || `Grok classified this as ${issue.label}.`,
      classifier: "grok",
      model,
    };
  } catch {
    return fallback(input, model);
  }
}
