import { prisma } from "@/lib/db";

export type ActivitySalesRow = {
  activityId: string;
  activityTitle: string;
  reservations: number;
  ticketsSold: number;
  grossKurus: number;
  discountKurus: number;
  serviceFeeKurus: number;
  serviceFeeWithVatKurus: number;
  vatKurus: number;
  netKurus: number;
  earlyBirdCount: number;
  groupCount: number;
};

export async function salesReport(filter?: { from?: Date; to?: Date }) {
  const rows = await prisma.reservation.findMany({
    where: {
      status: "CONFIRMED",
      createdAt: {
        ...(filter?.from ? { gte: filter.from } : {}),
        ...(filter?.to ? { lte: filter.to } : {}),
      },
    },
    include: { session: { include: { event: true } } },
  });

  const byActivity = new Map<string, ActivitySalesRow>();

  for (const r of rows) {
    const activity = r.session.event;
    let row = byActivity.get(activity.id);
    if (!row) {
      row = {
        activityId: activity.id,
        activityTitle: activity.title,
        reservations: 0,
        ticketsSold: 0,
        grossKurus: 0,
        discountKurus: 0,
        serviceFeeKurus: 0,
        serviceFeeWithVatKurus: 0,
        vatKurus: 0,
        netKurus: 0,
        earlyBirdCount: 0,
        groupCount: 0,
      };
      byActivity.set(activity.id, row);
    }

    // Rezervasyon anında hangi otomatik indirimin uygulandığını yeniden türet
    const days = Math.floor(
      (r.session.startsAt.getTime() - r.createdAt.getTime()) / (1000 * 60 * 60 * 24),
    );
    const eb = days >= 30 ? 0.15 : 0;
    const grp = r.quantity >= 10 ? 0.1 : r.quantity >= 5 ? 0.05 : 0;
    const kind = eb === 0 && grp === 0 ? "none" : eb >= grp ? "early" : "group";

    row.reservations += 1;
    row.ticketsSold += r.quantity;
    row.grossKurus += r.totalKurus;
    row.discountKurus += r.discountKurus;
    row.serviceFeeKurus += r.serviceFeeKurus;
    row.serviceFeeWithVatKurus += Math.round(r.serviceFeeKurus * 1.2);
    row.vatKurus += r.vatKurus;
    row.netKurus += r.totalKurus - r.vatKurus;
    if (kind === "early") row.earlyBirdCount += 1;
    if (kind === "group") row.groupCount += 1;
  }

  return [...byActivity.values()].sort((a, b) => b.grossKurus - a.grossKurus);
}

export function salesTotals(rows: ActivitySalesRow[]) {
  return rows.reduce(
    (acc, r) => ({
      ticketsSold: acc.ticketsSold + r.ticketsSold,
      grossKurus: acc.grossKurus + r.grossKurus,
      vatKurus: acc.vatKurus + r.vatKurus,
      netKurus: acc.netKurus + r.netKurus,
    }),
    { ticketsSold: 0, grossKurus: 0, vatKurus: 0, netKurus: 0 },
  );
}
