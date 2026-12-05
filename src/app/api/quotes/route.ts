import { solicitQuotes } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json()) as { workOrderId?: string; actor?: string };
  const actor = (body.actor ?? "").trim();
  const workOrderId = (body.workOrderId ?? "").trim();
  if (actor.length < 2) return Response.json({ error: "Enter your name before requesting quotes." }, { status: 400 });
  if (!workOrderId) return Response.json({ error: "Missing work order." }, { status: 400 });
  try {
    const detail = solicitQuotes(workOrderId, actor.slice(0, 80));
    return Response.json(detail);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not request quotes.";
    return Response.json({ error: message }, { status: 400 });
  }
}
