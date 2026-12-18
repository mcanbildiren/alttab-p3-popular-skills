"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatKurus } from "@/lib/money";

type Quote = {
  subtotalKurus: number;
  automaticDiscount: string;
  automaticDiscountKurus: number;
  promoDiscountKurus: number;
  serviceFeeKurus: number;
  vatKurus: number;
  totalKurus: number;
};

export function BookingForm({ sessions }: { sessions: { id: string; label: string }[] }) {
  const router = useRouter();
  const [sessionId, setSessionId] = useState(sessions[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [promoCode, setPromoCode] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/pricing/quote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId, quantity, promoCode: promoCode || undefined }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (res.ok) {
          setQuote(data as Quote);
          setQuoteError(null);
        } else {
          setQuote(null);
          setQuoteError(data.error ?? "Fiyat hesaplanamadı");
        }
      })
      .catch(() => !cancelled && setQuoteError("Fiyat hesaplanamadı"));
    return () => {
      cancelled = true;
    };
  }, [sessionId, quantity, promoCode]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId,
        quantity,
        promoCode: promoCode || undefined,
        customerName: form.get("customerName"),
        customerEmail: form.get("customerEmail"),
        cardNumber: form.get("cardNumber"),
      }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setError(data.error ?? "Rezervasyon başarısız");
      return;
    }
    router.push(`/bookings/${data.code}`);
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      <label>
        Seans
        <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} name="sessionId">
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Adet
        <input
          type="number"
          name="quantity"
          min={1}
          max={20}
          value={quantity}
          onChange={(e) => setQuantity(Number(e.target.value) || 1)}
        />
      </label>
      <label>
        Promosyon kodu
        <input name="promoCode" value={promoCode} onChange={(e) => setPromoCode(e.target.value.toUpperCase())} />
      </label>

      {quote && (
        <dl className="price" data-testid="quote">
          <dt>Ara toplam</dt>
          <dd>{formatKurus(quote.subtotalKurus)}</dd>
          {quote.automaticDiscountKurus > 0 && (
            <>
              <dt>{quote.automaticDiscount === "EARLY_BIRD" ? "Erken kayıt indirimi" : "Grup indirimi"}</dt>
              <dd>-{formatKurus(quote.automaticDiscountKurus)}</dd>
            </>
          )}
          {quote.promoDiscountKurus > 0 && (
            <>
              <dt>Promosyon</dt>
              <dd>-{formatKurus(quote.promoDiscountKurus)}</dd>
            </>
          )}
          <dt>Hizmet bedeli</dt>
          <dd>{formatKurus(quote.serviceFeeKurus)}</dd>
          <dt>KDV</dt>
          <dd>{formatKurus(quote.vatKurus)}</dd>
          <dt>
            <strong>Toplam</strong>
          </dt>
          <dd>
            <strong data-testid="quote-total">{formatKurus(quote.totalKurus)}</strong>
          </dd>
        </dl>
      )}
      {quoteError && <p className="error">{quoteError}</p>}

      <label>
        Ad soyad
        <input name="customerName" required />
      </label>
      <label>
        E-posta
        <input name="customerEmail" type="email" required />
      </label>
      <label>
        Kart numarası
        <input name="cardNumber" inputMode="numeric" placeholder="4242 4242 4242 4242" required />
      </label>
      <p className="muted">Sahte ödeme: 0002 ile biten kartlar reddedilir.</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={submitting || !sessionId}>
        {submitting ? "İşleniyor…" : "Satın al"}
      </button>
    </form>
  );
}
