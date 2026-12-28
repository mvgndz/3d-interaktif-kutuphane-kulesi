const formatter = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", minimumFractionDigits: 2 });
const compactFormatter = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });

/** 12950 → "₺129,50" */
export const formatPrice = (kurus: number) => formatter.format(kurus / 100);

/** Tam lira: 1295000 → "₺12.950" */
export const formatPriceRounded = (kurus: number) => compactFormatter.format(kurus / 100);

/** 12950 → "129.50" (dış servisler ve yapısal veri için) */
export const toDecimalString = (kurus: number) => (kurus / 100).toFixed(2);

/** "129,50", "129.5", "1.299,90" veya "₺129" girdisini kuruşa çevirir; geçersizse null döner. */
export function parsePrice(input: string): number | null {
  const cleaned = input.replace(/[₺\s]|TL/gi, "");
  const normalized = cleaned.includes(",") ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned;
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole = "0", fraction = ""] = normalized.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/** Form alanlarında düzenlenebilir biçim: 12950 → "129,50" */
export const toPriceInput = (kurus: number | null | undefined) =>
  kurus === null || kurus === undefined ? "" : (kurus / 100).toFixed(2).replace(".", ",");

export function discountPercent(price: number, listPrice: number | null): number | null {
  if (!listPrice || listPrice <= price) return null;
  return Math.round(((listPrice - price) / listPrice) * 100);
}
