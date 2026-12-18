import { notFound } from "next/navigation";
import { getReservationByCode } from "@/modules/booking/reservations";
import { formatDateTime } from "@/lib/dates";
import { formatKurus } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function BookingPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const r = await getReservationByCode(code.toUpperCase());
  if (!r) notFound();

  return (
    <div className="card">
      <h1>{r.status === "CONFIRMED" ? "Rezervasyonunuz onaylandı" : `Rezervasyon durumu: ${r.status}`}</h1>
      <p>
        Rezervasyon kodu: <strong data-testid="reservation-code">{r.code}</strong>
      </p>
      <p>
        {r.session.event.title} · {formatDateTime(r.session.startsAt)} · {r.session.venue.name}
      </p>
      <dl className="price">
        <dt>Bilet</dt>
        <dd>{r.quantity}</dd>
        <dt>İndirim</dt>
        <dd>-{formatKurus(r.discountKurus)}</dd>
        <dt>Hizmet bedeli</dt>
        <dd>{formatKurus(r.serviceFeeKurus)}</dd>
        <dt>KDV</dt>
        <dd>{formatKurus(r.vatKurus)}</dd>
        <dt>Toplam</dt>
        <dd data-testid="reservation-total">{formatKurus(r.totalKurus)}</dd>
      </dl>
      <p className="muted">Onay e-postası {r.customerEmail} adresine gönderildi.</p>
    </div>
  );
}
