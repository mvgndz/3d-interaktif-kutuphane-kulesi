import { formatPrice } from "@/lib/money";
import type { SalesRow } from "@/modules/admin/stats";

/** Yatay çubuklu sıralama: ad, adet ve ciro metin olarak da yazılıdır. */
export function BarList({ rows, measure }: { rows: SalesRow[]; measure: "units" | "revenue" }) {
  if (rows.length === 0) return <p className="text-muted">Bu aralıkta satış yok.</p>;
  const max = Math.max(...rows.map((row) => row[measure]));
  return (
    <ol className="space-y-3.5">
      {rows.map((row, index) => (
        <li key={index}>
          <div className="flex items-baseline justify-between gap-4 text-[0.95rem]"><span className="min-w-0 truncate">{row.label}</span><span className="shrink-0 tabular-nums"><b>{measure === "units" ? `${row.units} adet` : formatPrice(row.revenue)}</b> <span className="text-sm text-muted">{measure === "units" ? formatPrice(row.revenue) : `${row.units} adet`}</span></span></div>
          <div aria-hidden className="mt-1.5 h-2 rounded-r bg-[#a8621b]" style={{ width: `${Math.max(1, (row[measure] / max) * 100)}%` }} />
        </li>
      ))}
    </ol>
  );
}
