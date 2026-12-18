import { formatKurus } from "@/lib/money";
// Not: Payment modülünün iç tipine doğrudan bağımlı.
import type { FakeProviderCharge } from "@/modules/payment/fakeProvider";

type TicketInfo = {
  code: string;
  customerName: string;
  eventTitle: string;
  startsAt: Date;
  venueName: string;
  quantity: number;
  totalKurus: number;
};

function formatDate(d: Date) {
  return d.toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Istanbul" });
}

export function confirmationEmail(ticket: TicketInfo, charge: FakeProviderCharge) {
  return {
    subject: `Bilet onayı: ${ticket.eventTitle} (${ticket.code})`,
    body: [
      `Merhaba ${ticket.customerName},`,
      ``,
      `${ticket.eventTitle} için ${ticket.quantity} biletiniz onaylandı.`,
      `Tarih: ${formatDate(ticket.startsAt)}`,
      `Mekan: ${ticket.venueName}`,
      `Rezervasyon kodu: ${ticket.code}`,
      `Ödenen tutar: ${formatKurus(ticket.totalKurus)} (kart **** ${charge.last4}, işlem ${charge.ref})`,
    ].join("\n"),
  };
}

export function reminderEmail(ticket: TicketInfo) {
  return {
    subject: `Hatırlatma: ${ticket.eventTitle} yarın`,
    body: [
      `Merhaba ${ticket.customerName},`,
      ``,
      `${ticket.eventTitle} etkinliği ${formatDate(ticket.startsAt)} tarihinde ${ticket.venueName} mekanında.`,
      `Rezervasyon kodunuz: ${ticket.code} (${ticket.quantity} bilet)`,
    ].join("\n"),
  };
}

export function refundEmail(ticket: TicketInfo, refundedKurus: number) {
  return {
    subject: `İade: ${ticket.eventTitle} (${ticket.code})`,
    body: [
      `Merhaba ${ticket.customerName},`,
      ``,
      `${ticket.code} kodlu rezervasyonunuz iptal edildi.`,
      `İade edilen tutar: ${formatKurus(refundedKurus)}`,
    ].join("\n"),
  };
}
