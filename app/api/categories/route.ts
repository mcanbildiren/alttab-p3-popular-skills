import { NextResponse } from "next/server";
import { listCategories } from "@/modules/catalog/repository";

export async function GET() {
  return NextResponse.json(await listCategories());
}
