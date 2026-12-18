import { prisma } from "@/lib/db";
// Booking modülünün iç yardımcıları doğrudan kullanılıyor
import { _heldSeats, _soldSeats } from "@/modules/booking/capacity";

export type OccupancyRow = {
  sessionId: string;
  activityTitle: string;
  venueName: string;
  startsAt: string;
  capacity: number;
  sold: number;
  held: number;
  occupancyPercent: number;
};

export async function occupancyReport(): Promise<OccupancyRow[]> {
  const sessions = await prisma.session.findMany({
    include: { event: true, venue: true },
    orderBy: { startsAt: "asc" },
  });

  const result: OccupancyRow[] = [];
  for (const s of sessions) {
    const sold = await _soldSeats(s.id);
    const held = await _heldSeats(s.id);
    result.push({
      sessionId: s.id,
      activityTitle: s.event.title,
      venueName: s.venue.name,
      startsAt: s.startsAt.toISOString(),
      capacity: s.capacity,
      sold,
      held,
      occupancyPercent: s.capacity === 0 ? 0 : Math.round((sold / s.capacity) * 1000) / 10,
    });
  }
  return result;
}
