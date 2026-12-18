/**
 * Sahte ödeme sağlayıcısı. Gerçek ağ çağrısı yapmaz.
 * - "0002" ile biten kart numaraları reddedilir.
 * - Diğer tüm 16 haneli numaralar onaylanır.
 */

// Sağlayıcıya özgü iç kayıt tipi. Modül dışında kullanılmamalı.
export type FakeProviderCharge = {
  ref: string;
  status: "captured" | "declined";
  amountKurus: number;
  last4: string;
  declineCode?: "card_declined";
  raw: { provider: "fakepay"; createdAt: string };
};

export type FakeProviderRefund = {
  ref: string;
  chargeRef: string;
  amountKurus: number;
  status: "refunded";
};

let counter = 0;
function nextRef(prefix: string) {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}`;
}

export const fakeProvider = {
  async charge(input: { cardNumber: string; amountKurus: number }): Promise<FakeProviderCharge> {
    const last4 = input.cardNumber.slice(-4);
    const declined = input.cardNumber.endsWith("0002");
    return {
      ref: nextRef("ch"),
      status: declined ? "declined" : "captured",
      amountKurus: input.amountKurus,
      last4,
      ...(declined ? { declineCode: "card_declined" as const } : {}),
      raw: { provider: "fakepay", createdAt: new Date().toISOString() },
    };
  },

  async refund(input: { chargeRef: string; amountKurus: number }): Promise<FakeProviderRefund> {
    return {
      ref: nextRef("re"),
      chargeRef: input.chargeRef,
      amountKurus: input.amountKurus,
      status: "refunded",
    };
  },
};
