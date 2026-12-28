import { Alert } from "@/components/ui/feedback";
import { formatDateTime } from "@/lib/dates";
import { getEnv, isIyzicoConfigured } from "@/lib/env";
import { formatPrice } from "@/lib/money";
import type { OrderDetail } from "@/modules/orders/queries";
import { CancelOrder, RetryPayment } from "./order-actions";

function BankInstructions({ order }: { order: OrderDetail }) {
  const env = getEnv();
  const rows = [["Banka", env.BANK_NAME], ["Alıcı", env.BANK_ACCOUNT_HOLDER], ["IBAN", env.BANK_IBAN?.replace(/(.{4})/g, "$1 ").trim()], ["Tutar", formatPrice(order.total)], ["Açıklama", order.number]];
  return (
    <>
      <p>Tutarı aşağıdaki hesaba gönderin. Açıklamaya yalnızca sipariş numarasını yazın. Ödemenizi hesabımızda gördüğümüzde siparişinizi hazırlamaya başlarız.</p>
      <dl className="mt-4 space-y-2">
        {rows.filter(([, value]) => value).map(([label, value]) => <div key={label} className="grid grid-cols-[6rem_1fr] gap-3"><dt className="text-muted">{label}</dt><dd className="font-semibold break-all">{value}</dd></div>)}
      </dl>
    </>
  );
}

/** Yalnızca ödemesi bekleyen siparişte gösterilir. */
export function PaymentPanel({ order }: { order: OrderDetail }) {
  const isUnderReview = order.payments.some((payment) => payment.provider === "IYZICO" && (payment.status === "PENDING" || payment.errorCode === "MISMATCH"));
  const isExpired = order.expiresAt <= new Date();
  return (
    <section aria-labelledby="odeme-bekliyor" className="mb-10 rounded-card border border-gold bg-[#fdf6e6] p-6">
      <h2 id="odeme-bekliyor" className="mb-3 text-xl">{isUnderReview ? "Ödemeniz inceleniyor" : "Ödemenizi bekliyoruz"}</h2>
      {isUnderReview ? (
        <p>Ödemeniz güvenlik incelemesinde. Sonuç belli olunca siparişiniz kendiliğinden güncellenir. Yeniden ödeme yapmayın.</p>
      ) : order.paymentMethod === "BANK_TRANSFER" ? (
        <BankInstructions order={order} />
      ) : (
        <p>Kitaplarınızı {formatDateTime(order.expiresAt)} saatine kadar ayırdık.</p>
      )}
      {!isUnderReview && (
        <>
          {isExpired && <Alert tone="warning" className="mt-4">Ödeme süresi doldu; sipariş kısa süre içinde kapanır. Yeni bir sipariş oluşturabilirsiniz.</Alert>}
          <div className="mt-5 flex flex-wrap items-start gap-3">
            {order.paymentMethod === "CARD" && !isExpired && isIyzicoConfigured() && <RetryPayment number={order.number} />}
            <CancelOrder number={order.number} />
          </div>
        </>
      )}
    </section>
  );
}
