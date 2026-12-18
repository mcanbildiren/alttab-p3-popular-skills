import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { POST as book } from "@/app/api/bookings/route";
import { GET as sales } from "@/app/api/reports/sales/route";
import { GET as occupancy } from "@/app/api/reports/occupancy/route";
import { GET as exportCsv } from "@/app/api/reports/export/route";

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

async function buy(sessionId: string, quantity: number, cardNumber = "4242424242424242") {
  return book(
    jsonRequest("/api/bookings", "POST", {
      sessionId,
      quantity,
      customerName: "Rapor Test",
      customerEmail: "rapor@example.com",
      cardNumber,
    }),
  );
}

let ctx: Awaited<ReturnType<typeof seedBasics>>;

beforeEach(async () => {
  await resetDb();
  ctx = await seedBasics();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("GET /api/reports/sales", () => {
  it("etkinlik bazında toplar ve indirim türlerini sayar", async () => {
    const a = await (await buy(ctx.soonSession.id, 1)).json(); // indirim yok
    const b = await (await buy(ctx.soonSession.id, 5)).json(); // grup
    const c = await (await buy(ctx.laterSession.id, 2)).json(); // erken kayıt
    await buy(ctx.soonSession.id, 1, "4000000000000002"); // başarısız, sayılmaz

    const res = await sales(jsonRequest("/api/reports/sales", "GET"));
    const { rows, totals } = await res.json();
    expect(rows).toHaveLength(1);
    const row = rows[0];
    const gross = a.price.totalKurus + b.price.totalKurus + c.price.totalKurus;
    const vat = a.price.vatKurus + b.price.vatKurus + c.price.vatKurus;
    const fee = a.price.serviceFeeKurus + b.price.serviceFeeKurus + c.price.serviceFeeKurus;
    expect(row).toMatchObject({
      activityTitle: "Test Konser",
      reservations: 3,
      ticketsSold: 8,
      grossKurus: gross,
      vatKurus: vat,
      netKurus: gross - vat,
      serviceFeeKurus: fee,
      discountKurus: b.price.discountKurus + c.price.discountKurus,
      earlyBirdCount: 1,
      groupCount: 1,
    });
    expect(row.serviceFeeWithVatKurus).toBe(
      [a, b, c].reduce((s, x) => s + Math.round(x.price.serviceFeeKurus * 1.2), 0),
    );
    expect(totals).toEqual({ ticketsSold: 8, grossKurus: gross, vatKurus: vat, netKurus: gross - vat });
  });

  it("tarih filtresi", async () => {
    await buy(ctx.soonSession.id, 1);
    const future = new Date(Date.now() + DAY).toISOString();
    const res = await sales(jsonRequest(`/api/reports/sales?from=${future}`, "GET"));
    expect((await res.json()).rows).toHaveLength(0);
  });

  it("geçersiz tarih 400", async () => {
    const res = await sales(jsonRequest("/api/reports/sales?from=dun", "GET"));
    expect(res.status).toBe(400);
  });
});

describe("GET /api/reports/occupancy", () => {
  it("seans bazında doluluk yüzdesi", async () => {
    await buy(ctx.soonSession.id, 3);
    await prisma.seatHold.create({
      data: { sessionId: ctx.soonSession.id, quantity: 2, expiresAt: new Date(Date.now() + 60_000) },
    });
    const rows = await (await occupancy()).json();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      sessionId: ctx.soonSession.id,
      activityTitle: "Test Konser",
      capacity: 10,
      sold: 3,
      held: 2,
      occupancyPercent: 30,
    });
    expect(rows[1]).toMatchObject({ sold: 0, occupancyPercent: 0 });
  });

  it("yüzdeyi bir ondalığa yuvarlar", async () => {
    await buy(ctx.laterSession.id, 1); // 1/100
    await prisma.session.update({ where: { id: ctx.laterSession.id }, data: { capacity: 3 } });
    const rows = await (await occupancy()).json();
    expect(rows[1].occupancyPercent).toBe(33.3);
  });
});

describe("GET /api/reports/export", () => {
  it("satış CSV'si", async () => {
    const booked = await (await buy(ctx.soonSession.id, 2)).json();
    const res = await exportCsv(jsonRequest("/api/reports/export?type=sales", "GET"));
    expect(res.headers.get("content-type")).toContain("text/csv");
    const lines = (await res.text()).trim().split("\n");
    expect(lines[0]).toBe("activity,tickets,gross_tl,discount_tl,service_fee_tl,vat_tl,net_tl,early_bird,group");
    expect(lines[1]).toBe(
      `Test Konser,2,${(booked.price.totalKurus / 100).toFixed(2)},0.00,40.00,208.00,${((booked.price.totalKurus - 20800) / 100).toFixed(2)},0,0`,
    );
  });

  it("doluluk CSV'si", async () => {
    const res = await exportCsv(jsonRequest("/api/reports/export?type=occupancy", "GET"));
    const lines = (await res.text()).trim().split("\n");
    expect(lines[0]).toBe("activityTitle,venueName,startsAt,capacity,sold,held,occupancyPercent");
    expect(lines).toHaveLength(3);
  });

  it("bilinmeyen tip 400", async () => {
    const res = await exportCsv(jsonRequest("/api/reports/export?type=x", "GET"));
    expect(res.status).toBe(400);
  });
});
