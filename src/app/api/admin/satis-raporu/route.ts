import { handleApi } from "@/lib/api";
import { toCsv } from "@/lib/csv";
import { toIstanbulDay } from "@/lib/dates";
import { recordAudit } from "@/modules/admin/audit";
import { parseRange } from "@/modules/admin/range";
import { getSalesExport } from "@/modules/admin/stats";
import { assertPermission } from "@/modules/auth/guards";
import { ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS } from "@/modules/orders/status";
import type { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";

const lira = (kurus: number) => (kurus / 100).toFixed(2).replace(".", ",");

export function GET(request: Request) {
  return handleApi("sales-export", async () => {
    const admin = await assertPermission("reports:view");
    const range = parseRange(Object.fromEntries(new URL(request.url).searchParams));
    const rows = await getSalesExport(range);
    const csv = toCsv(
      ["Sipariş", "Ödeme günü", "Ödeme yöntemi", "Durum", "Adet", "Ara toplam", "İndirim", "Kargo", "Toplam", "Net tahsilat"],
      rows.map((row) => [row.number, toIstanbulDay(row.paidAt), PAYMENT_METHOD_LABELS[row.method as PaymentMethod], ORDER_STATUS_LABELS[row.status as OrderStatus], row.units, lira(row.subtotal), lira(row.discount), lira(row.shipping), lira(row.total), lira(row.net)]),
    );
    await recordAudit({ actorId: admin.id, action: "rapor.indir", entity: "Report", details: { from: range.from, to: range.to, rows: rows.length } });
    return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="masterstore-satis-${range.from}_${range.to}.csv"`, "Cache-Control": "no-store" } });
  });
}
