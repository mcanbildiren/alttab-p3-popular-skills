import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { addItem, getCart, removeItem } from "@/modules/booking/cart";
import { calculatePrice } from "@/modules/pricing/calculator";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const cart = await getCart(id);
  if (!cart) return NextResponse.json({ error: "Sepet bulunamadı" }, { status: 404 });

  const items = cart.items.map((item) => {
    const price = calculatePrice({
      unitPriceKurus: item.session.priceKurus,
      quantity: item.quantity,
      sessionStartsAt: item.session.startsAt,
    });
    return {
      id: item.id,
      sessionId: item.sessionId,
      eventTitle: item.session.event.title,
      startsAt: item.session.startsAt,
      quantity: item.quantity,
      price,
    };
  });
  const totalKurus = items.reduce((sum, i) => sum + i.price.totalKurus, 0);
  return NextResponse.json({ id: cart.id, items, totalKurus });
}

export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { sessionId?: unknown; quantity?: unknown };

  if (typeof body.sessionId !== "string" || body.sessionId.length === 0) {
    return NextResponse.json({ error: "sessionId zorunlu" }, { status: 400 });
  }
  if (typeof body.quantity !== "number" || !Number.isInteger(body.quantity)) {
    return NextResponse.json({ error: "quantity tam sayı olmalı" }, { status: 400 });
  }
  if ((body.quantity as number) < 1 || (body.quantity as number) > 20) {
    return NextResponse.json({ error: "quantity 1 ile 20 arasında olmalı" }, { status: 400 });
  }

  const cart = await prisma.cart.findUnique({ where: { id } });
  if (!cart) return NextResponse.json({ error: "Sepet bulunamadı" }, { status: 404 });
  const session = await prisma.session.findUnique({ where: { id: body.sessionId as string } });
  if (!session) return NextResponse.json({ error: "Seans bulunamadı" }, { status: 404 });

  const item = await addItem(id, session.id, body.quantity as number);
  return NextResponse.json(item, { status: 201 });
}

export async function DELETE(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const itemId = new URL(req.url).searchParams.get("itemId");
  if (!itemId) return NextResponse.json({ error: "itemId zorunlu" }, { status: 400 });
  await removeItem(id, itemId);
  return new NextResponse(null, { status: 204 });
}
