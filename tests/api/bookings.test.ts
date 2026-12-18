import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { GET, POST } from "@/app/api/bookings/route";
import { calculatePrice } from "@/modules/pricing/calculator";

const prisma = new PrismaClient();
const DAY = 24 * 60 * 60 * 1000;

async function resetDb() {
  await prisma.emailLog.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.reservation.deleteMany();
  await prisma.seatHold.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.cart.deleteMany();
  await prisma.session.deleteMany();
  await prisma.event.deleteMany();
  await prisma.venue.deleteMany();
  await prisma.category.deleteMany();
  await prisma.promoCode.deleteMany();
}

async function seedBasics() {
  const category = await prisma.category.create({ data: { slug: "konser", name: "Konser" } });
  const venue = await prisma.venue.create({ data: { name: "Test Salon", city: "İstanbul", capacity: 500 } });
  const event = await prisma.event.create({
    data: { slug: "test-konser", title: "Test Konser", description: "Açıklama", categoryId: category.id },
  });
  const soonSession = await prisma.session.create({
    data: {
      eventId: event.id,
      venueId: venue.id,
      startsAt: new Date(Date.now() + 10 * DAY),
      capacity: 10,
      priceKurus: 50000,
    },
  });
  const laterSession = await prisma.session.create({
    data: {
      eventId: event.id,
      venueId: venue.id,
      startsAt: new Date(Date.now() + 60 * DAY),
      capacity: 100,
      priceKurus: 75000,
    },
  });
  return { category, venue, event, soonSession, laterSession };
}

function jsonRequest(url: string, method: string, body?: unknown) {
  return new Request(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const validBody = (sessionId: string, overrides: Record<string, unknown> = {}) => ({
  sessionId,
  quantity: 2,
  customerName: "Ayşe Yılmaz",
  customerEmail: "ayse@example.com",
  cardNumber: "4242 4242 4242 4242",
  ...overrides,
});

async function addConfirmed(sessionId: string, quantity: number) {
  return prisma.reservation.create({
    data: {
      code: `C${Math.random().toString(36).slice(2, 9).toUpperCase()}`,
      sessionId,
      customerName: "Mevcut Müşteri",
      customerEmail: "mevcut@example.com",
      quantity,
      status: "CONFIRMED",
      subtotalKurus: 0,
      discountKurus: 0,
      serviceFeeKurus: 0,
      vatKurus: 0,
      totalKurus: 0,
    },
  });
}

let ctx: Awaited<ReturnType<typeof seedBasics>>;

beforeEach(async () => {
  await resetDb();
  ctx = await seedBasics();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /api/bookings — başarılı akış", () => {
  it("rezervasyonu onaylar, ödemeyi alır ve e-posta gönderir", async () => {
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id)));
    expect(res.status).toBe(201);
    const data = await res.json();

    expect(data.code).toMatch(/^[A-Z2-9]{8}$/);
    expect(data.status).toBe("CONFIRMED");
    expect(data.showTitle).toBe("Test Konser");
    expect(data.price).toEqual({
      subtotalKurus: 100000,
      automaticDiscount: "NONE",
      automaticDiscountKurus: 0,
      promoDiscountKurus: 0,
      discountKurus: 0,
      serviceFeeKurus: 4000,
      vatKurus: 20800,
      totalKurus: 124800,
    });

    const r = await prisma.reservation.findUnique({ where: { code: data.code }, include: { payment: true } });
    expect(r?.status).toBe("CONFIRMED");
    expect(r?.customerEmail).toBe("ayse@example.com");
    expect(r?.totalKurus).toBe(124800);
    expect(r?.payment?.status).toBe("CAPTURED");
    expect(r?.payment?.amountKurus).toBe(124800);
    expect(r?.payment?.cardLast4).toBe("4242");

    const mails = await prisma.emailLog.findMany();
    expect(mails).toHaveLength(1);
    expect(mails[0].kind).toBe("CONFIRMATION");
    expect(mails[0].to).toBe("ayse@example.com");
    expect(mails[0].subject).toContain(data.code);
    expect(mails[0].body).toContain("**** 4242");
  });

  it("e-postayı küçük harfe çevirir, adı kırpar", async () => {
    const res = await POST(
      jsonRequest(
        "/api/bookings",
        "POST",
        validBody(ctx.soonSession.id, { customerEmail: "Ayse@Example.COM", customerName: "  Ayşe  " }),
      ),
    );
    const data = await res.json();
    const r = await prisma.reservation.findUnique({ where: { code: data.code } });
    expect(r?.customerEmail).toBe("ayse@example.com");
    expect(r?.customerName).toBe("Ayşe");
  });

  it("erken kayıt indirimini uygular ve fiyat modülüyle aynı sonucu verir", async () => {
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.laterSession.id)));
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.price.automaticDiscount).toBe("EARLY_BIRD");
    expect(data.price).toEqual(
      calculatePrice({ unitPriceKurus: 75000, quantity: 2, sessionStartsAt: ctx.laterSession.startsAt }),
    );
  });

  it("grup indirimini uygular", async () => {
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { quantity: 5 })));
    const data = await res.json();
    expect(data.price.automaticDiscount).toBe("GROUP");
    expect(data.price.automaticDiscountKurus).toBe(12500);
    expect(data.price.totalKurus).toBe(
      calculatePrice({ unitPriceKurus: 50000, quantity: 5, sessionStartsAt: ctx.soonSession.startsAt }).totalKurus,
    );
  });

  it("yüzde promosyon kodunu uygular ve kullanım sayısını artırır", async () => {
    await prisma.promoCode.create({ data: { code: "YUZDE10", kind: "PERCENT", value: 10 } });
    const res = await POST(
      jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { promoCode: "yuzde10" })),
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.price.promoDiscountKurus).toBe(10000);
    expect(data.price.totalKurus).toBe(90000 + 3600 + 18720);
    const promo = await prisma.promoCode.findUnique({ where: { code: "YUZDE10" } });
    expect(promo?.usedCount).toBe(1);
    const r = await prisma.reservation.findUnique({ where: { code: data.code } });
    expect(r?.promoCode).toBe("YUZDE10");
    expect(r?.discountKurus).toBe(10000);
  });

  it("sabit promosyon kodunu uygular", async () => {
    await prisma.promoCode.create({ data: { code: "SABIT", kind: "FIXED", value: 5000 } });
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { promoCode: "SABIT" })));
    const data = await res.json();
    expect(data.price.promoDiscountKurus).toBe(5000);
  });
});

