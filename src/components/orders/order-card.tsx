import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/feedback";
import { formatDate } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import type { listUserOrders } from "@/modules/orders/queries";
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES } from "@/modules/orders/status";

type Order = Awaited<ReturnType<typeof listUserOrders>>["orders"][number];

export function OrderCard({ order }: { order: Order }) {
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <Link href={`/hesabim/siparisler/${order.number}`} className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-line bg-surface p-5 hover:border-brand">
      <span className="flex -space-x-6">
        {order.items.slice(0, 3).map((item) => item.coverImage && <span key={item.id} className="book-cover w-12"><Image src={item.coverImage} alt="" width={96} height={144} className="aspect-2/3 object-cover" /></span>)}
      </span>
      <span className="min-w-40 grow">
        <span className="block font-semibold">{order.number}</span>
        <span className="block text-sm text-muted">{formatDate(order.createdAt)}, {count} ürün</span>
      </span>
      <Badge tone={ORDER_STATUS_TONES[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>
      <span className="font-semibold tabular-nums">{formatPrice(order.total)}</span>
    </Link>
  );
}
