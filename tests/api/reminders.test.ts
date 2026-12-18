import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { POST as book } from "@/app/api/bookings/route";
import { POST as runReminders } from "@/app/api/notifications/reminders/route";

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
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /api/notifications/reminders", () => {
  it("24 saat içindeki seanslar için bir kez hatırlatma gönderir", async () => {
    const res = await book(
      jsonRequest("/api/bookings", "POST", {
        sessionId: ctx.soonSession.id,
        quantity: 1,
        customerName: "Hatırlatma Test",
        customerEmail: "hatirlat@example.com",
        cardNumber: "4242424242424242",
      }),
    );
    expect(res.status).toBe(201);
    await book(
      jsonRequest("/api/bookings", "POST", {
        sessionId: ctx.laterSession.id,
        quantity: 1,
        customerName: "Uzak Seans",
        customerEmail: "uzak@example.com",
        cardNumber: "4242424242424242",
      }),
    );

    // seansı 20 saat sonraya çek
    await prisma.session.update({
      where: { id: ctx.soonSession.id },
      data: { startsAt: new Date(Date.now() + 20 * 60 * 60 * 1000) },
    });

    const first = await (await runReminders()).json();
    expect(first.sent).toBe(1);
    const mails = await prisma.emailLog.findMany({ where: { kind: "REMINDER" } });
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toBe("hatirlat@example.com");
    expect(mails[0].subject).toBe("Hatırlatma: Test Konser yarın");

    const second = await (await runReminders()).json();
    expect(second.sent).toBe(0);
  });

  it("onaylanmamış rezervasyonlara hatırlatma gitmez", async () => {
    await book(
      jsonRequest("/api/bookings", "POST", {
        sessionId: ctx.soonSession.id,
        quantity: 1,
        customerName: "Red Kart",
        customerEmail: "red@example.com",
        cardNumber: "4000000000000002",
      }),
    );
    await prisma.session.update({
      where: { id: ctx.soonSession.id },
      data: { startsAt: new Date(Date.now() + 2 * 60 * 60 * 1000) },
    });
    expect((await (await runReminders()).json()).sent).toBe(0);
  });
});
