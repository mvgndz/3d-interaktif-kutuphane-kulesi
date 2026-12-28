import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/feedback";
import { formatDateTime } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import type { listOrders } from "@/modules/admin/queries";
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES, PAYMENT_METHOD_LABELS } from "@/modules/orders/status";
import { DataTable } from "./ui";

type Row = Awaited<ReturnType<typeof listOrders>>["rows"][number];

export function OrderTable({ rows }: { rows: Row[] }) {
  return (
    <DataTable
      caption="Siparişler"
      empty="Bu ölçütlere uyan sipariş yok."
      rows={rows}
      columns={[
        { label: "Sipariş", className: "whitespace-nowrap", cell: (row) => <span className="flex items-center gap-2"><Link href={`/yonetim/siparisler/${row.number}`} className="link font-semibold">{row.number}</Link>{row.attentionNote && <TriangleAlert role="img" aria-label="İnceleme bekliyor" className="size-4.5 text-wine" />}</span> },
        { label: "Müşteri", cell: (row) => <><span className="block">{row.shipFullName}</span><span className="block text-sm text-muted">{row.contactEmail}</span></> },
        { label: "Tarih", className: "whitespace-nowrap", cell: (row) => formatDateTime(row.createdAt) },
        { label: "Durum", cell: (row) => <Badge tone={ORDER_STATUS_TONES[row.status]}>{ORDER_STATUS_LABELS[row.status]}</Badge> },
        { label: "Ödeme", className: "whitespace-nowrap", cell: (row) => PAYMENT_METHOD_LABELS[row.paymentMethod] },
        { label: "Toplam", align: "right", cell: (row) => formatPrice(row.total) },
      ]}
    />
  );
}
