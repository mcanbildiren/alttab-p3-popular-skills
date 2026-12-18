import { prisma } from "@/lib/db";
import type { PromoInput, PromoKind } from "./types";

export class PromoError extends Error {
  constructor(
    public readonly reason: "NOT_FOUND" | "EXPIRED" | "EXHAUSTED" | "MIN_QUANTITY",
    message: string,
  ) {
    super(message);
  }
}

export async function findPromo(code: string): Promise<PromoInput | null> {
  const row = await prisma.promoCode.findUnique({ where: { code: code.trim().toUpperCase() } });
  if (!row) return null;
  return { ...row, kind: row.kind as PromoKind };
}

export function assertPromoUsable(promo: PromoInput, quantity: number, now: Date = new Date()) {
  if (promo.expiresAt && promo.expiresAt.getTime() < now.getTime()) {
    throw new PromoError("EXPIRED", "Promosyon kodunun süresi dolmuş");
  }
  if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
    throw new PromoError("EXHAUSTED", "Promosyon kodu kullanım limitine ulaştı");
  }
  if (quantity < promo.minQuantity) {
    throw new PromoError(
      "MIN_QUANTITY",
      `Bu kod en az ${promo.minQuantity} bilet için geçerli`,
    );
  }
}

export async function resolvePromo(code: string, quantity: number, now: Date = new Date()) {
  const promo = await findPromo(code);
  if (!promo) throw new PromoError("NOT_FOUND", "Promosyon kodu bulunamadı");
  assertPromoUsable(promo, quantity, now);
  return promo;
}

export function promoDiscount(promo: PromoInput, amountKurus: number): number {
  if (promo.kind === "PERCENT") return Math.round((amountKurus * promo.value) / 100);
  return Math.min(promo.value, amountKurus);
}
