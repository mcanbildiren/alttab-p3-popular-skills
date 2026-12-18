import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (d: number, hour = 20) => {
  const date = new Date(Date.now() + d * DAY);
  date.setUTCHours(hour - 3, 0, 0, 0); // İstanbul saati
  return date;
};

async function main() {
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

  const [konser, tiyatro, standup] = await Promise.all([
    prisma.category.create({ data: { slug: "konser", name: "Konser" } }),
    prisma.category.create({ data: { slug: "tiyatro", name: "Tiyatro" } }),
    prisma.category.create({ data: { slug: "stand-up", name: "Stand-up" } }),
  ]);

  const [salon, sahne, acikhava] = await Promise.all([
    prisma.venue.create({ data: { name: "Kuzey Salon", city: "İstanbul", capacity: 400 } }),
    prisma.venue.create({ data: { name: "Küçük Sahne", city: "Ankara", capacity: 120 } }),
    prisma.venue.create({ data: { name: "Liman Açıkhava", city: "İzmir", capacity: 2000 } }),
  ]);

  await prisma.event.create({
    data: {
      slug: "gece-yarisi-caz",
      title: "Gece Yarısı Caz",
      description: "Şehrin caz topluluklarından uzun bir gece.",
      categoryId: konser.id,
      sessions: {
        create: [
          { venueId: salon.id, startsAt: daysFromNow(45), capacity: 400, priceKurus: 75000 },
          { venueId: acikhava.id, startsAt: daysFromNow(10), capacity: 1500, priceKurus: 60000 },
        ],
      },
    },
  });

  await prisma.event.create({
    data: {
      slug: "kucuk-prens",
      title: "Küçük Prens",
      description: "Klasik eserin sahne uyarlaması.",
      categoryId: tiyatro.id,
      sessions: {
        create: [
          { venueId: sahne.id, startsAt: daysFromNow(5), capacity: 120, priceKurus: 40000 },
          { venueId: sahne.id, startsAt: daysFromNow(35, 15), capacity: 120, priceKurus: 35000 },
        ],
      },
    },
  });

  await prisma.event.create({
    data: {
      slug: "pazartesi-sendromu",
      title: "Pazartesi Sendromu",
      description: "Haftanın en zor gününe dair tek kişilik gösteri.",
      categoryId: standup.id,
      sessions: {
        create: [{ venueId: sahne.id, startsAt: daysFromNow(3), capacity: 20, priceKurus: 50000 }],
      },
    },
  });

  await prisma.event.create({
    data: {
      slug: "taslak-festival",
      title: "Taslak Festival",
      description: "Henüz yayınlanmadı.",
      categoryId: konser.id,
      published: false,
      sessions: {
        create: [{ venueId: acikhava.id, startsAt: daysFromNow(90), capacity: 2000, priceKurus: 120000 }],
      },
    },
  });

  await prisma.promoCode.createMany({
    data: [
      { code: "HOSGELDIN10", kind: "PERCENT", value: 10 },
      { code: "INDIRIM50", kind: "FIXED", value: 5000, minQuantity: 2 },
      { code: "TEKSEFERLIK", kind: "PERCENT", value: 25, maxUses: 1 },
      { code: "ESKIKOD", kind: "PERCENT", value: 30, expiresAt: new Date(Date.now() - DAY) },
    ],
  });

  console.log("Seed tamamlandı");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
