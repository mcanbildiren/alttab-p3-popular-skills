import { prisma } from "@/lib/db";
import { fakeProvider } from "./fakeProvider";

export class RefundError extends Error {
  constructor(
    public readonly reason: "NOT_FOUND" | "ALREADY_REFUNDED",
    message: string,
  ) {
    super(message);
  }
}

/** Hizmet bedeli iade edilmez. */
export function refundableAmount(totalKurus: number, serviceFeeKurus: number): number {
  const feeWithVat = Math.round(serviceFeeKurus * 1.2);
  return totalKurus - feeWithVat;
}

export async function refundPayment(reservationId: string, amountKurus: number) {
  const payment = await prisma.payment.findUnique({ where: { reservationId } });
  if (!payment) throw new RefundError("NOT_FOUND", "Ödeme kaydı bulunamadı");
  if (payment.status === "REFUNDED") throw new RefundError("ALREADY_REFUNDED", "Zaten iade edildi");

  const refund = await fakeProvider.refund({ chargeRef: payment.providerRef, amountKurus });
  return prisma.payment.update({
    where: { id: payment.id },
    data: { status: "REFUNDED", refundedKurus: refund.amountKurus },
  });
}
