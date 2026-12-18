import { prisma } from "@/lib/db";
import { remainingSeats } from "./capacity";

export class HoldError extends Error {
  constructor(
    public readonly reason: "SESSION_NOT_FOUND" | "NOT_ENOUGH_SEATS",
    message: string,
  ) {
    super(message);
  }
}

export async function createHold(sessionId: string, quantity: number) {
  const seats = await remainingSeats(sessionId);
  if (!seats) throw new HoldError("SESSION_NOT_FOUND", "Seans bulunamadı");
  if (seats.remaining < quantity) {
    throw new HoldError("NOT_ENOUGH_SEATS", `Yalnızca ${seats.remaining} koltuk kaldı`);
  }
  return prisma.seatHold.create({
    data: { sessionId, quantity, expiresAt: new Date(Date.now() + 10 * 60 * 1000) },
  });
}

export async function releaseHold(holdId: string) {
  await prisma.seatHold.deleteMany({ where: { id: holdId } });
}

export async function purgeExpiredHolds(now: Date = new Date()) {
  const res = await prisma.seatHold.deleteMany({ where: { expiresAt: { lte: now } } });
  return res.count;
}
