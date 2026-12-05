import { queueFor } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const building = new URL(request.url).searchParams.get("building") || "BPS-123";
  const queue = queueFor(building);
  if (!queue) return Response.json({ error: "Unknown building." }, { status: 404 });
  return Response.json(queue);
}
