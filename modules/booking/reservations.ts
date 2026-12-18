import { prisma } from "@/lib/db";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateReservationCode(): string {
  let code = "";
  for (let i = 0; i < 8; i++) code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return code;
}

export async function getReservationByCode(code: string) {
  return prisma.reservation.findUnique({
    where: { code },
    include: { session: { include: { event: true, venue: true } }, payment: true },
  });
}
