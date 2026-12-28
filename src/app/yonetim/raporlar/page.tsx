import { Download } from "lucide-react";
import type { Metadata } from "next";
import { BarList } from "@/components/admin/bar-list";
import { RangeFilter } from "@/components/admin/range-filter";
import { SalesChart } from "@/components/admin/sales-chart";
import { AdminHeader, Panel, StatTile } from "@/components/admin/ui";
import { buttonClass } from "@/components/ui/button";
import { formatDate, istanbulDayStart } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import { parseRange } from "@/modules/admin/range";
import { getSalesByCategory, getSalesByDay, getSalesTotals, getTopBooks, groupForChart } from "@/modules/admin/stats";
import { requirePermission } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Satış raporu" };

export default async function ReportsPage({ searchParams }: PageProps<"/yonetim/raporlar">) {
  await requirePermission("reports:view");
  const range = parseRange(await searchParams);
  const [totals, days, books, categories] = await Promise.all([getSalesTotals(range), getSalesByDay(range), getTopBooks(range), getSalesByCategory(range)]);
  const chart = groupForChart(days);
  return (
    <>
      <AdminHeader title="Satış raporu" action={<a href={`/api/admin/satis-raporu?bas=${range.from}&bitis=${range.to}`} download className={buttonClass({ variant: "outline" })}><Download aria-hidden className="size-5" />CSV indir</a>}>
        {formatDate(istanbulDayStart(range.from))} ile {formatDate(istanbulDayStart(range.to))} arası
      </AdminHeader>
      <RangeFilter basePath="/yonetim/raporlar" range={range} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Net satış" value={formatPrice(totals.revenue)} />
        <StatTile label="Sipariş" value={totals.orders.toLocaleString("tr-TR")} />
        <StatTile label="Satılan kitap" value={totals.units.toLocaleString("tr-TR")} />
        <StatTile label="Ortalama sepet" value={formatPrice(totals.average)} />
      </div>
      <Panel title={chart.unit === "week" ? "Haftalık net satış" : "Günlük net satış"} className="mt-6">{totals.orders === 0 ? <p className="text-muted">Bu aralıkta ödenmiş sipariş yok.</p> : <SalesChart {...chart} />}</Panel>
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <Panel title="En çok satan kitaplar"><BarList rows={books} measure="units" /></Panel>
        <Panel title="Ana kategoriye göre satış"><BarList rows={categories} measure="revenue" /></Panel>
      </div>
      <p className="mt-6 max-w-prose text-sm text-muted">Net satış, ödemesi doğrulanan siparişlerin kargo dâhil tahsilatından iadelerin düşülmesidir. Kitap ve kategori tutarları kupon ve kargo öncesi satır toplamlarıdır.</p>
    </>
  );
}
