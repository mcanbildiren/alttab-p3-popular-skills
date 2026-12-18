import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { listAllEvents, listPublishedEvents, slugify } from "@/modules/catalog/repository";

const sessionSchema = z.object({
  venueId: z.string().min(1),
  startsAt: z.coerce.date(),
  capacity: z.number().int().positive(),
  priceKurus: z.number().int().nonnegative(),
});

const createEventSchema = z.object({
  title: z.string().trim().min(3, "Başlık en az 3 karakter olmalı"),
  description: z.string().trim().min(1, "Açıklama zorunlu"),
  categoryId: z.string().min(1),
  published: z.boolean().optional().default(true),
  sessions: z.array(sessionSchema).min(1, "En az bir seans gerekli"),
});

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  if (params.get("all") === "1") {
    return NextResponse.json(await listAllEvents());
  }
  const events = await listPublishedEvents(params.get("category") ?? undefined);
  return NextResponse.json(events);
}

export async function POST(req: Request) {
  const parsed = createEventSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Doğrulama hatası", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const input = parsed.data;

  const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
  if (!category) return NextResponse.json({ error: "Kategori bulunamadı" }, { status: 400 });

  const venueIds = [...new Set(input.sessions.map((s) => s.venueId))];
  const venues = await prisma.venue.findMany({ where: { id: { in: venueIds } } });
  if (venues.length !== venueIds.length) {
    return NextResponse.json({ error: "Mekan bulunamadı" }, { status: 400 });
  }
  for (const s of input.sessions) {
    const venue = venues.find((v) => v.id === s.venueId)!;
    if (s.capacity > venue.capacity) {
      return NextResponse.json(
        { error: `Kontenjan mekan kapasitesini (${venue.capacity}) aşamaz` },
        { status: 400 },
      );
    }
  }

  let slug = slugify(input.title);
  if (await prisma.event.findUnique({ where: { slug } })) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }

  const created = await prisma.event.create({
    data: {
      slug,
      title: input.title,
      description: input.description,
      categoryId: input.categoryId,
      published: input.published,
      sessions: { create: input.sessions },
    },
    include: { sessions: true },
  });
  return NextResponse.json(created, { status: 201 });
}
