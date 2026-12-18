import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { POST as book } from "@/app/api/bookings/route";
import { GET as getBooking } from "@/app/api/bookings/[code]/route";
import { POST as cancel } from "@/app/api/bookings/[code]/cancel/route";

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

const params = <T,>(p: T) => ({ params: Promise.resolve(p) });

async function bookTickets(sessionId: string, quantity = 2) {
  const res = await book(
    jsonRequest("/api/bookings", "POST", {
      sessionId,
      quantity,
      customerName: "Ali Veli",
      customerEmail: "ali@example.com",
      cardNumber: "5555444433331111",
    }),
  );
  return (await res.json()) as { code: string; price: { totalKurus: number; serviceFeeKurus: number } };
}

let ctx: Awaited<ReturnType<typeof seedBasics>>;

beforeEach(async () => {
  await resetDb();
  ctx = await seedBasics();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("GET /api/bookings/[code]", () => {
  it("rezervasyon detayını döner (kod büyük/küçük harf duyarsız)", async () => {
    const booked = await bookTickets(ctx.soonSession.id);
    const res = await getBooking(jsonRequest("/x", "GET"), params({ code: booked.code.toLowerCase() }));
    const data = await res.json();
    expect(data).toMatchObject({
      code: booked.code,
      status: "CONFIRMED",
      eventTitle: "Test Konser",
      venueName: "Test Salon",
      payment: { status: "CAPTURED", cardLast4: "1111", refundedKurus: 0 },
    });
  });

  it("bilinmeyen kod 404", async () => {
    const res = await getBooking(jsonRequest("/x", "GET"), params({ code: "YOK" }));
    expect(res.status).toBe(404);
  });
});

describe("POST /api/bookings/[code]/cancel", () => {
  it("hizmet bedeli hariç iade eder, e-posta gönderir, kontenjanı açar", async () => {
    const booked = await bookTickets(ctx.soonSession.id, 10);
    const res = await cancel(
      jsonRequest(`/api/bookings/${booked.code}/cancel`, "POST", { email: "ALI@example.com" }),
      params({ code: booked.code }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    const expectedRefund = booked.price.totalKurus - Math.round(booked.price.serviceFeeKurus * 1.2);
    expect(data).toEqual({ code: booked.code, status: "CANCELLED", refundedKurus: expectedRefund });

    const payment = await prisma.payment.findFirst();
    expect(payment?.status).toBe("REFUNDED");
    expect(payment?.refundedKurus).toBe(expectedRefund);

    const refundMail = await prisma.emailLog.findFirst({ where: { kind: "REFUND" } });
    expect(refundMail?.to).toBe("ali@example.com");

    const again = await book(
      jsonRequest("/api/bookings", "POST", {
        sessionId: ctx.soonSession.id,
        quantity: 10,
        customerName: "Başka Biri",
        customerEmail: "baska@example.com",
        cardNumber: "4242424242424242",
      }),
    );
    expect(again.status).toBe(201);
  });

  it("e-posta zorunlu", async () => {
    const booked = await bookTickets(ctx.soonSession.id);
    const res = await cancel(jsonRequest("/x", "POST", {}), params({ code: booked.code }));
    expect(res.status).toBe(400);
  });

  it("e-posta eşleşmezse 404", async () => {
    const booked = await bookTickets(ctx.soonSession.id);
    const res = await cancel(jsonRequest("/x", "POST", { email: "kotu@example.com" }), params({ code: booked.code }));
    expect(res.status).toBe(404);
  });

  it("iki kez iptal edilemez", async () => {
    const booked = await bookTickets(ctx.soonSession.id);
    await cancel(jsonRequest("/x", "POST", { email: "ali@example.com" }), params({ code: booked.code }));
    const res = await cancel(jsonRequest("/x", "POST", { email: "ali@example.com" }), params({ code: booked.code }));
    expect(res.status).toBe(409);
  });

  it("etkinliğe 48 saatten az kaldıysa iptal edilemez", async () => {
    const booked = await bookTickets(ctx.soonSession.id);
    await prisma.session.update({
      where: { id: ctx.soonSession.id },
      data: { startsAt: new Date(Date.now() + 47 * 60 * 60 * 1000) },
    });
    const res = await cancel(jsonRequest("/x", "POST", { email: "ali@example.com" }), params({ code: booked.code }));
    expect(res.status).toBe(409);
    expect((await prisma.payment.findFirst())?.status).toBe("CAPTURED");
  });
});
