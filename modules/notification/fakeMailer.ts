import { prisma } from "@/lib/db";

export type MailKind = "CONFIRMATION" | "REMINDER" | "REFUND";

export type Mail = { to: string; subject: string; body: string; kind: MailKind };

/** Sahte e-posta gönderici: postayı yalnızca EmailLog tablosuna yazar. */
export async function sendMail(mail: Mail) {
  return prisma.emailLog.create({ data: mail });
}

export async function outbox(to?: string) {
  return prisma.emailLog.findMany({
    where: to ? { to } : {},
    orderBy: { createdAt: "asc" },
  });
}
