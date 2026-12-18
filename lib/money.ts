/** Kuruş cinsinden tutarı "1.234,56 ₺" biçiminde gösterir. */
export function formatKurus(kurus: number): string {
  const tl = kurus / 100;
  return (
    tl.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺"
  );
}
