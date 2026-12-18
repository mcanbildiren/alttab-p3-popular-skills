import { describe, expect, it } from "vitest";
import { calculatePrice } from "@/modules/pricing/calculator";
import { earlyBirdRate, groupRate, pickAutomaticDiscount, serviceFee, vat } from "@/modules/pricing/rules";
import type { PromoInput } from "@/modules/pricing/types";

const NOW = new Date("2026-06-01T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const inDays = (d: number) => new Date(NOW.getTime() + d * DAY);

const promo = (overrides: Partial<PromoInput> = {}): PromoInput => ({
  code: "TEST",
  kind: "PERCENT",
  value: 10,
  minQuantity: 1,
  maxUses: null,
  usedCount: 0,
  expiresAt: null,
  ...overrides,
});

describe("pricing rules", () => {
  it("erken kayıt: 30 gün ve üzeri %15", () => {
    expect(earlyBirdRate(inDays(30), NOW)).toBe(0.15);
    expect(earlyBirdRate(inDays(60), NOW)).toBe(0.15);
    expect(earlyBirdRate(new Date(inDays(30).getTime() - 1), NOW)).toBe(0);
    expect(earlyBirdRate(inDays(5), NOW)).toBe(0);
  });

  it("grup indirimi eşikleri", () => {
    expect(groupRate(1)).toBe(0);
    expect(groupRate(4)).toBe(0);
    expect(groupRate(5)).toBe(0.05);
    expect(groupRate(9)).toBe(0.05);
    expect(groupRate(10)).toBe(0.1);
    expect(groupRate(20)).toBe(0.1);
  });

  it("otomatik indirimler birleşmez, büyük olan seçilir", () => {
    expect(pickAutomaticDiscount(inDays(40), NOW, 12)).toEqual({ kind: "EARLY_BIRD", rate: 0.15 });
    expect(pickAutomaticDiscount(inDays(5), NOW, 12)).toEqual({ kind: "GROUP", rate: 0.1 });
    expect(pickAutomaticDiscount(inDays(5), NOW, 2)).toEqual({ kind: "NONE", rate: 0 });
  });

  it("hizmet bedeli %4, en az 10 TL; sıfır tutarda yok", () => {
    expect(serviceFee(100000)).toBe(4000);
    expect(serviceFee(10000)).toBe(1000);
    expect(serviceFee(0)).toBe(0);
  });

  it("KDV %20", () => {
    expect(vat(10000)).toBe(2000);
    expect(vat(333)).toBe(67);
  });
});

describe("calculatePrice", () => {
  it("indirimsiz tek bilet", () => {
    const p = calculatePrice({ unitPriceKurus: 50000, quantity: 1, sessionStartsAt: inDays(3), now: NOW });
    expect(p).toEqual({
      subtotalKurus: 50000,
      automaticDiscount: "NONE",
      automaticDiscountKurus: 0,
      promoDiscountKurus: 0,
      discountKurus: 0,
      serviceFeeKurus: 2000,
      vatKurus: 10400,
      totalKurus: 62400,
    });
  });

  it("erken kayıt indirimi", () => {
    const p = calculatePrice({ unitPriceKurus: 75000, quantity: 2, sessionStartsAt: inDays(45), now: NOW });
    expect(p.automaticDiscount).toBe("EARLY_BIRD");
    expect(p.automaticDiscountKurus).toBe(22500);
    expect(p.serviceFeeKurus).toBe(5100);
    expect(p.vatKurus).toBe(26520);
    expect(p.totalKurus).toBe(159120);
  });

  it("grup indirimi (5 bilet)", () => {
    const p = calculatePrice({ unitPriceKurus: 40000, quantity: 5, sessionStartsAt: inDays(5), now: NOW });
    expect(p.automaticDiscount).toBe("GROUP");
    expect(p.automaticDiscountKurus).toBe(10000);
    expect(p.totalKurus).toBe(190000 + 7600 + Math.round((190000 + 7600) * 0.2));
  });

  it("yüzde promosyon otomatik indirimden sonra uygulanır", () => {
    const p = calculatePrice({
      unitPriceKurus: 75000,
      quantity: 2,
      sessionStartsAt: inDays(45),
      now: NOW,
      promo: promo({ value: 10 }),
    });
    expect(p.promoDiscountKurus).toBe(12750);
    expect(p.discountKurus).toBe(22500 + 12750);
    expect(p.serviceFeeKurus).toBe(4590);
    expect(p.vatKurus).toBe(23868);
    expect(p.totalKurus).toBe(143208);
  });

  it("sabit tutarlı promosyon tutarı aşamaz", () => {
    const p = calculatePrice({
      unitPriceKurus: 3000,
      quantity: 1,
      sessionStartsAt: inDays(3),
      now: NOW,
      promo: promo({ kind: "FIXED", value: 5000 }),
    });
    expect(p.promoDiscountKurus).toBe(3000);
    expect(p.serviceFeeKurus).toBe(0);
    expect(p.vatKurus).toBe(0);
    expect(p.totalKurus).toBe(0);
  });

  it("ücretsiz etkinlikte hizmet bedeli ve KDV yok", () => {
    const p = calculatePrice({ unitPriceKurus: 0, quantity: 3, sessionStartsAt: inDays(3), now: NOW });
    expect(p.totalKurus).toBe(0);
  });

  it("minimum hizmet bedeli düşük tutarlarda devreye girer", () => {
    const p = calculatePrice({ unitPriceKurus: 10000, quantity: 1, sessionStartsAt: inDays(3), now: NOW });
    expect(p.serviceFeeKurus).toBe(1000);
    expect(p.totalKurus).toBe(13200);
  });
});
