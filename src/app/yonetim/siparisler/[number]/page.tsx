import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CancelByStaff, OrderStep, RefundForm, ResolveRefund, ShipForm } from "@/components/admin/order-forms";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { TotalsList } from "@/components/cart/totals";
import { Alert, Badge } from "@/components/ui/feedback";
import { formatDateTime } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import { formatPhone } from "@/lib/validation";
import { requirePermission } from "@/modules/auth/guards";
import { hasPermission } from "@/modules/auth/permissions";
import { getOrderForAdmin, type AdminOrderDetail } from "@/modules/orders/queries";
import { orderNumberSchema } from "@/modules/orders/schemas";
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS, REFUND_STATUS_LABELS } from "@/modules/orders/status";
import { carrierLabel, trackingUrl } from "@/modules/shipping/carriers";

export async function generateMetadata({ params }: PageProps<"/yonetim/siparisler/[number]">): Promise<Metadata> {
  return { title: `Sipariş ${(await params).number}` };
}

/** Siparişin durumuna göre sıradaki iş; geçersiz adımlar sunucuda da reddedilir. */
function NextStep({ order, canConfirmPayment }: { order: AdminOrderDetail; canConfirmPayment: boolean }) {
  if (order.status === "PENDING_PAYMENT") {
    return (
      <Panel title="Ödeme bekleniyor">
        <p className="mb-4 text-muted">Son ödeme zamanı {formatDateTime(order.expiresAt)}. Bu ana kadar ödenmezse sipariş kendiliğinden iptal olur.</p>
        {order.paymentMethod === "BANK_TRANSFER" && (canConfirmPayment ? <OrderStep orderId={order.id} step="confirmTransfer" /> : <p>Havaleyi yalnızca yönetici onaylayabilir.</p>)}
        <details className="mt-5"><summary className="inline-flex min-h-11 items-center font-semibold text-wine">Siparişi iptal et</summary><div className="mt-3 max-w-md"><CancelByStaff orderId={order.id} /></div></details>
      </Panel>
    );
  }
  if (order.status === "PAID") return <Panel title="Sıradaki iş"><OrderStep orderId={order.id} step="prepare" /></Panel>;
  if (order.status === "PREPARING") return <Panel title="Kargoya ver"><ShipForm orderId={order.id} shipment={null} /></Panel>;
  if (order.status === "SHIPPED") return <Panel title="Kargo"><OrderStep orderId={order.id} step="deliver" /><details className="mt-5"><summary className="inline-flex min-h-11 items-center font-semibold text-brand">Takip bilgisini düzelt</summary><div className="mt-3"><ShipForm orderId={order.id} shipment={order.shipment} /></div></details></Panel>;
  return null;
}

