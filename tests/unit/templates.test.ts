import { describe, expect, it } from "vitest";
import { confirmationEmail, refundEmail, reminderEmail } from "@/modules/notification/templates";
import type { FakeProviderCharge } from "@/modules/payment/fakeProvider";

const ticket = {
  code: "ABCD2345",
  customerName: "Ayşe Yılmaz",
  eventTitle: "Gece Yarısı Caz",
  startsAt: new Date("2026-07-01T17:00:00Z"),
  venueName: "Kuzey Salon",
  quantity: 2,
  totalKurus: 159120,
};

const charge: FakeProviderCharge = {
  ref: "ch_test",
  status: "captured",
  amountKurus: 159120,
  last4: "4242",
  raw: { provider: "fakepay", createdAt: "2026-06-01T00:00:00Z" },
};

describe("templates", () => {
  it("onay e-postası kod, tutar ve kart son 4 haneyi içerir", () => {
    const m = confirmationEmail(ticket, charge);
    expect(m.subject).toBe("Bilet onayı: Gece Yarısı Caz (ABCD2345)");
    expect(m.body).toContain("Merhaba Ayşe Yılmaz");
    expect(m.body).toContain("2 biletiniz onaylandı");
    expect(m.body).toContain("1.591,20 ₺");
    expect(m.body).toContain("**** 4242");
  });

  it("hatırlatma e-postası", () => {
    const m = reminderEmail(ticket);
    expect(m.subject).toBe("Hatırlatma: Gece Yarısı Caz yarın");
    expect(m.body).toContain("ABCD2345");
  });

  it("iade e-postası", () => {
    const m = refundEmail(ticket, 100000);
    expect(m.body).toContain("1.000,00 ₺");
  });
});