describe("POST /api/bookings — doğrulama", () => {
  it("geçersiz JSON için 400", async () => {
    const req = new Request("http://localhost/api/bookings", { method: "POST", body: "{bozuk" });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("eksik alanları listeler", async () => {
    const res = await POST(jsonRequest("/api/bookings", "POST", {}));
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(Object.keys(data.fields).sort()).toEqual(
      ["cardNumber", "customerEmail", "customerName", "quantity", "sessionId"].sort(),
    );
  });

  it.each([
    [{ quantity: 0 }, "quantity"],
    [{ quantity: 21 }, "quantity"],
    [{ quantity: 1.5 }, "quantity"],
    [{ quantity: "2" }, "quantity"],
    [{ customerEmail: "gecersiz" }, "customerEmail"],
    [{ customerName: "A" }, "customerName"],
    [{ cardNumber: "4242" }, "cardNumber"],
    [{ promoCode: 42 }, "promoCode"],
  ])("%j → %s hatası", async (override, field) => {
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, override)));
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.fields[field]).toBeTruthy();
  });

  it("bilinmeyen seans için 404", async () => {
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody("yok")));
    expect(res.status).toBe(404);
  });

  it("yayında olmayan etkinlik için 400", async () => {
    await prisma.event.update({ where: { id: ctx.event.id }, data: { published: false } });
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id)));
    expect(res.status).toBe(400);
  });

  it("geçmiş seans için 400", async () => {
    const past = await prisma.session.create({
      data: {
        eventId: ctx.event.id,
        venueId: ctx.venue.id,
        startsAt: new Date(Date.now() - DAY),
        capacity: 10,
        priceKurus: 1000,
      },
    });
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody(past.id)));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/bookings — kontenjan", () => {
  it("kalan koltuktan fazlası istenirse 409", async () => {
    await addConfirmed(ctx.soonSession.id, 8);
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { quantity: 3 })));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("Yalnızca 2 koltuk kaldı");
  });

  it("tükenmiş seans için 409", async () => {
    await addConfirmed(ctx.soonSession.id, 10);
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { quantity: 1 })));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("Seans tükendi");
  });

  it("aktif koltuk tutmaları kontenjandan düşülür, süresi dolanlar düşülmez", async () => {
    await prisma.seatHold.create({
      data: { sessionId: ctx.soonSession.id, quantity: 7, expiresAt: new Date(Date.now() + 60_000) },
    });
    await prisma.seatHold.create({
      data: { sessionId: ctx.soonSession.id, quantity: 3, expiresAt: new Date(Date.now() - 60_000) },
    });
    const ok = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { quantity: 3 })));
    expect(ok.status).toBe(201);
    const full = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { quantity: 1 })));
    expect(full.status).toBe(409);
  });

  it("kendi koltuk tutmasıyla gelen istek kabul edilir ve tutma silinir", async () => {
    await addConfirmed(ctx.soonSession.id, 7);
    const hold = await prisma.seatHold.create({
      data: { sessionId: ctx.soonSession.id, quantity: 3, expiresAt: new Date(Date.now() + 60_000) },
    });
    const res = await POST(
      jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { quantity: 3, holdId: hold.id })),
    );
    expect(res.status).toBe(201);
    expect(await prisma.seatHold.findUnique({ where: { id: hold.id } })).toBeNull();
  });

  it("süresi dolmuş tutma ile 409", async () => {
    const hold = await prisma.seatHold.create({
      data: { sessionId: ctx.soonSession.id, quantity: 2, expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { holdId: hold.id })));
    expect(res.status).toBe(409);
  });

  it("tutulan adetten fazlası istenirse 409", async () => {
    const hold = await prisma.seatHold.create({
      data: { sessionId: ctx.soonSession.id, quantity: 1, expiresAt: new Date(Date.now() + 60_000) },
    });
    const res = await POST(
      jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { quantity: 2, holdId: hold.id })),
    );
    expect(res.status).toBe(409);
  });
});

