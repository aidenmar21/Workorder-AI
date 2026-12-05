import { ticketDetail } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const detail = ticketDetail(id);
  if (!detail) return Response.json({ error: "Work order not found." }, { status: 404 });
  return Response.json(detail);
}
