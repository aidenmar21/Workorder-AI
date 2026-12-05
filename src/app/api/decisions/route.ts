import { recordDecision } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    workOrderId?: string;
    actor?: string;
    action?: "approve" | "deny" | "assign-in-house";
    reason?: string;
    quoteId?: string;
    acknowledgeNonResponsible?: boolean;
  };
  const actor = (body.actor ?? "").trim();
  const reason = (body.reason ?? "").trim();
  const workOrderId = (body.workOrderId ?? "").trim();
  if (actor.length < 2) return Response.json({ error: "Enter your name. A person has to sign this." }, { status: 400 });
  if (reason.length < 8) return Response.json({ error: "Add a short reason (at least a sentence)." }, { status: 400 });
  if (!workOrderId) return Response.json({ error: "Missing work order." }, { status: 400 });
  if (body.action !== "approve" && body.action !== "deny" && body.action !== "assign-in-house") {
    return Response.json({ error: "Decision must be approve, deny, or assign in-house." }, { status: 400 });
  }
  try {
    const detail = recordDecision({
      workOrderId,
      actor: actor.slice(0, 80),
      action: body.action,
      reason: reason.slice(0, 500),
      quoteId: body.quoteId,
      acknowledgeNonResponsible: Boolean(body.acknowledgeNonResponsible),
    });
    return Response.json(detail);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not record the decision.";
    return Response.json({ error: message }, { status: 400 });
  }
}
