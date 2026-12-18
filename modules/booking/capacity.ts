import { prisma } from "@/lib/db";

// İç yardımcılar: Booking modülü dışından kullanılmamalı.

export async function _soldSeats(sessionId: string): Promise<number> {
  const agg = await prisma.reservation.aggregate({
    where: { sessionId, status: "CONFIRMED" },
    _sum: { quantity: true },
  });
  return agg._sum.quantity ?? 0;
}

export async function _heldSeats(sessionId: string, excludeHoldId?: string): Promise<number> {
  const agg = await prisma.seatHold.aggregate({
    where: {
      sessionId,
      expiresAt: { gt: new Date() },
      ...(excludeHoldId ? { id: { not: excludeHoldId } } : {}),
    },
    _sum: { quantity: true },
  });
  return agg._sum.quantity ?? 0;
}

export async function remainingSeats(sessionId: string, excludeHoldId?: string) {
  const session = await prisma.session.findUnique({ where: { id: sessionId } });
  if (!session) return null;
  const [sold, held] = await Promise.all([
    _soldSeats(sessionId),
    _heldSeats(sessionId, excludeHoldId),
  ]);
  return { capacity: session.capacity, sold, held, remaining: session.capacity - sold - held };
}
