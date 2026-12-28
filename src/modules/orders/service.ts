import "server-only";
import type { Order, PaymentMethod } from "@/generated/prisma/client";
import { randomCode } from "@/lib/crypto";
import { DAY, formatDateTime, fromNow, MINUTE, toIstanbulDay } from "@/lib/dates";
import { db, type Tx } from "@/lib/db";
import { getEnv, isBankTransferConfigured, isIyzicoConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { getAddress } from "@/modules/account/service";
import { loadCart } from "@/modules/cart/service";
import { changeStock } from "@/modules/catalog/service";
import { sendBankTransferInstructions, sendOrderCancelled, sendOrderConfirmation } from "@/modules/email/messages";
import { canTransition, ORDER_STATUS_LABELS } from "./status";
import type { OrderStatus } from "@/generated/prisma/enums";

/** Kart ödemesi 45 dakika, havale 3 gün bekletilir; sonra stok geri açılır. */
const PAYMENT_WINDOW: Record<PaymentMethod, number> = { CARD: 45 * MINUTE, BANK_TRANSFER: 3 * DAY };

export type CheckoutInput = {
  addressId: string;
  paymentMethod: PaymentMethod;
  note: string | null;
  idempotencyKey: string;
};

const createOrderNumber = () => `MS${toIstanbulDay(new Date()).slice(2).replaceAll("-", "")}-${randomCode(6)}`;

export function assertPaymentMethodAvailable(method: PaymentMethod) {
  const available = method === "CARD" ? isIyzicoConfigured() : isBankTransferConfigured();
  if (!available) throw new AppError("NOT_CONFIGURED", "Seçtiğiniz ödeme yöntemi şu anda kullanılamıyor.", { field: "paymentMethod" });
}

export async function lockOrder(tx: Tx, orderId: string): Promise<Order> {
  await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
  const order = await tx.order.findUnique({ where: { id: orderId } });
  if (!order) throw new AppError("NOT_FOUND", "Sipariş bulunamadı.");
  return order;
}

export async function transitionOrder(tx: Tx, order: Order, to: OrderStatus, options: { actorId?: string; note?: string; data?: Partial<Order> } = {}) {
  if (!canTransition(order.status, to)) {
    throw new AppError("CONFLICT", `Sipariş "${ORDER_STATUS_LABELS[order.status]}" durumundan "${ORDER_STATUS_LABELS[to]}" durumuna geçemez.`);
  }
  await tx.orderEvent.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: to, actorId: options.actorId, note: options.note } });
  return tx.order.update({ where: { id: order.id }, data: { ...options.data, status: to } });
}

/**
 * Sepetten sipariş oluşturur. Tek işlem içinde: sepet kilitlenir, fiyat ve kupon yeniden
 * hesaplanır, stok düşülür, sepet boşaltılır. Aynı anahtarla gelen ikinci istek var olan
 * siparişi döndürür.
 */