function Payments({ order, canRefund }: { order: AdminOrderDetail; canRefund: boolean }) {
  return (
    <Panel title="Ödemeler">
      {order.payments.length === 0 && <p className="text-muted">Ödeme denemesi yok.</p>}
      <ul className="space-y-6">
        {order.payments.map((payment) => {
          const reserved = payment.refunds.filter((refund) => refund.status !== "FAILED").reduce((sum, refund) => sum + refund.amount, 0);
          const refundable = payment.confirmedAt ? payment.amount - reserved : 0;
          return (
            <li key={payment.id}>
              <p className="flex flex-wrap items-baseline justify-between gap-x-4"><b>{payment.provider === "IYZICO" ? "iyzico" : "Havale / EFT"}: {PAYMENT_STATUS_LABELS[payment.status]}</b><span className="tabular-nums">{formatPrice(payment.amount)}</span></p>
              <p className="text-sm text-muted">{formatDateTime(payment.createdAt)}{payment.providerPaymentId && `, işlem no ${payment.providerPaymentId}`}{payment.cardLastFour && `, kart •••• ${payment.cardLastFour}`}</p>
              {payment.errorMessage && <p className="text-sm text-wine">{payment.errorMessage}</p>}
              {payment.refunds.map((refund) => (
                <div key={refund.id} className="mt-3 border-l-2 border-line-strong/40 pl-4 text-[0.95rem]">
                  <p>{formatPrice(refund.amount)} iade, <b>{REFUND_STATUS_LABELS[refund.status]}</b>: {refund.reason}</p>
                  <p className="text-sm text-muted">{formatDateTime(refund.createdAt)}{refund.errorMessage && `. ${refund.errorMessage}`}</p>
                  {refund.status === "PENDING" && canRefund && <ResolveRefund refundId={refund.id} />}
                </div>
              ))}
              {canRefund && refundable > 0 && <details className="mt-3"><summary className="inline-flex min-h-11 items-center font-semibold text-brand">İade yap</summary><div className="mt-3"><RefundForm key={refundable} orderId={order.id} paymentId={payment.id} refundable={refundable} isManual={payment.provider === "BANK_TRANSFER"} /></div></details>}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function History({ events }: { events: AdminOrderDetail["events"] }) {
  return (
    <Panel title="Geçmiş">
      <ol className="space-y-4">
        {events.toReversed().map((event) => (
          <li key={event.id} className="border-l-2 border-gold pl-4">
            {event.fromStatus !== event.toStatus && <p className="font-semibold">{ORDER_STATUS_LABELS[event.toStatus]}</p>}
            {event.note && <p className="text-[0.95rem]">{event.note}</p>}
            <p className="text-sm text-muted">{formatDateTime(event.createdAt)}{event.actor && `, ${event.actor.firstName} ${event.actor.lastName}`}</p>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

export default async function AdminOrderPage({ params }: PageProps<"/yonetim/siparisler/[number]">) {
  const user = await requirePermission("orders:manage");
  const number = orderNumberSchema.safeParse((await params).number);
  const order = number.success ? await getOrderForAdmin(number.data) : null;
  if (!order) notFound();
  const canManagePayments = hasPermission(user.role, "payments:manage");
  const tracking = trackingUrl(order.shipment?.carrier ?? null, order.shipment?.trackingNumber ?? null);
  return (
    <>
      <AdminHeader title={order.number} action={<Badge tone={ORDER_STATUS_TONES[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>}>{formatDateTime(order.createdAt)}, {PAYMENT_METHOD_LABELS[order.paymentMethod]}</AdminHeader>
      {order.attentionNote && <Alert tone="danger" title="İnceleme gerekiyor" className="mb-6"><p className="mb-4">{order.attentionNote}</p><OrderStep orderId={order.id} step="clearAttention" variant="outline" /></Alert>}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <NextStep order={order} canConfirmPayment={canManagePayments} />
          <Panel title="Kitaplar">
            <ul className="mb-5 divide-y divide-line border-y border-line">
              {order.items.map((item) => <li key={item.id} className="flex justify-between gap-4 py-3"><span>{item.quantity} × <b>{item.title}</b><span className="block text-sm text-muted">{item.authorName}{item.isbn && `, ISBN ${item.isbn}`}</span></span><span className="tabular-nums">{formatPrice(item.quantity * item.unitPrice)}</span></li>)}
            </ul>
            <div className="ml-auto max-w-xs"><TotalsList {...order} /></div>
          </Panel>
          <Payments order={order} canRefund={canManagePayments} />
        </div>
        <div className="space-y-6">
          <Panel title="Teslimat">
            <address className="leading-relaxed not-italic">{order.shipFullName}<br />{order.shipLine}<br />{order.shipDistrict} / {order.shipCity} {order.shipPostalCode}<br /><a href={`tel:${order.shipPhone}`} className="link">{formatPhone(order.shipPhone)}</a></address>
            {order.shipment?.trackingNumber && <p className="mt-4">{carrierLabel(order.shipment.carrier)}, <b className="break-all">{order.shipment.trackingNumber}</b>{tracking && <><br /><a href={tracking} target="_blank" rel="noopener noreferrer" className="link">Takip sayfası</a></>}</p>}
            {order.customerNote && <p className="mt-4 border-t border-line pt-4"><b>Müşteri notu:</b> {order.customerNote}</p>}
          </Panel>
          <Panel title="Müşteri">{hasPermission(user.role, "users:manage") ? <Link href={`/yonetim/kullanicilar?q=${encodeURIComponent(order.user.email)}`} className="link">{order.user.firstName} {order.user.lastName}</Link> : <span>{order.user.firstName} {order.user.lastName}</span>}<p className="break-all">{order.contactEmail}</p></Panel>
          <History events={order.events} />
        </div>
      </div>
    </>
  );
}
