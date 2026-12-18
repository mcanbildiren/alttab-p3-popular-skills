export type PromoKind = "PERCENT" | "FIXED";

export type PromoInput = {
  code: string;
  kind: PromoKind;
  value: number;
  minQuantity: number;
  maxUses: number | null;
  usedCount: number;
  expiresAt: Date | null;
};

export type PriceInput = {
  unitPriceKurus: number;
  quantity: number;
  sessionStartsAt: Date;
  now?: Date;
  promo?: PromoInput | null;
};

export type AutomaticDiscount = "EARLY_BIRD" | "GROUP" | "NONE";

export type PriceBreakdown = {
  subtotalKurus: number;
  automaticDiscount: AutomaticDiscount;
  automaticDiscountKurus: number;
  promoDiscountKurus: number;
  discountKurus: number;
  serviceFeeKurus: number;
  vatKurus: number;
  totalKurus: number;
};
