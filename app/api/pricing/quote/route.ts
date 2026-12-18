import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { calculatePrice } from "@/modules/pricing/calculator";
import { PromoError, resolvePromo } from "@/modules/pricing/promo";

const quoteSchema = z.object({
  sessionId: z.string().min(1),
  quantity: z.number().int().min(1).max(20),
  promoCode: z.string().trim().optional(),
});

export async function POST(req: Request) {
  const parsed = quoteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Doğrulama hatası", issues: parsed.error.issues }, { status: 400 });
  }
  const { sessionId, quantity, promoCode } = parsed.data;

  const session = await prisma.session.findUnique({ where: { id: sessionId } });
  if (!session) return NextResponse.json({ error: "Seans bulunamadı" }, { status: 404 });

  try {
    const promo = promoCode ? await resolvePromo(promoCode, quantity) : null;
    const price = calculatePrice({
      unitPriceKurus: session.priceKurus,
      quantity,
      sessionStartsAt: session.startsAt,
      promo,
    });
    return NextResponse.json(price);
  } catch (e) {
    if (e instanceof PromoError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