export async function createOrder(user: { id: string; email: string }, input: CheckoutInput): Promise<Order> {
  assertPaymentMethodAvailable(input.paymentMethod);
  const address = await getAddress(user.id, input.addressId);
  const cart = await db.cart.findUnique({ where: { userId: user.id }, select: { id: true } });

  const { order, isNew } = await db.$transaction(async (tx) => {
    if (cart) await tx.$queryRaw`SELECT "id" FROM "Cart" WHERE "id" = ${cart.id} FOR UPDATE`;
    const existing = await tx.order.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (existing) {
      if (existing.userId !== user.id) throw new AppError("CONFLICT", "Bu ödeme formu geçersiz. Sepetinizden yeniden başlayın.");
      return { order: existing, isNew: false };
    }

    const view = cart ? await loadCart(cart.id, tx) : null;
    if (!view || view.lines.length === 0) throw new AppError("VALIDATION", "Sepetiniz boş.");
    const blocked = view.lines.find((line) => line.issue);
    if (blocked) throw new AppError("OUT_OF_STOCK", `"${blocked.title}": ${blocked.issue} Lütfen sepetinizi güncelleyin.`);
    if (view.coupon?.error) throw new AppError("VALIDATION", `${view.coupon.error} Sepetten kuponu kaldırıp yeniden deneyin.`);

    const discount = view.coupon ? await tx.discount.findUniqueOrThrow({ where: { code: view.coupon.code } }) : null;
    if (discount) {
      // Koşullu artış: son kullanım hakkını iki sipariş birden alamaz.
      const claimed = await tx.$executeRaw`UPDATE "Discount" SET "usedCount" = "usedCount" + 1 WHERE "id" = ${discount.id} AND ("maxUses" IS NULL OR "usedCount" < "maxUses")`;
      if (claimed !== 1) throw new AppError("CONFLICT", "Kuponun kullanım hakkı az önce tükendi. Kuponu kaldırıp yeniden deneyin.");
    }

    const books = await tx.book.findMany({ where: { id: { in: view.lines.map((line) => line.bookId) } }, select: { id: true, isbn: true } });
    const isbnById = new Map(books.map((book) => [book.id, book.isbn]));
    const created = await tx.order.create({
      data: {
        number: createOrderNumber(),
        userId: user.id,
        paymentMethod: input.paymentMethod,
        subtotal: view.subtotal,
        discountTotal: view.discountTotal,
        shippingFee: view.shippingFee,
        total: view.total,
        discountId: discount?.id,
        couponCode: discount?.code,
        contactEmail: user.email,
        shipFullName: address.fullName,
        shipPhone: address.phone,
        shipCity: address.city,
        shipDistrict: address.district,
        shipLine: address.line,
        shipPostalCode: address.postalCode,
        customerNote: input.note,
        idempotencyKey: input.idempotencyKey,
        termsAcceptedAt: new Date(),
        expiresAt: fromNow(PAYMENT_WINDOW[input.paymentMethod]),
        items: {
          create: view.lines.map((line) => ({
            bookId: line.bookId, title: line.title, authorName: line.author, isbn: isbnById.get(line.bookId), coverImage: line.coverImage, unitPrice: line.unitPrice, quantity: line.quantity,
          })),
        },
        events: { create: { toStatus: "PENDING_PAYMENT", actorId: user.id } },
      },
    });

    // Kitap kimliğine göre sıralı kilitleme, iki siparişin birbirini kilitlemesini (deadlock) önler.
    for (const line of [...view.lines].sort((a, b) => a.bookId.localeCompare(b.bookId))) {
      try {
        await changeStock(tx, { bookId: line.bookId, delta: -line.quantity, reason: "ORDER_RESERVED", orderId: created.id, actorId: user.id });
      } catch (error) {
        if (error instanceof AppError && error.code === "OUT_OF_STOCK") throw new AppError("OUT_OF_STOCK", `"${line.title}" az önce tükendi. Lütfen sepetinizi güncelleyin.`);
        throw error;
      }
    }

    await tx.cartItem.deleteMany({ where: { cartId: cart!.id } });
    await tx.cart.update({ where: { id: cart!.id }, data: { discountId: null } });

    if (created.total === 0) return { order: await settleOrder(tx, created, "Kupon tutarın tamamını karşıladı; ödeme gerekmedi."), isNew: true };
    if (input.paymentMethod === "BANK_TRANSFER") {
      await tx.payment.create({ data: { orderId: created.id, provider: "BANK_TRANSFER", status: "PENDING", amount: created.total } });
    }
    return { order: created, isNew: true };
  });

  if (isNew) {
    logger.info("Sipariş oluşturuldu", { order: order.number, total: order.total, method: order.paymentMethod });
    if (order.status === "PAID") await notifyOrderPaid(order.id);
    else if (order.paymentMethod === "BANK_TRANSFER") await notifyBankTransfer(order.id);
  }
  return order;
}

/** Ödenmiş siparişin ortak sonuçları: durum, satış sayacı ve kargo kaydı. */
export async function settleOrder(tx: Tx, order: Order, note: string, actorId?: string): Promise<Order> {
  const items = await tx.orderItem.findMany({ where: { orderId: order.id, bookId: { not: null } } });
  for (const item of items.sort((a, b) => a.bookId!.localeCompare(b.bookId!))) {
    await tx.book.update({ where: { id: item.bookId! }, data: { soldCount: { increment: item.quantity } } });
  }
  await tx.shipment.upsert({ where: { orderId: order.id }, create: { orderId: order.id }, update: {} });
  return transitionOrder(tx, order, "PAID", { note, actorId, data: { paidAt: new Date(), cancelledAt: null } });
}

export async function releaseStock(tx: Tx, orderId: string, reason: "ORDER_RELEASED" | "RETURNED", actorId?: string) {
  const items = await tx.orderItem.findMany({ where: { orderId, bookId: { not: null } } });
  for (const item of items.sort((a, b) => a.bookId!.localeCompare(b.bookId!))) {
    await changeStock(tx, { bookId: item.bookId!, delta: item.quantity, reason, orderId, actorId });
  }
}

/** Yalnızca ödenmemiş sipariş iptal edilir; ödenmiş siparişte iade akışı kullanılır. */
export async function cancelUnpaidOrder(orderId: string, reason: string, options: { actorId?: string; onlyIfExpired?: boolean } = {}): Promise<boolean> {
  const cancelled = await db.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (order.status !== "PENDING_PAYMENT") return null;
    if (options.onlyIfExpired && order.expiresAt > new Date()) return null;
    await releaseStock(tx, order.id, "ORDER_RELEASED", options.actorId);
    if (order.discountId) await tx.discount.updateMany({ where: { id: order.discountId, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
    await tx.payment.updateMany({ where: { orderId: order.id, status: { in: ["INITIATED", "PENDING"] } }, data: { status: "FAILED", errorMessage: "Sipariş iptal edildi." } });
    return transitionOrder(tx, order, "CANCELLED", { actorId: options.actorId, note: reason, data: { cancelledAt: new Date() } });
  });
  if (!cancelled) return false;
  logger.info("Sipariş iptal edildi", { order: cancelled.number, reason });
  await sendOrderCancelled(cancelled, reason);
  return true;
}

export async function notifyOrderPaid(orderId: string) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  await sendOrderConfirmation(order);
}

async function notifyBankTransfer(orderId: string) {
  const env = getEnv();
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  await sendBankTransferInstructions(order, { name: env.BANK_NAME, holder: env.BANK_ACCOUNT_HOLDER!, iban: env.BANK_IBAN! }, formatDateTime(order.expiresAt));
}
