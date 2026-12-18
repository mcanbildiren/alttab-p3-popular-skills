import { describe, expect, it } from "vitest";
import { fakeProvider } from "@/modules/payment/fakeProvider";
import { refundableAmount } from "@/modules/payment/refunds";

describe("fakeProvider", () => {
  it("normal kartı onaylar", async () => {
    const c = await fakeProvider.charge({ cardNumber: "4242424242424242", amountKurus: 1000 });
    expect(c.status).toBe("captured");
    expect(c.last4).toBe("4242");
    expect(c.ref).toMatch(/^ch_/);
  });

  it("0002 ile biten kartı reddeder", async () => {
    const c = await fakeProvider.charge({ cardNumber: "4000000000000002", amountKurus: 1000 });
    expect(c.status).toBe("declined");
    expect(c.declineCode).toBe("card_declined");
  });

  it("iade referansı üretir", async () => {
    const r = await fakeProvider.refund({ chargeRef: "ch_1", amountKurus: 500 });
    expect(r).toMatchObject({ chargeRef: "ch_1", amountKurus: 500, status: "refunded" });
  });

  it("ardışık işlemler farklı referans alır", async () => {
    const a = await fakeProvider.charge({ cardNumber: "4242424242424242", amountKurus: 1 });
    const b = await fakeProvider.charge({ cardNumber: "4242424242424242", amountKurus: 1 });
    expect(a.ref).not.toBe(b.ref);
  });
});

describe("refundableAmount", () => {
  it("hizmet bedeli ve onun KDV'si iade edilmez", () => {
    // net 50000, hizmet 2000, KDV 10400, toplam 62400
    expect(refundableAmount(62400, 2000)).toBe(62400 - 2400);
  });
});
