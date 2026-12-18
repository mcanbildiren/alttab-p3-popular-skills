import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { POST as createHoldRoute } from "@/app/api/holds/route";
import { POST as createCartRoute } from "@/app/api/cart/route";
import { DELETE as removeCartItem, GET as getCartRoute, POST as addCartItem } from "@/app/api/cart/[id]/route";
import { purgeExpiredHolds } from "@/modules/booking/holds";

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

let ctx: Awaited<ReturnType<typeof seedBasics>>;

beforeEach(async () => {
  await resetDb();
  ctx = await seedBasics();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /api/holds", () => {
  it("10 dakikalık koltuk tutma oluşturur", async () => {
    const before = Date.now();
    const res = await createHoldRoute(jsonRequest("/api/holds", "POST", { sessionId: ctx.soonSession.id, quantity: 4 }));
    expect(res.status).toBe(201);
    const hold = await res.json();
    const ttl = new Date(hold.expiresAt).getTime() - before;
    expect(ttl).toBeGreaterThanOrEqual(10 * 60 * 1000 - 50);
    expect(ttl).toBeLessThanOrEqual(10 * 60 * 1000 + 5000);
  });

  it("kalan koltuktan fazlasını tutamaz", async () => {
    await createHoldRoute(jsonRequest("/api/holds", "POST", { sessionId: ctx.soonSession.id, quantity: 8 }));
    const res = await createHoldRoute(jsonRequest("/api/holds", "POST", { sessionId: ctx.soonSession.id, quantity: 3 }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("Yalnızca 2 koltuk kaldı");
  });

  it("bilinmeyen seans 404", async () => {
    const res = await createHoldRoute(jsonRequest("/api/holds", "POST", { sessionId: "yok", quantity: 1 }));
    expect(res.status).toBe(404);
  });

  it("Zod doğrulaması", async () => {
    const res = await createHoldRoute(jsonRequest("/api/holds", "POST", { sessionId: ctx.soonSession.id, quantity: 50 }));
    expect(res.status).toBe(400);
  });

  it("süresi dolan tutmalar temizlenir", async () => {
    await prisma.seatHold.create({
      data: { sessionId: ctx.soonSession.id, quantity: 1, expiresAt: new Date(Date.now() - 1000) },
    });
    await prisma.seatHold.create({
      data: { sessionId: ctx.soonSession.id, quantity: 1, expiresAt: new Date(Date.now() + 60_000) },
    });
    expect(await purgeExpiredHolds()).toBe(1);
    expect(await prisma.seatHold.count()).toBe(1);
  });
});

describe("sepet", () => {
  async function newCart() {
    const res = await createCartRoute();
    return (await res.json()) as { id: string };
  }

  it("sepete ekler, aynı seansı birleştirir ve fiyatlar", async () => {
    const cart = await newCart();
    await addCartItem(jsonRequest(`/api/cart/${cart.id}`, "POST", { sessionId: ctx.soonSession.id, quantity: 2 }), params({ id: cart.id }));
    await addCartItem(jsonRequest(`/api/cart/${cart.id}`, "POST", { sessionId: ctx.soonSession.id, quantity: 3 }), params({ id: cart.id }));
    await addCartItem(jsonRequest(`/api/cart/${cart.id}`, "POST", { sessionId: ctx.laterSession.id, quantity: 1 }), params({ id: cart.id }));

    const res = await getCartRoute(jsonRequest(`/api/cart/${cart.id}`, "GET"), params({ id: cart.id }));
    const data = await res.json();
    expect(data.items).toHaveLength(2);
    const soon = data.items.find((i: { sessionId: string }) => i.sessionId === ctx.soonSession.id);
    expect(soon.quantity).toBe(5);
    expect(soon.price.automaticDiscount).toBe("GROUP");
    const later = data.items.find((i: { sessionId: string }) => i.sessionId === ctx.laterSession.id);
    expect(later.price.automaticDiscount).toBe("EARLY_BIRD");
    expect(data.totalKurus).toBe(soon.price.totalKurus + later.price.totalKurus);
  });

  it.each([
    [{ quantity: 1 }],
    [{ sessionId: "x", quantity: 0 }],
    [{ sessionId: "x", quantity: 2.5 }],
    [{ sessionId: "x", quantity: 21 }],
  ])("geçersiz ürün %j → 400", async (body) => {
    const cart = await newCart();
    const res = await addCartItem(jsonRequest(`/api/cart/${cart.id}`, "POST", body), params({ id: cart.id }));
    expect(res.status).toBe(400);
  });

  it("bilinmeyen sepet veya seans 404", async () => {
    const cart = await newCart();
    const a = await addCartItem(jsonRequest("/api/cart/yok", "POST", { sessionId: ctx.soonSession.id, quantity: 1 }), params({ id: "yok" }));
    expect(a.status).toBe(404);
    const b = await addCartItem(jsonRequest(`/api/cart/${cart.id}`, "POST", { sessionId: "yok", quantity: 1 }), params({ id: cart.id }));
    expect(b.status).toBe(404);
    const c = await getCartRoute(jsonRequest("/api/cart/yok", "GET"), params({ id: "yok" }));
    expect(c.status).toBe(404);
  });

  it("sepetten ürün siler", async () => {
    const cart = await newCart();
    const added = await addCartItem(jsonRequest(`/api/cart/${cart.id}`, "POST", { sessionId: ctx.soonSession.id, quantity: 1 }), params({ id: cart.id }));
    const item = await added.json();
    const res = await removeCartItem(jsonRequest(`/api/cart/${cart.id}?itemId=${item.id}`, "DELETE"), params({ id: cart.id }));
    expect(res.status).toBe(204);
    expect(await prisma.cartItem.count()).toBe(0);
  });
});
