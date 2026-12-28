import { formatPrice } from "@/lib/money";

type TotalsProps = { subtotal: number; discountTotal: number; shippingFee: number; total: number; couponCode?: string | null };

export function TotalsList({ subtotal, discountTotal, shippingFee, total, couponCode }: TotalsProps) {
  const row = "flex justify-between gap-4";
  return (
    <dl className="space-y-2.5 tabular-nums">
      <div className={row}><dt>Ara toplam</dt><dd>{formatPrice(subtotal)}</dd></div>
      {discountTotal > 0 && <div className={`${row} text-sage`}><dt>İndirim{couponCode && ` (${couponCode})`}</dt><dd>-{formatPrice(discountTotal)}</dd></div>}
      <div className={row}><dt>Kargo</dt><dd>{shippingFee === 0 ? "Ücretsiz" : formatPrice(shippingFee)}</dd></div>
      <div className={`${row} border-t border-line-strong/40 pt-3 text-lg font-semibold`}><dt>Toplam</dt><dd>{formatPrice(total)}</dd></div>
    </dl>
  );
}
