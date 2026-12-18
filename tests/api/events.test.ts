import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { GET as listEvents, POST as createEvent } from "@/app/api/events/route";
import { GET as getEvent, PATCH as patchEvent } from "@/app/api/events/[id]/route";
import { GET as availability } from "@/app/api/sessions/[id]/availability/route";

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

describe("GET /api/events", () => {
  it("yayındaki etkinlikleri en yakın seans ve en düşük fiyatla listeler", async () => {
    await prisma.event.create({
      data: { slug: "gizli", title: "Gizli", description: "x", categoryId: ctx.category.id, published: false },
    });
    const res = await listEvents(jsonRequest("/api/events", "GET"));
    const data = await res.json();
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({ slug: "test-konser", categoryName: "Konser", minPriceKurus: 50000 });
    expect(new Date(data[0].nextSessionAt).getTime()).toBe(ctx.soonSession.startsAt.getTime());
  });

  it("kategoriye göre filtreler", async () => {
    const res = await listEvents(jsonRequest("/api/events?category=tiyatro", "GET"));
    expect(await res.json()).toHaveLength(0);
  });

  it("all=1 taslakları da döner", async () => {
    await prisma.event.create({
      data: { slug: "gizli", title: "Gizli", description: "x", categoryId: ctx.category.id, published: false },
    });
    const res = await listEvents(jsonRequest("/api/events?all=1", "GET"));
    expect(await res.json()).toHaveLength(2);
  });
});

describe("POST /api/events", () => {
  const body = () => ({
    title: "Yeni Gösteri Şöleni",
    description: "Açıklama",
    categoryId: ctx.category.id,
    sessions: [
      { venueId: ctx.venue.id, startsAt: new Date(Date.now() + 20 * DAY).toISOString(), capacity: 50, priceKurus: 10000 },
    ],
  });

  it("etkinlik ve seanslarını oluşturur, slug üretir", async () => {
    const res = await createEvent(jsonRequest("/api/events", "POST", body()));
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.slug).toBe("yeni-gosteri-soleni");
    expect(data.published).toBe(true);
    expect(data.sessions).toHaveLength(1);
  });

  it("aynı başlıkta benzersiz slug üretir", async () => {
    await createEvent(jsonRequest("/api/events", "POST", body()));
    const res = await createEvent(jsonRequest("/api/events", "POST", body()));
    const data = await res.json();
    expect(data.slug).toMatch(/^yeni-gosteri-soleni-/);
  });

  it("Zod hatası döner", async () => {
    const res = await createEvent(jsonRequest("/api/events", "POST", { ...body(), title: "ab", sessions: [] }));
    expect(res.status).toBe(400);
    expect((await res.json()).issues.length).toBeGreaterThanOrEqual(2);
  });

  it("bilinmeyen kategori 400", async () => {
    const res = await createEvent(jsonRequest("/api/events", "POST", { ...body(), categoryId: "yok" }));
    expect(res.status).toBe(400);
  });

  it("bilinmeyen mekan 400", async () => {
    const b = body();
    b.sessions[0].venueId = "yok";
    const res = await createEvent(jsonRequest("/api/events", "POST", b));
    expect(res.status).toBe(400);
  });

  it("kontenjan mekan kapasitesini aşamaz", async () => {
    const b = body();
    b.sessions[0].capacity = 501;
    const res = await createEvent(jsonRequest("/api/events", "POST", b));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("500");
  });
});

describe("GET/PATCH /api/events/[id]", () => {
  it("detayı seanslarla döner", async () => {
    const res = await getEvent(jsonRequest(`/api/events/${ctx.event.id}`, "GET"), params({ id: ctx.event.id }));
    const data = await res.json();
    expect(data.title).toBe("Test Konser");
    expect(data.sessions).toHaveLength(2);
    expect(data.sessions[0].venue.name).toBe("Test Salon");
  });

  it("bilinmeyen id 404", async () => {
    const res = await getEvent(jsonRequest("/api/events/yok", "GET"), params({ id: "yok" }));
    expect(res.status).toBe(404);
  });

  it("alanları günceller", async () => {
    const res = await patchEvent(
      jsonRequest(`/api/events/${ctx.event.id}`, "PATCH", { title: "  Yeni Başlık ", published: false }),
      params({ id: ctx.event.id }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.title).toBe("Yeni Başlık");
    expect(data.published).toBe(false);
  });

  it.each([
    [{ title: "ab" }],
    [{ description: "" }],
    [{ published: "evet" }],
    [{ categoryId: "yok" }],
    [{}],
  ])("geçersiz güncelleme %j → 400", async (patch) => {
    const res = await patchEvent(jsonRequest(`/api/events/${ctx.event.id}`, "PATCH", patch), params({ id: ctx.event.id }));
    expect(res.status).toBe(400);
  });

  it("bilinmeyen id 404", async () => {
    const res = await patchEvent(jsonRequest("/api/events/yok", "PATCH", { title: "Geçerli" }), params({ id: "yok" }));
    expect(res.status).toBe(404);
  });
});

describe("GET /api/sessions/[id]/availability", () => {
  it("satılan ve tutulan koltukları hesaplar", async () => {
    await prisma.seatHold.create({
      data: { sessionId: ctx.soonSession.id, quantity: 2, expiresAt: new Date(Date.now() + 60_000) },
    });
    const res = await availability(jsonRequest("/x", "GET"), params({ id: ctx.soonSession.id }));
    expect(await res.json()).toEqual({ capacity: 10, sold: 0, held: 2, remaining: 8 });
  });

  it("bilinmeyen seans 404", async () => {
    const res = await availability(jsonRequest("/x", "GET"), params({ id: "yok" }));
    expect(res.status).toBe(404);
  });
});
