import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { generateReservationCode } from "@/modules/booking/reservations";
import { fakeProvider } from "@/modules/payment/fakeProvider";
import { sendMail } from "@/modules/notification/fakeMailer";
import { confirmationEmail } from "@/modules/notification/templates";

type BookingRequest = {
  sessionId: string;
  quantity: number;
  customerName: string;
  customerEmail: string;
  cardNumber: string;
  promoCode?: string;
  holdId?: string;
};

export async function GET(req: Request) {
  const url = new URL(req.url);
  const email = url.searchParams.get("email");
  if (!email) {
    return NextResponse.json({ error: "email parametresi zorunlu" }, { status: 400 });
  }
  const list = await prisma.reservation.findMany({
    where: { customerEmail: email.toLowerCase() },
    include: { session: { include: { event: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(
    list.map((r) => ({
      code: r.code,
      status: r.status,
      quantity: r.quantity,
      totalKurus: r.totalKurus,
      showTitle: r.session.event.title,
      startsAt: r.session.startsAt,
    })),
  );
}

export async function POST(req: Request) {
  const startedAt = Date.now();
  let body: BookingRequest;
  try {
    body = (await req.json()) as BookingRequest;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
  }

  // ---- doğrulama ----
  const errors: Record<string, string> = {};
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  if (!body.sessionId || typeof body.sessionId !== "string") {
    errors.sessionId = "Seans seçilmeli";
  }
  if (body.quantity === undefined || body.quantity === null) {
    errors.quantity = "Adet zorunlu";
  } else if (typeof body.quantity !== "number" || !Number.isInteger(body.quantity)) {
    errors.quantity = "Adet tam sayı olmalı";
  } else if (body.quantity < 1) {
    errors.quantity = "En az 1 bilet alınmalı";
  } else if (body.quantity > 20) {
    errors.quantity = "Tek seferde en fazla 20 bilet alınabilir";
  }
  if (!body.customerName || typeof body.customerName !== "string") {
    errors.customerName = "Ad soyad zorunlu";
  } else if (body.customerName.trim().length < 2) {
    errors.customerName = "Ad soyad en az 2 karakter olmalı";
  }
  if (!body.customerEmail || typeof body.customerEmail !== "string") {
    errors.customerEmail = "E-posta zorunlu";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.customerEmail)) {
    errors.customerEmail = "Geçersiz e-posta";
  }
  if (!body.cardNumber || typeof body.cardNumber !== "string") {
    errors.cardNumber = "Kart numarası zorunlu";
  } else if (!/^\d{16}$/.test(body.cardNumber.replace(/\s/g, ""))) {
    errors.cardNumber = "Kart numarası 16 haneli olmalı";
  }
  if (body.promoCode !== undefined && body.promoCode !== null && typeof body.promoCode !== "string") {
    errors.promoCode = "Geçersiz promosyon kodu";
  }
  if (Object.keys(errors).length > 0) {
    return NextResponse.json({ error: "Doğrulama hatası", fields: errors }, { status: 400 });
  }

  const quantity = body.quantity as number;
  const email = (body.customerEmail as string).trim().toLowerCase();
  const name = (body.customerName as string).trim();
  const card = (body.cardNumber as string).replace(/\s/g, "");
  const promoCodeInput = body.promoCode ? (body.promoCode as string).trim().toUpperCase() : "";

  // ---- seans ve etkinlik ----
  const session = await prisma.session.findUnique({
    where: { id: body.sessionId },
    include: { event: true, venue: true },
  });
  if (!session) {
    return NextResponse.json({ error: "Seans bulunamadı" }, { status: 404 });
  }
  const show = session.event;
  if (!show.published) {
    return NextResponse.json({ error: "Etkinlik satışta değil" }, { status: 400 });
  }
  const now = new Date();
  if (session.startsAt.getTime() <= now.getTime()) {
    return NextResponse.json({ error: "Seans başlamış veya geçmiş" }, { status: 400 });
  }

  // ---- kontenjan ----
  const confirmed = await prisma.reservation.findMany({
    where: { sessionId: session.id, status: "CONFIRMED" },
    select: { quantity: true },
  });
  let soldCount = 0;
  for (const c of confirmed) soldCount += c.quantity;

  const activeHolds = await prisma.seatHold.findMany({
    where: { sessionId: session.id, expiresAt: { gt: now } },
  });
  let heldCount = 0;
  let ownHold: (typeof activeHolds)[number] | undefined;
  for (const h of activeHolds) {
    if (body.holdId && h.id === body.holdId) {
      ownHold = h;
      continue;
    }
    heldCount += h.quantity;
  }
  if (body.holdId && !ownHold) {
    return NextResponse.json({ error: "Koltuk tutma süresi dolmuş" }, { status: 409 });
  }
  if (ownHold && ownHold.quantity < quantity) {
    return NextResponse.json(
      { error: "Tutulan koltuk sayısı istenen adetten az" },
      { status: 409 },
    );
  }
  const left = session.capacity - soldCount - heldCount;
  if (left < quantity) {
    return NextResponse.json(
      { error: left <= 0 ? "Seans tükendi" : `Yalnızca ${left} koltuk kaldı` },
      { status: 409 },
    );
  }

  // ---- fiyat hesabı ----
  const unit = session.priceKurus;
  const subtotal = unit * quantity;
  const daysLeft = Math.floor((session.startsAt.getTime() - now.getTime()) / 86400000);
  const earlyRate = daysLeft >= 30 ? 0.15 : 0;
  const groupRate = quantity >= 10 ? 0.1 : quantity >= 5 ? 0.05 : 0;
  let autoRate = 0;
  let discountType = "NONE";
  if (earlyRate > 0 || groupRate > 0) {
    if (earlyRate >= groupRate) {
      autoRate = earlyRate;
      discountType = "EARLY_BIRD";
    } else {
      autoRate = groupRate;
      discountType = "GROUP";
    }
  }
  const autoDiscount = Math.round(subtotal * autoRate);
  let amount = subtotal - autoDiscount;

  let promoDiscount = 0;
  let promoRow: Awaited<ReturnType<typeof prisma.promoCode.findUnique>> = null;
  if (promoCodeInput) {
    promoRow = await prisma.promoCode.findUnique({ where: { code: promoCodeInput } });
    if (!promoRow) {
      return NextResponse.json({ error: "Promosyon kodu bulunamadı" }, { status: 400 });
    }
    if (promoRow.expiresAt && promoRow.expiresAt < now) {
      return NextResponse.json({ error: "Promosyon kodunun süresi dolmuş" }, { status: 400 });
    }
    if (promoRow.maxUses != null && promoRow.usedCount >= promoRow.maxUses) {
      return NextResponse.json(
        { error: "Promosyon kodu kullanım limitine ulaştı" },
        { status: 400 },
      );
    }
    if (quantity < promoRow.minQuantity) {
      return NextResponse.json(
        { error: `Bu kod en az ${promoRow.minQuantity} bilet için geçerli` },
        { status: 400 },
      );
    }
    promoDiscount =
      promoRow.kind === "PERCENT"
        ? Math.round((amount * promoRow.value) / 100)
        : promoRow.value > amount
          ? amount
          : promoRow.value;
  }
  amount = amount - promoDiscount;

  const fee = amount > 0 ? Math.max(1000, Math.round(amount * 0.04)) : 0;
  const kdv = Math.round((amount + fee) * 0.2);
  const total = amount + fee + kdv;

  // ---- rezervasyon kaydı ----
  let code = generateReservationCode();
  for (let i = 0; i < 5; i++) {
    const clash = await prisma.reservation.findUnique({ where: { code } });
    if (!clash) break;
    code = generateReservationCode();
  }

  const reservation = await prisma.reservation.create({
    data: {
      code,
      sessionId: session.id,
      customerName: name,
      customerEmail: email,
      quantity,
      status: "PENDING",
      subtotalKurus: subtotal,
      discountKurus: autoDiscount + promoDiscount,
      serviceFeeKurus: fee,
      vatKurus: kdv,
      totalKurus: total,
      promoCode: promoRow ? promoRow.code : null,
    },
  });

  // ---- ödeme ----
  const charge = await fakeProvider.charge({ cardNumber: card, amountKurus: total });
  if (charge.status !== "captured") {
    await prisma.reservation.update({
      where: { id: reservation.id },
      data: { status: "FAILED" },
    });
    if (process.env.NODE_ENV !== "test") {
      console.log(
        JSON.stringify({
          level: "warn",
          message: "payment declined",
          code,
          show: show.slug,
          declineCode: charge.declineCode,
        }),
      );
    }
    return NextResponse.json(
      { error: "Ödeme reddedildi", code: charge.declineCode ?? "unknown" },
      { status: 402 },
    );
  }

  await prisma.payment.create({
    data: {
      reservationId: reservation.id,
      providerRef: charge.ref,
      amountKurus: charge.amountKurus,
      status: "CAPTURED",
      cardLast4: charge.last4,
    },
  });

  const confirmedReservation = await prisma.reservation.update({
    where: { id: reservation.id },
    data: { status: "CONFIRMED" },
  });

  if (promoRow) {
    await prisma.promoCode.update({
      where: { id: promoRow.id },
      data: { usedCount: { increment: 1 } },
    });
  }
  if (ownHold) {
    await prisma.seatHold.delete({ where: { id: ownHold.id } });
  }

  // ---- e-posta ----
  try {
    const mail = confirmationEmail(
      {
        code,
        customerName: name,
        eventTitle: show.title,
        startsAt: session.startsAt,
        venueName: session.venue.name,
        quantity,
        totalKurus: total,
      },
      charge,
    );
    await sendMail({ to: email, kind: "CONFIRMATION", subject: mail.subject, body: mail.body });
  } catch (e) {
    console.error(
      JSON.stringify({ level: "error", message: "confirmation mail failed", code, err: String(e) }),
    );
  }

  // ---- loglama ----
  if (process.env.NODE_ENV !== "test") {
    console.log(
      JSON.stringify({
        level: "info",
        message: "booking confirmed",
        code,
        show: show.slug,
        sessionId: session.id,
        quantity,
        totalKurus: total,
        discountType,
        promo: promoRow ? promoRow.code : null,
        ms: Date.now() - startedAt,
      }),
    );
  }

  return NextResponse.json(
    {
      code: confirmedReservation.code,
      status: confirmedReservation.status,
      quantity,
      showTitle: show.title,
      startsAt: session.startsAt,
      price: {
        subtotalKurus: subtotal,
        automaticDiscount: discountType,
        automaticDiscountKurus: autoDiscount,
        promoDiscountKurus: promoDiscount,
        discountKurus: autoDiscount + promoDiscount,
        serviceFeeKurus: fee,
        vatKurus: kdv,
        totalKurus: total,
      },
    },
    { status: 201 },
  );
}
