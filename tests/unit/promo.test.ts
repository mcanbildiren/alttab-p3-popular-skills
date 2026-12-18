import { describe, expect, it } from "vitest";
import { assertPromoUsable, promoDiscount, PromoError } from "@/modules/pricing/promo";
import type { PromoInput } from "@/modules/pricing/types";

const base: PromoInput = {
  code: "X",
  kind: "PERCENT",
  value: 20,
  minQuantity: 1,
  maxUses: null,
  usedCount: 0,
  expiresAt: null,
};

describe("assertPromoUsable", () => {
  it("geçerli kodu kabul eder", () => {
    expect(() => assertPromoUsable(base, 1)).not.toThrow();
  });

  it("süresi dolmuş kodu reddeder", () => {
    const p = { ...base, expiresAt: new Date("2020-01-01") };
    expect(() => assertPromoUsable(p, 1)).toThrowError(PromoError);
    try {
      assertPromoUsable(p, 1);
    } catch (e) {
      expect((e as PromoError).reason).toBe("EXPIRED");
    }
  });

  it("kullanım limiti dolmuş kodu reddeder", () => {
    const p = { ...base, maxUses: 3, usedCount: 3 };
    expect(() => assertPromoUsable(p, 1)).toThrow("kullanım limitine");
  });

  it("minimum adet şartını uygular", () => {
    const p = { ...base, minQuantity: 2 };
    expect(() => assertPromoUsable(p, 1)).toThrow("en az 2 bilet");
    expect(() => assertPromoUsable(p, 2)).not.toThrow();
  });
});

describe("promoDiscount", () => {
  it("yüzde", () => {
    expect(promoDiscount(base, 12345)).toBe(2469);
  });
  it("sabit", () => {
    expect(promoDiscount({ ...base, kind: "FIXED", value: 5000 }, 12000)).toBe(5000);
    expect(promoDiscount({ ...base, kind: "FIXED", value: 5000 }, 4000)).toBe(4000);
  });
});
