import { NextResponse } from "next/server";
import { listVenues } from "@/modules/catalog/repository";

export async function GET() {
  return NextResponse.json(await listVenues());
}
