import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { refundableAmount, refundPayment } from "@/modules/payment/refunds";
import { sendMail } from "@/modules/notification/fakeMailer";
import { refundEmail } from "@/modules/notification/templates";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { email?: string };
  if (!body.email || typeof body.email !== "string") {
    return NextResponse.json({ error: "E-posta zorunlu" }, { status: 400 });
  }

  const r = await prisma.reservation.findUnique({
    where: { code: code.toUpperCase() },
    include: { session: { include: { event: true, venue: true } } },
  });
  if (!r || r.customerEmail !== body.email.trim().toLowerCase()) {
    return NextResponse.json({ error: "Rezervasyon bulunamadı" }, { status: 404 });
  }
  if (r.status !== "CONFIRMED") {
    return NextResponse.json({ error: "Yalnızca onaylı rezervasyonlar iptal edilebilir" }, { status: 409 });
  }
  const hoursLeft = (r.session.startsAt.getTime() - Date.now()) / (60 * 60 * 1000);
  if (hoursLeft < 48) {
    return NextResponse.json(
      { error: "Etkinliğe 48 saatten az kaldığı için iptal edilemez" },
      { status: 409 },
    );
  }

  const amount = refundableAmount(r.totalKurus, r.serviceFeeKurus);
  const payment = await refundPayment(r.id, amount);
  await prisma.reservation.update({ where: { id: r.id }, data: { status: "CANCELLED" } });

  const mail = refundEmail(
    {
      code: r.code,
      customerName: r.customerName,
      eventTitle: r.session.event.title,
      startsAt: r.session.startsAt,
      venueName: r.session.venue.name,
      quantity: r.quantity,
      totalKurus: r.totalKurus,
    },
    payment.refundedKurus,
  );
  await sendMail({ to: r.customerEmail, kind: "REFUND", ...mail });

  return NextResponse.json({ code: r.code, status: "CANCELLED", refundedKurus: payment.refundedKurus });
}
