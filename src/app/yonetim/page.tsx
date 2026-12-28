import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { OrderTable } from "@/components/admin/order-table";
import { SalesChart } from "@/components/admin/sales-chart";
import { AdminHeader, Panel, StatTile } from "@/components/admin/ui";
import { formatPrice } from "@/lib/money";
import { listOrders } from "@/modules/admin/queries";
import { getAttention, getSalesByDay, getSalesTotals, lastDays, previousRange } from "@/modules/admin/stats";
import { requirePermission } from "@/modules/auth/guards";
import { hasPermission } from "@/modules/auth/permissions";

function compare(current: number, previous: number) {
  if (previous === 0) return null;
  const change = Math.round(((current - previous) / previous) * 100);
  if (change === 0) return { text: "Önceki 30 günle aynı", isGood: true };
  return { text: `Önceki 30 güne göre %${Math.abs(change)} ${change > 0 ? "arttı" : "azaldı"}`, isGood: change > 0 };
}

async function SalesOverview() {
  const month = lastDays(30);
  const [today, current, previous, days] = await Promise.all([getSalesTotals(lastDays(1)), getSalesTotals(month), getSalesTotals(previousRange(month)), getSalesByDay(month)]);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Bugünkü net satış" value={formatPrice(today.revenue)} />
        <StatTile label="Son 30 gün net satış" value={formatPrice(current.revenue)} delta={compare(current.revenue, previous.revenue)} />
        <StatTile label="Son 30 gün sipariş" value={current.orders.toLocaleString("tr-TR")} delta={compare(current.orders, previous.orders)} />
        <StatTile label="Ortalama sepet" value={formatPrice(current.average)} delta={compare(current.average, previous.average)} />
      </div>
      <Panel title="Günlük net satış, son 30 gün" className="mt-6" action={<Link href="/yonetim/raporlar" className="link text-sm">Satış raporu</Link>}>
        {current.orders === 0 ? <p className="text-muted">Son 30 günde ödenmiş sipariş yok.</p> : <SalesChart points={days} unit="day" />}
      </Panel>
    </>
  );
}

export default async function DashboardPage() {
  const user = await requirePermission("dashboard:view");
  const [attention, recent] = await Promise.all([getAttention(), listOrders({ page: 1 })]);
  const tasks = [
    { count: attention.flagged, label: "sipariş inceleme bekliyor", href: "/yonetim/siparisler?durum=UYARI" },
    { count: attention.unclearRefunds, label: "iadenin sonucu belirsiz", href: "/yonetim/siparisler?durum=IADE" },
    { count: attention.toPrepare, label: "sipariş hazırlanacak", href: "/yonetim/siparisler?durum=PAID" },
    { count: attention.toShip, label: "sipariş kargoya verilecek", href: "/yonetim/siparisler?durum=PREPARING" },
    { count: attention.awaitingTransfer, label: "sipariş havale bekliyor", href: "/yonetim/siparisler?durum=PENDING_PAYMENT" },
    { count: attention.lowStock, label: "kitabın stoğu azaldı", href: "/yonetim/stok?durum=azalan" },
    { count: attention.pendingReviews, label: "yorum onay bekliyor", href: "/yonetim/yorumlar" },
  ].filter((task) => task.count > 0);
  return (
    <>
      <AdminHeader title="Genel bakış" />
      <Panel title="Yapılacaklar" className="mb-6">
        {tasks.length === 0 ? <p className="text-muted">Bekleyen iş yok.</p> : (
          <ul className="grid gap-x-10 sm:grid-cols-2">
            {tasks.map((task) => <li key={task.label} className="border-b border-line"><Link href={task.href} className="group flex min-h-12 items-center gap-3 hover:text-brand"><b className="min-w-7 text-lg tabular-nums">{task.count}</b>{task.label}<ArrowRight aria-hidden className="ml-auto size-4 text-brand" /></Link></li>)}
          </ul>
        )}
      </Panel>
      {hasPermission(user.role, "reports:view") && <SalesOverview />}
      <h2 className="mt-10 mb-4 text-xl">Son siparişler</h2>
      <OrderTable rows={recent.rows.slice(0, 8)} />
    </>
  );
}
