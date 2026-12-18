import { promoDiscount } from "./promo";
import { pickAutomaticDiscount, serviceFee, vat } from "./rules";
import type { PriceBreakdown, PriceInput } from "./types";

/**
 * Fiyat sırası:
 * 1. ara toplam = birim fiyat × adet
 * 2. otomatik indirim (erken kayıt veya grup, büyük olan)
 * 3. promosyon kodu indirimi (otomatik indirimden sonra kalan tutar üzerinden)
 * 4. hizmet bedeli (net tutarın %4'ü, en az 10 ₺)
 * 5. KDV (%20, net + hizmet bedeli üzerinden)
 */
export function calculatePrice(input: PriceInput): PriceBreakdown {
  const now = input.now ?? new Date();
  const subtotalKurus = input.unitPriceKurus * input.quantity;

  const auto = pickAutomaticDiscount(input.sessionStartsAt, now, input.quantity);
  const automaticDiscountKurus = Math.round(subtotalKurus * auto.rate);
  const afterAuto = subtotalKurus - automaticDiscountKurus;

  const promoDiscountKurus = input.promo ? promoDiscount(input.promo, afterAuto) : 0;
  const netKurus = afterAuto - promoDiscountKurus;

  const serviceFeeKurus = serviceFee(netKurus);
  const vatKurus = vat(netKurus + serviceFeeKurus);

  return {
    subtotalKurus,
    automaticDiscount: auto.kind,
    automaticDiscountKurus,
    promoDiscountKurus,
    discountKurus: automaticDiscountKurus + promoDiscountKurus,
    serviceFeeKurus,
    vatKurus,
    totalKurus: netKurus + serviceFeeKurus + vatKurus,
  };
}