describe("POST /api/bookings — promosyon hataları", () => {
  beforeEach(async () => {
    await prisma.promoCode.createMany({
      data: [
        { code: "ESKI", kind: "PERCENT", value: 10, expiresAt: new Date(Date.now() - DAY) },
        { code: "BITTI", kind: "PERCENT", value: 10, maxUses: 1, usedCount: 1 },
        { code: "GRUP3", kind: "PERCENT", value: 10, minQuantity: 3 },
      ],
    });
  });

  it.each([
    ["YOKBOYLE", "bulunamadı"],
    ["ESKI", "süresi dolmuş"],
    ["BITTI", "kullanım limitine"],
    ["GRUP3", "en az 3 bilet"],
  ])("%s → 400 (%s)", async (code, message) => {
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { promoCode: code })));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain(message);
    expect(await prisma.reservation.count()).toBe(0);
  });
});

describe("POST /api/bookings — ödeme", () => {
  it("reddedilen kartta 402, rezervasyon FAILED, e-posta yok", async () => {
    await prisma.promoCode.create({ data: { code: "YUZDE10", kind: "PERCENT", value: 10 } });
    const res = await POST(
      jsonRequest(
        "/api/bookings",
        "POST",
        validBody(ctx.soonSession.id, { cardNumber: "4000000000000002", promoCode: "YUZDE10" }),
      ),
    );
    expect(res.status).toBe(402);
    expect((await res.json()).code).toBe("card_declined");

    const r = await prisma.reservation.findFirst();
    expect(r?.status).toBe("FAILED");
    expect(await prisma.payment.count()).toBe(0);
    expect(await prisma.emailLog.count()).toBe(0);
    expect((await prisma.promoCode.findUnique({ where: { code: "YUZDE10" } }))?.usedCount).toBe(0);
  });

  it("başarısız rezervasyon kontenjanı tüketmez", async () => {
    await POST(
      jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { quantity: 10, cardNumber: "4000000000000002" })),
    );
    const res = await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id, { quantity: 10 })));
    expect(res.status).toBe(201);
  });
});

describe("GET /api/bookings", () => {
  it("e-posta zorunlu", async () => {
    const res = await GET(jsonRequest("/api/bookings", "GET"));
    expect(res.status).toBe(400);
  });

  it("müşterinin rezervasyonlarını listeler", async () => {
    await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.soonSession.id)));
    await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.laterSession.id)));
    await POST(jsonRequest("/api/bookings", "POST", validBody(ctx.laterSession.id, { customerEmail: "baska@example.com" })));
    const res = await GET(jsonRequest("/api/bookings?email=ayse@example.com", "GET"));
    const list = await res.json();
    expect(list).toHaveLength(2);
    expect(list[0].showTitle).toBe("Test Konser");
  });
});
