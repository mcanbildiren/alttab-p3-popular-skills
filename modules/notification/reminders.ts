import { prisma } from "@/lib/db";
import { sendMail } from "./fakeMailer";
import { reminderEmail } from "./templates";

/** Önümüzdeki 24 saat içinde başlayan seanslar için hatırlatma gönderir. */
export async function sendDueReminders(now: Date = new Date()) {
  const until = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const due = await prisma.reservation.findMany({
    where: {
      status: "CONFIRMED",
      reminderSentAt: null,
      session: { startsAt: { gt: now, lte: until } },
    },
    include: { session: { include: { event: true, venue: true } } },
  });

  for (const r of due) {
    const mail = reminderEmail({
      code: r.code,
      customerName: r.customerName,
      eventTitle: r.session.event.title,
      startsAt: r.session.startsAt,
      venueName: r.session.venue.name,
      quantity: r.quantity,
      totalKurus: r.totalKurus,
    });
    await sendMail({ to: r.customerEmail, kind: "REMINDER", ...mail });
    await prisma.reservation.update({ where: { id: r.id }, data: { reminderSentAt: now } });
  }
  return due.length;
}
