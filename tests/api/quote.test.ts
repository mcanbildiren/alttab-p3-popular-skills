import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { POST as quote } from "@/app/api/pricing/quote/route";
import { POST as book } from "@/app/api/bookings/route";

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

let ctx: Awaited<ReturnType<typeof seedBasics>>;

beforeEach(async () => {
  await resetDb();
  ctx = await seedBasics();
  await prisma.promoCode.createMany({
    data: [
      { code: "YUZDE10", kind: "PERCENT", value: 10 },
      { code: "SABIT50", kind: "FIXED", value: 5000, minQuantity: 2 },
      { code: "BUYUK", kind: "FIXED", value: 10_000_000 },
    ],
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /api/pricing/quote", () => {
  it("fiyat dökümü döner", async () => {
    const res = await quote(jsonRequest("/api/pricing/quote", "POST", { sessionId: ctx.soonSession.id, quantity: 1 }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ subtotalKurus: 50000, totalKurus: 62400 });
  });

  it("Zod doğrulaması", async () => {
    const res = await quote(jsonRequest("/api/pricing/quote", "POST", { sessionId: ctx.soonSession.id, quantity: 0 }));
    expect(res.status).toBe(400);
    expect((await res.json()).issues).toBeDefined();
  });

  it("bilinmeyen seans 404", async () => {
    const res = await quote(jsonRequest("/api/pricing/quote", "POST", { sessionId: "yok", quantity: 1 }));
    expect(res.status).toBe(404);
  });

  it("geçersiz promosyon 400", async () => {
    const res = await quote(
      jsonRequest("/api/pricing/quote", "POST", { sessionId: ctx.soonSession.id, quantity: 1, promoCode: "SABIT50" }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("en az 2 bilet");
  });
});

describe("teklif ile satın alma tutarlılığı", () => {
  const scenarios: [string, "soon" | "later", number, string | undefined][] = [
    ["tek bilet", "soon", 1, undefined],
    ["grup 5", "soon", 5, undefined],
    ["grup 10", "soon", 10, undefined],
    ["erken kayıt", "later", 2, undefined],
    ["erken kayıt + grup (erken kazanır)", "later", 12, undefined],
    ["yüzde promosyon", "soon", 3, "YUZDE10"],
    ["sabit promosyon + erken kayıt", "later", 2, "SABIT50"],
    ["tutarı aşan promosyon", "soon", 1, "BUYUK"],
  ];

  it.each(scenarios)("%s", async (_name, which, quantity, promoCode) => {
    const sessionId = which === "soon" ? ctx.soonSession.id : ctx.laterSession.id;
    const q = await quote(jsonRequest("/api/pricing/quote", "POST", { sessionId, quantity, promoCode }));
    const expected = await q.json();

    const b = await book(
      jsonRequest("/api/bookings", "POST", {
        sessionId,
        quantity,
        promoCode,
        customerName: "Test Kişi",
        customerEmail: "test@example.com",
        cardNumber: "4242424242424242",
      }),
    );
    expect(b.status).toBe(201);
    const booked = await b.json();
    expect(booked.price).toEqual(expected);
  });
});
