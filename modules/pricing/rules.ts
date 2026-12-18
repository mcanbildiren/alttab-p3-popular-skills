import type { AutomaticDiscount } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysUntil(startsAt: Date, now: Date): number {
  return Math.floor((startsAt.getTime() - now.getTime()) / DAY_MS);
}

/** Etkinliğe 30 gün ya da daha fazla varsa %15 erken kayıt indirimi. */
export function earlyBirdRate(startsAt: Date, now: Date): number {
  return daysUntil(startsAt, now) >= 30 ? 0.15 : 0;
}

/** 10+ bilette %10, 5+ bilette %5 grup indirimi. */
export function groupRate(quantity: number): number {
  if (quantity >= 10) return 0.1;
  if (quantity >= 5) return 0.05;
  return 0;
}

/** Otomatik indirimler birleşmez: büyük olan uygulanır (eşitlikte erken kayıt). */
export function pickAutomaticDiscount(
  startsAt: Date,
  now: Date,
  quantity: number,
): { kind: AutomaticDiscount; rate: number } {
  const early = earlyBirdRate(startsAt, now);
  const group = groupRate(quantity);
  if (early === 0 && group === 0) return { kind: "NONE", rate: 0 };
  if (early >= group) return { kind: "EARLY_BIRD", rate: early };
  return { kind: "GROUP", rate: group };
}

export function serviceFee(netKurus: number): number {
  if (netKurus <= 0) return 0;
  return Math.max(1000, Math.round(netKurus * 0.04));
}

export function vat(amountKurus: number): number {
  return Math.round(amountKurus * 0.2);
}
