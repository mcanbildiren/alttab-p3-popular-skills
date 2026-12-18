import { prisma } from "@/lib/db";
import type { EventDetail, EventListItem } from "./types";

export async function listPublishedEvents(categorySlug?: string): Promise<EventListItem[]> {
  const events = await prisma.event.findMany({
    where: {
      published: true,
      ...(categorySlug ? { category: { slug: categorySlug } } : {}),
    },
    include: { category: true, sessions: { orderBy: { startsAt: "asc" } } },
    orderBy: { title: "asc" },
  });

  return events.map((e) => ({
    id: e.id,
    slug: e.slug,
    title: e.title,
    categoryName: e.category.name,
    nextSessionAt: e.sessions[0]?.startsAt ?? null,
    minPriceKurus: e.sessions.length ? Math.min(...e.sessions.map((s) => s.priceKurus)) : null,
  }));
}

export async function listAllEvents() {
  return prisma.event.findMany({
    include: { category: true, _count: { select: { sessions: true } } },
    orderBy: { createdAt: "desc" },
  });
}

export async function getEventBySlug(slug: string): Promise<EventDetail | null> {
  const e = await prisma.event.findUnique({
    where: { slug },
    include: {
      category: true,
      sessions: { include: { venue: true }, orderBy: { startsAt: "asc" } },
    },
  });
  if (!e) return null;
  return {
    id: e.id,
    slug: e.slug,
    title: e.title,
    description: e.description,
    categoryName: e.category.name,
    published: e.published,
    sessions: e.sessions.map((s) => ({
      id: s.id,
      startsAt: s.startsAt,
      venueName: s.venue.name,
      city: s.venue.city,
      capacity: s.capacity,
      priceKurus: s.priceKurus,
    })),
  };
}

export async function getEventById(id: string) {
  return prisma.event.findUnique({
    where: { id },
    include: { category: true, sessions: { include: { venue: true }, orderBy: { startsAt: "asc" } } },
  });
}

export async function listCategories() {
  return prisma.category.findMany({ orderBy: { name: "asc" } });
}

export async function listVenues() {
  return prisma.venue.findMany({ orderBy: { name: "asc" } });
}

export function slugify(input: string): string {
  return input
    .toLocaleLowerCase("tr-TR")
    .replace(/ç/g, "c")
    .replace(/ğ/g, "g")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ş/g, "s")
    .replace(/ü/g, "u")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
