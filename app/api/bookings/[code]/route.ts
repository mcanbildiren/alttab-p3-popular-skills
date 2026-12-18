import { NextResponse } from "next/server";
import { getReservationByCode } from "@/modules/booking/reservations";

export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const r = await getReservationByCode(code.toUpperCase());
  if (!r) return NextResponse.json({ error: "Rezervasyon bulunamadı" }, { status: 404 });
  return NextResponse.json({
    code: r.code,
    status: r.status,
    customerName: r.customerName,
    quantity: r.quantity,
    eventTitle: r.session.event.title,
    venueName: r.session.venue.name,
    startsAt: r.session.startsAt,
    totalKurus: r.totalKurus,
    payment: r.payment
      ? { status: r.payment.status, cardLast4: r.payment.cardLast4, refundedKurus: r.payment.refundedKurus }
      : null,
  });
}
