import { listBuildings } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({
    source: "DERIVED",
    file: "DERIVED_school_buildings.csv",
    buildings: listBuildings(),
  });
}
