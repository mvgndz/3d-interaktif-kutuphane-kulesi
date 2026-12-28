import type { Order, OrderItem, Payment, User } from "@/generated/prisma/client";
import { iyzicoPrice, type RetrieveResponse } from "./client";

type BasketLine = { id: string; name: string; amount: number };

/**
 * İndirimi satırlara orantılı dağıtır; satır toplamı her zaman sipariş toplamına eşittir. Pay,
 * birikimli tutardan hesaplanır: yuvarlama artığı son satıra yığılıp satırı eksiye düşüremez.
 */
export function allocateBasket(order: Pick<Order, "subtotal" | "discountTotal" | "shippingFee">, items: Pick<OrderItem, "id" | "title" | "unitPrice" | "quantity">[]): BasketLine[] {
  let cumulative = 0;
  let allocated = 0;
  const lines = items.map((item): BasketLine => {
    const gross = item.unitPrice * item.quantity;
    cumulative += gross;
    const share = Math.floor((order.discountTotal * cumulative) / order.subtotal) - allocated;
    allocated += share;
    return { id: item.id, name: item.quantity > 1 ? `${item.title} × ${item.quantity}` : item.title, amount: gross - share };
  });
  if (order.shippingFee > 0) lines.push({ id: "KARGO", name: "Kargo", amount: order.shippingFee });
  return lines.filter((line) => line.amount > 0); // iyzico sıfır tutarlı satır kabul etmez.
}

export function buildInitializePayload(input: {
  order: Order & { items: OrderItem[] };
  user: Pick<User, "id" | "firstName" | "lastName" | "email">;
  payment: Pick<Payment, "id">;
  callbackUrl: string;
  ip: string;
}): Record<string, unknown> {
  const { order, user } = input;
  const address = { contactName: order.shipFullName, city: order.shipCity, country: "Turkey", address: `${order.shipLine} ${order.shipDistrict}`, zipCode: order.shipPostalCode ?? undefined };
  return {
    locale: "tr",
    conversationId: input.payment.id,
    price: iyzicoPrice(order.total),
    basketId: order.number,
    paymentGroup: "PRODUCT",
    buyer: {
      id: user.id,
      name: user.firstName,
      surname: user.lastName,
      // Mağaza T.C. kimlik numarası toplamaz. Alan iyzico'da zorunludur; toplanmadığında bu değer gönderilir.
      identityNumber: "11111111111",
      email: user.email,
      gsmNumber: order.shipPhone,
      registrationAddress: address.address,
      city: order.shipCity,
      country: "Turkey",
      zipCode: order.shipPostalCode ?? undefined,
      ip: input.ip,
    },
    shippingAddress: address,
    billingAddress: address,
    basketItems: allocateBasket(order, order.items).map((line) => ({ id: line.id, name: line.name.slice(0, 200), category1: "Kitap", itemType: "PHYSICAL", price: iyzicoPrice(line.amount) })),
    callbackUrl: input.callbackUrl,
    currency: "TRY",
    paidPrice: iyzicoPrice(order.total),
    enabledInstallments: [1], // Tek çekim: çekilen tutar sipariş toplamına birebir eşit olmalıdır.
  };
}

export type PaymentOutcome =
  | { kind: "paid"; providerPaymentId: string; cardAssociation: string | null; cardLastFour: string | null }
  | { kind: "pending"; reason: string }
  | { kind: "failed"; code: string | null; message: string }
  | { kind: "mismatch"; reason: string };

const toKurus = (value: unknown) => Math.round(Number(value) * 100);

/** iyzico'nun sunucudan sunucuya yanıtını yorumlar. "paid" için tüm denetimler geçmelidir. */
export function interpretResult(expected: { paymentId: string; amount: number; orderNumber: string; token: string }, result: RetrieveResponse): PaymentOutcome {
  if (result.status !== "success") {
    return { kind: "failed", code: result.errorCode ?? null, message: result.errorMessage ?? "Ödeme tamamlanmadı." };
  }
  if (result.paymentStatus === "FAILURE") {
    return { kind: "failed", code: result.errorCode ?? null, message: result.errorMessage ?? "Bankanız ödemeyi onaylamadı." };
  }
  if (result.paymentStatus !== "SUCCESS") return { kind: "pending", reason: result.paymentStatus ?? "bilinmiyor" };
  if (result.token !== expected.token || result.conversationId !== expected.paymentId || result.basketId !== expected.orderNumber) {
    return { kind: "mismatch", reason: "Ödeme başka bir siparişe ait." };
  }
  if (result.currency !== "TRY" || toKurus(result.price) !== expected.amount || toKurus(result.paidPrice) !== expected.amount) {
    return { kind: "mismatch", reason: `Tutar uyuşmuyor: beklenen ${expected.amount}, gelen ${toKurus(result.paidPrice)} ${result.currency}` };
  }
  if (result.fraudStatus === -1) return { kind: "failed", code: "FRAUD", message: "Ödeme güvenlik denetiminden geçmedi." };
  if (result.fraudStatus !== 1) return { kind: "pending", reason: "Ödeme güvenlik incelemesinde." };
  if (!result.paymentId) return { kind: "mismatch", reason: "Ödeme numarası eksik." };
  return { kind: "paid", providerPaymentId: result.paymentId, cardAssociation: result.cardAssociation ?? null, cardLastFour: result.lastFourDigits ?? null };
}
