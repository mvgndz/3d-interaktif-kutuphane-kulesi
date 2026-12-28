import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TotalsList } from "@/components/cart/totals";
import { OrderProgress } from "@/components/orders/order-progress";
import { PaymentPanel } from "@/components/orders/payment-panel";
import { Alert, Badge } from "@/components/ui/feedback";
import { formatDateTime } from "@/lib/dates";
import { isMailConfigured } from "@/lib/env";
import { formatPrice } from "@/lib/money";
import { formatPhone } from "@/lib/validation";
import { requireUser } from "@/modules/auth/guards";
import { getUserOrder, type OrderDetail } from "@/modules/orders/queries";
import { orderNumberSchema } from "@/modules/orders/schemas";
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES, PAYMENT_METHOD_LABELS } from "@/modules/orders/status";
import { carrierLabel, trackingUrl } from "@/modules/shipping/carriers";

type Props = PageProps<"/hesabim/siparisler/[number]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Sipariş ${(await params).number}` };
}

/** Adresteki `durum` yalnızca metni seçer. Ödeme sonucu her zaman veritabanındaki durumdan okunur. */
function ResultNotice({ order, notice }: { order: OrderDetail; notice?: string }) {
  if (order.status === "PAID" && notice) return <Alert tone="success" className="mb-8" title="Teşekkürler, ödemenizi aldık">{isMailConfigured() && `Onayı ${order.contactEmail} adresine gönderdik. `}Kitaplarınızı hazırlamaya başlıyoruz; aşamaları bu sayfadan izleyebilirsiniz.</Alert>;
  if (order.status !== "PENDING_PAYMENT") return null;
  if (order.payments.some((payment) => payment.errorCode === "MISMATCH")) return <Alert tone="warning" className="mb-8" title="Ödemenizi inceliyoruz">Ödeme bilgileri siparişle eşleşmedi. Yeniden ödeme yapmayın; ekibimiz inceleyip size yazacak.</Alert>;
  if (notice === "odeme-acilamadi") return <Alert tone="danger" className="mb-8" title="Ödeme sayfası açılamadı">Siparişiniz kayıtlı ve kitaplarınız ayrıldı. Aşağıdan yeniden deneyebilirsiniz.</Alert>;
  if (notice === "dogrulanamadi") return <Alert tone="warning" className="mb-8" title="Ödeme sonucu henüz alınamadı">iyzico’ya ulaşamadık. Kartınızdan çekim yapıldıysa sonuç birkaç dakika içinde buraya yansır; hemen yeniden ödemeyin.</Alert>;
  if (notice === "odeme-basarisiz") {
    const reason = order.payments.find((payment) => payment.status === "FAILED")?.errorMessage;
    return <Alert tone="danger" className="mb-8" title="Ödeme tamamlanmadı">{reason ? `Bankanın yanıtı: ${reason}. ` : ""}Kartınızdan çekim yapılmadı. Yeniden deneyebilirsiniz.</Alert>;
  }
  if (notice === "alindi" && order.paymentMethod === "BANK_TRANSFER") return <Alert tone="success" className="mb-8" title="Siparişiniz alındı">{isMailConfigured() && `Havale bilgilerini ${order.contactEmail} adresine de gönderdik. `}Kitaplarınızı sizin için ayırdık.</Alert>;
  return null;
}

function Items({ order }: { order: OrderDetail }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {order.items.map((item) => (
        <li key={item.id} className="flex items-center gap-4 py-4">
          <span className="book-cover w-14 shrink-0" style={{ backgroundColor: item.book?.coverColor }}>{item.coverImage && <Image src={item.coverImage} alt="" width={112} height={168} className="aspect-2/3 object-cover" />}</span>
          <span className="min-w-0 grow">
            {item.book?.isActive ? <Link href={`/kitap/${item.book.slug}`} className="font-serif font-semibold hover:text-brand">{item.title}</Link> : <span className="font-serif font-semibold">{item.title}</span>}
            <span className="block text-sm text-muted">{item.authorName}</span>
            <span className="block text-sm">{item.quantity} × {formatPrice(item.unitPrice)}</span>
          </span>
          <span className="font-semibold tabular-nums">{formatPrice(item.unitPrice * item.quantity)}</span>
        </li>
      ))}
    </ul>
  );
}

function ShipmentInfo({ shipment }: { shipment: OrderDetail["shipment"] }) {
  if (!shipment?.trackingNumber) return null;
  const url = trackingUrl(shipment.carrier, shipment.trackingNumber);
  return (
    <div>
      <h2 className="mb-2 text-lg">Kargo</h2>
      <p>{carrierLabel(shipment.carrier)}<br />Takip no: <b className="break-all">{shipment.trackingNumber}</b></p>
      {url && <a href={url} target="_blank" rel="noopener noreferrer" className="link inline-flex min-h-11 items-center">Kargoyu takip et</a>}
    </div>
  );
}

export default async function OrderPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const number = orderNumberSchema.safeParse((await params).number);
  const order = number.success ? await getUserOrder(user.id, number.data) : null;
  if (!order) notFound();
  const { durum } = await searchParams;
  const refunded = order.payments.flatMap((payment) => payment.refunds).filter((refund) => refund.status === "SUCCEEDED").reduce((sum, refund) => sum + refund.amount, 0);
  return (
    <>
      <div className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-3xl sm:text-4xl">{order.number}</h1>
        <Badge tone={ORDER_STATUS_TONES[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>
        <p className="w-full text-muted">{formatDateTime(order.createdAt)}</p>
      </div>
      <ResultNotice order={order} notice={typeof durum === "string" ? durum : undefined} />
      {order.status === "PENDING_PAYMENT" && <PaymentPanel order={order} />}
      {refunded > 0 && <Alert className="mb-8">{formatPrice(refunded)} iade edildi. Kartınıza yansıması bankanıza göre birkaç gün sürebilir.</Alert>}
      <OrderProgress status={order.status} />
      <div className="grid gap-10 xl:grid-cols-[1fr_18rem]">
        <div>
          <h2 className="sr-only">Ürünler</h2>
          <Items order={order} />
        </div>
        <div className="space-y-8">
          <div><h2 className="mb-3 text-lg">Tutar</h2><TotalsList {...order} /><p className="mt-3 text-sm text-muted">{PAYMENT_METHOD_LABELS[order.paymentMethod]}</p></div>
          <ShipmentInfo shipment={order.shipment} />
          <div>
            <h2 className="mb-2 text-lg">Teslimat adresi</h2>
            <address className="leading-relaxed not-italic">{order.shipFullName}<br />{order.shipLine}<br />{order.shipDistrict} / {order.shipCity} {order.shipPostalCode}<br />{formatPhone(order.shipPhone)}</address>
          </div>
        </div>
      </div>
    </>
  );
}
