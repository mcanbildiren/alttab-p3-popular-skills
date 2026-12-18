import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getEventById } from "@/modules/catalog/repository";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const activity = await getEventById(id);
  if (!activity) return NextResponse.json({ error: "Etkinlik bulunamadı" }, { status: 404 });
  return NextResponse.json(activity);
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }

  const data: { title?: string; description?: string; published?: boolean; categoryId?: string } = {};
  if (body.title !== undefined) {
    if (typeof body.title !== "string" || body.title.trim().length < 3) {
      return NextResponse.json({ error: "Başlık en az 3 karakter olmalı" }, { status: 400 });
    }
    data.title = body.title.trim();
  }
  if (body.description !== undefined) {
    if (typeof body.description !== "string" || !body.description.trim()) {
      return NextResponse.json({ error: "Açıklama zorunlu" }, { status: 400 });
    }
    data.description = (body.description as string).trim();
  }
  if (body.published !== undefined) {
    if (typeof body.published !== "boolean") {
      return NextResponse.json({ error: "published boolean olmalı" }, { status: 400 });
    }
    data.published = body.published as boolean;
  }
  if (body.categoryId !== undefined) {
    if (typeof body.categoryId !== "string") {
      return NextResponse.json({ error: "Geçersiz kategori" }, { status: 400 });
    }
    const cat = await prisma.category.findUnique({ where: { id: body.categoryId } });
    if (!cat) return NextResponse.json({ error: "Kategori bulunamadı" }, { status: 400 });
    data.categoryId = body.categoryId as string;
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Güncellenecek alan yok" }, { status: 400 });
  }

  const existing = await prisma.event.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Etkinlik bulunamadı" }, { status: 404 });

  const updated = await prisma.event.update({ where: { id }, data });
  return NextResponse.json(updated);
}
