import { NextResponse } from "next/server";
import { occupancyReport } from "@/modules/reporting/occupancy";

export async function GET() {
  return NextResponse.json(await occupancyReport());
}
