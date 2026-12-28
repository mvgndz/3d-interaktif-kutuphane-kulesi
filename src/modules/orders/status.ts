import type { OrderStatus, PaymentMethod, PaymentStatus, RefundStatus, ShipmentStatus } from "@/generated/prisma/enums";

/** İzin verilen geçişler. Listede olmayan her değişiklik reddedilir. */
const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_PAYMENT: ["PAID", "CANCELLED"],
  PAID: ["PREPARING", "REFUNDED"],
  PREPARING: ["SHIPPED", "REFUNDED"],
  SHIPPED: ["DELIVERED", "REFUNDED"],
  DELIVERED: ["REFUNDED"],
  // İptalden sonra gelen ödeme: stok varsa sipariş canlanır, yoksa iade edilir.
  CANCELLED: ["PAID", "REFUNDED"],
  REFUNDED: [],
};

export const canTransition = (from: OrderStatus, to: OrderStatus) => TRANSITIONS[from].includes(to);

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Ödeme bekleniyor",
  PAID: "Ödeme alındı",
  PREPARING: "Hazırlanıyor",
  SHIPPED: "Kargoda",
  DELIVERED: "Teslim edildi",
  CANCELLED: "İptal edildi",
  REFUNDED: "İade edildi",
};

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";
export const ORDER_STATUS_TONES: Record<OrderStatus, Tone> = {
  PENDING_PAYMENT: "warning",
  PAID: "info",
  PREPARING: "info",
  SHIPPED: "info",
  DELIVERED: "success",
  CANCELLED: "danger",
  REFUNDED: "neutral",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = { CARD: "Banka/kredi kartı", BANK_TRANSFER: "Havale / EFT" };
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  INITIATED: "Başlatıldı", PENDING: "Onay bekliyor", SUCCEEDED: "Başarılı", FAILED: "Başarısız", PARTIALLY_REFUNDED: "Kısmen iade edildi", REFUNDED: "İade edildi",
};
export const REFUND_STATUS_LABELS: Record<RefundStatus, string> = { PENDING: "Sonucu belirsiz", SUCCEEDED: "Yapıldı", FAILED: "Başarısız" };
export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  PREPARING: "Hazırlanıyor", SHIPPED: "Kargoya verildi", IN_TRANSIT: "Dağıtımda", DELIVERED: "Teslim edildi", RETURNED: "Geri döndü",
};

/** Ödenmiş ve iade edilmemiş siparişler: gelir ve satış raporlarının ölçütü. */
export const REVENUE_STATUSES: OrderStatus[] = ["PAID", "PREPARING", "SHIPPED", "DELIVERED"];
