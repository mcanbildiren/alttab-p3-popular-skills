import { NextResponse } from "next/server";
import { remainingSeats } from "@/modules/booking/capacity";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const seats = await remainingSeats(id);
  if (!seats) return NextResponse.json({ error: "Seans bulunamadı" }, { status: 404 });
  return NextResponse.json(seats);
}
