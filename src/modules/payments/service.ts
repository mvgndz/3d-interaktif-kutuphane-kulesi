import "server-only";
import type { Order, Payment } from "@/generated/prisma/client";
import { fromNow, MINUTE } from "@/lib/dates";
import { db, type Tx } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { formatPrice } from "@/lib/money";
import { absoluteUrl } from "@/lib/url";
import { changeStock } from "@/modules/catalog/service";
import { sendRefundNotice } from "@/modules/email/messages";
import { cancelUnpaidOrder, lockOrder, notifyOrderPaid, releaseStock, settleOrder, transitionOrder } from "@/modules/orders/service";
import { initializeCheckoutForm, refundIyzicoPayment, retrieveCheckoutForm } from "./iyzico/client";
import { buildInitializePayload, interpretResult, type PaymentOutcome } from "./iyzico/mapping";

/** Kart ödeme sayfasının adresini döndürür. Süresi dolmamış açık deneme varsa yenisi açılmaz. */
export async function startCardPayment(userId: string, orderNumber: string, ip: string): Promise<string> {
  const order = await db.order.findFirst({ where: { number: orderNumber, userId }, include: { items: true, user: true } });
  if (!order) throw new AppError("NOT_FOUND", "Sipariş bulunamadı.");
  if (order.status !== "PENDING_PAYMENT" || order.paymentMethod !== "CARD") throw new AppError("CONFLICT", "Bu sipariş için kart ödemesi başlatılamaz.");
  if (order.expiresAt <= new Date()) throw new AppError("CONFLICT", "Siparişin ödeme süresi doldu. Lütfen yeni sipariş oluşturun.");

  const open = await db.payment.findFirst({
    where: { orderId: order.id, provider: "IYZICO", status: "INITIATED", paymentPageUrl: { not: null }, tokenExpiresAt: { gt: fromNow(2 * MINUTE) } },
    orderBy: { createdAt: "desc" },
  });
  if (open?.paymentPageUrl) return open.paymentPageUrl;

  const payment = await db.payment.create({ data: { orderId: order.id, provider: "IYZICO", amount: order.total } });
  const fail = (code: string | null, message: string) => db.payment.update({ where: { id: payment.id }, data: { status: "FAILED", errorCode: code, errorMessage: message.slice(0, 500) } });
  try {
    const response = await initializeCheckoutForm(
      buildInitializePayload({ order, user: order.user, payment, callbackUrl: absoluteUrl("/api/payments/iyzico/callback"), ip }),
    );
    if (response.status !== "success" || !response.token || !response.paymentPageUrl) {
      logger.error("iyzico ödeme başlatmayı reddetti", { order: order.number, code: response.errorCode, reason: response.errorMessage });
      throw new AppError("EXTERNAL", "Ödeme sayfası açılamadı. Lütfen biraz sonra yeniden deneyin.");
    }
    await db.payment.update({
      where: { id: payment.id },
      data: { providerToken: response.token, paymentPageUrl: response.paymentPageUrl, tokenExpiresAt: fromNow((response.tokenExpireTime ?? 1800) * 1000) },
    });
    return response.paymentPageUrl;
  } catch (error) {
    await fail(null, error instanceof Error ? error.message : "Bilinmeyen hata");
    throw error;
  }
}

export type SettlementResult = { orderNumber: string; outcome: PaymentOutcome["kind"] | "already-processed" };

/**
 * Tek doğruluk kaynağı: sonucu iyzico'ya sunucudan sorar ve işler. Tarayıcı dönüşü, bildirim ve
 * zamanlanmış görev aynı fonksiyonu çağırır; hangisi önce gelirse gelsin sonuç bir kez işlenir.
 */
export async function syncIyzicoPayment(token: string): Promise<SettlementResult | null> {
  const payment = await db.payment.findUnique({ where: { providerToken: token }, include: { order: true } });
  if (!payment) return null;
  if (!["INITIATED", "PENDING"].includes(payment.status) && payment.confirmedAt) {
    return { orderNumber: payment.order.number, outcome: "already-processed" };
  }
  const result = await retrieveCheckoutForm(token, payment.id);
  const outcome = interpretResult({ paymentId: payment.id, amount: payment.amount, orderNumber: payment.order.number, token }, result);
  const context = { order: payment.order.number, payment: payment.id };

  switch (outcome.kind) {
    case "paid": {
      const processed = await confirmPayment(payment.id, "iyzico ödemeyi onayladı.", {
        providerPaymentId: outcome.providerPaymentId, cardAssociation: outcome.cardAssociation, cardLastFour: outcome.cardLastFour,
      });
      return { orderNumber: payment.order.number, outcome: processed ? "paid" : "already-processed" };
    }
    case "pending":
      logger.info("Ödeme beklemede", { ...context, reason: outcome.reason });
      await db.payment.updateMany({ where: { id: payment.id, status: "INITIATED" }, data: { status: "PENDING", errorMessage: outcome.reason } });
      break;
    case "failed":
      logger.info("Ödeme başarısız", { ...context, code: outcome.code });
      await db.payment.updateMany({ where: { id: payment.id, confirmedAt: null }, data: { status: "FAILED", errorCode: outcome.code, errorMessage: outcome.message.slice(0, 500) } });
      break;
    case "mismatch":
      logger.error("Ödeme doğrulaması uyuşmadı", { ...context, reason: outcome.reason });
      await db.$transaction([
        db.payment.updateMany({ where: { id: payment.id, confirmedAt: null }, data: { status: "FAILED", errorCode: "MISMATCH", errorMessage: outcome.reason } }),
        db.order.update({ where: { id: payment.orderId }, data: { attentionNote: `Ödeme doğrulaması uyuşmadı: ${outcome.reason}` } }),
      ]);
      break;
  }
  return { orderNumber: payment.order.number, outcome: outcome.kind };
}

async function tryReserveAgain(tx: Tx, order: Order): Promise<boolean> {
  const items = (await tx.orderItem.findMany({ where: { orderId: order.id } })).sort((a, b) => (a.bookId ?? "").localeCompare(b.bookId ?? ""));
  for (const item of items) {
    const rows = await tx.$queryRaw<{ quantity: number }[]>`SELECT "quantity" FROM "Inventory" WHERE "bookId" = ${item.bookId} FOR UPDATE`;
    if ((rows[0]?.quantity ?? 0) < item.quantity) return false;
  }
  for (const item of items) await changeStock(tx, { bookId: item.bookId!, delta: -item.quantity, reason: "ORDER_RESERVED", orderId: order.id });
  return true;
}

/** Doğrulanmış tahsilatı siparişe işler. Daha önce işlendiyse `false` döner. */
export async function confirmPayment(paymentId: string, note: string, details: Partial<Payment> = {}, actorId?: string): Promise<boolean> {
  const result = await db.$transaction(async (tx) => {
    const { orderId } = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, select: { orderId: true } });
    const order = await lockOrder(tx, orderId);
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (payment.confirmedAt) return null;
    await tx.payment.update({ where: { id: paymentId }, data: { ...details, status: "SUCCEEDED", confirmedAt: new Date(), errorCode: null, errorMessage: null } });

    if (order.status === "PENDING_PAYMENT") return { order: await settleOrder(tx, order, note, actorId), settled: true };
    if (order.status === "CANCELLED" && (await tryReserveAgain(tx, order))) {
      if (order.discountId) await tx.$executeRaw`UPDATE "Discount" SET "usedCount" = "usedCount" + 1 WHERE "id" = ${order.discountId} AND ("maxUses" IS NULL OR "usedCount" < "maxUses")`;
      return { order: await settleOrder(tx, order, `${note} Ödeme iptalden sonra geldi; stok yeniden ayrıldı.`, actorId), settled: true };
    }
    const attentionNote = order.status === "CANCELLED"
      ? `İptalden sonra ${formatPrice(payment.amount)} ödeme geldi ve stok kalmadı. Müşteriye iade edin.`
      : `Sipariş zaten ödenmişken ikinci bir ${formatPrice(payment.amount)} ödeme geldi. Fazla ödemeyi iade edin.`;
    return { order: await tx.order.update({ where: { id: order.id }, data: { attentionNote } }), settled: false };
  });
  if (!result) return false;
  if (result.settled) {
    logger.info("Ödeme işlendi", { order: result.order.number });
    await notifyOrderPaid(result.order.id);
  } else {
    logger.error("Ödeme elle inceleme gerektiriyor", { order: result.order.number, note: result.order.attentionNote });
  }
  return true;
}

/** Havale: yalnızca banka hesabında parayı gören yönetici onaylar. */
export async function confirmBankTransfer(orderId: string, actorId: string): Promise<void> {
  const payment = await db.payment.findFirst({ where: { orderId, provider: "BANK_TRANSFER", confirmedAt: null }, orderBy: { createdAt: "desc" } });
  if (!payment) throw new AppError("CONFLICT", "Bu siparişte onay bekleyen havale yok.");
  await confirmPayment(payment.id, "Havale banka hesabında görüldü ve elle onaylandı.", {}, actorId);
}

/** İptalden önce açık kart denemelerinin gerçek sonucunu sorar. */
async function syncOpenPayments(orderId: string): Promise<void> {
  const payments = await db.payment.findMany({ where: { orderId, provider: "IYZICO", status: { in: ["INITIATED", "PENDING"] }, providerToken: { not: null } } });
  for (const payment of payments) await syncIyzicoPayment(payment.providerToken!);
}

export async function cancelOrderByCustomer(userId: string, orderNumber: string): Promise<void> {
  const order = await db.order.findFirst({ where: { userId, number: orderNumber } });
  if (!order) throw new AppError("NOT_FOUND", "Sipariş bulunamadı.");
  await syncOpenPayments(order.id);
  if (!(await cancelUnpaidOrder(order.id, "Müşteri isteğiyle iptal edildi.", { actorId: userId }))) {
    throw new AppError("CONFLICT", "Bu sipariş artık buradan iptal edilemez. Bizimle iletişime geçin.");
  }
}

export async function cancelOrderByStaff(orderId: string, reason: string, actorId: string): Promise<void> {
  await syncOpenPayments(orderId);
  if (!(await cancelUnpaidOrder(orderId, reason, { actorId }))) throw new AppError("CONFLICT", "Yalnızca ödemesi bekleyen sipariş iptal edilir. Ödenmiş siparişte iade kullanın.");
}

/** Müşteri sayfaya dönmediyse veya ödeme incelemedeyse sonucu yeniden sorar. Açık formdaki müşteriye dokunmaz. */
export async function syncPendingCardPayments(limit = 50): Promise<{ checked: number; skipped: number }> {
  const payments = await db.payment.findMany({
    where: { provider: "IYZICO", confirmedAt: null, providerToken: { not: null }, OR: [{ status: "PENDING" }, { status: "INITIATED", tokenExpiresAt: { lte: new Date() } }] },
    orderBy: { updatedAt: "asc" },
    take: limit,
  });
  let skipped = 0;
  for (const payment of payments) {
    try {
      await syncIyzicoPayment(payment.providerToken!);
    } catch (error) {
      skipped += 1;
      logger.warn("Bekleyen ödeme sorgulanamadı, yeniden denenecek", { payment: payment.id, error });
    }
  }
  return { checked: payments.length, skipped };
}

/** Süresi dolan siparişleri kapatır. iyzico'ya ulaşılamayan sipariş bir sonraki çalışmaya bırakılır. */
export async function expirePendingOrders(limit = 100): Promise<{ cancelled: number; skipped: number }> {
  const orders = await db.order.findMany({ where: { status: "PENDING_PAYMENT", expiresAt: { lte: new Date() } }, orderBy: { expiresAt: "asc" }, take: limit, select: { id: true, number: true } });
  let cancelled = 0;
  let skipped = 0;
  for (const order of orders) {
    try {
      await syncOpenPayments(order.id);
      // Güvenlik incelemesindeki ödeme sonuçlanmadan sipariş iptal edilmez.
      const underReview = await db.payment.count({ where: { orderId: order.id, provider: "IYZICO", status: "PENDING" } });
      if (underReview > 0) skipped += 1;
      else if (await cancelUnpaidOrder(order.id, "Ödeme süresi içinde tamamlanmadı.", { onlyIfExpired: true })) cancelled += 1;
    } catch (error) {
      skipped += 1;
      logger.warn("Süresi dolan sipariş kapatılamadı, yeniden denenecek", { order: order.number, error });
    }
  }
  return { cancelled, skipped };
}

export type RefundRequest = { orderId: string; paymentId: string; amount: number; reason: string; restock: boolean; actorId: string; ip: string };

/**
 * İade üç adımdır: niyet kaydı, sağlayıcı çağrısı, sonuç kaydı. Sağlayıcıya ulaşılamazsa kayıt
 * "sonucu belirsiz" kalır ve tutarı kilitler; böylece aynı para iki kez iade edilemez.
 */
export async function refundPayment(request: RefundRequest): Promise<{ status: "SUCCEEDED" | "PENDING" }> {
  const { refund, payment } = await db.$transaction(async (tx) => {
    await lockOrder(tx, request.orderId);
    const payment = await tx.payment.findFirst({ where: { id: request.paymentId, orderId: request.orderId }, include: { refunds: true } });
    if (!payment?.confirmedAt || !["SUCCEEDED", "PARTIALLY_REFUNDED"].includes(payment.status)) throw new AppError("CONFLICT", "Bu ödeme iade edilemez.");
    const reserved = payment.refunds.filter((item) => item.status !== "FAILED").reduce((sum, item) => sum + item.amount, 0);
    if (request.amount > payment.amount - reserved) throw new AppError("VALIDATION", `En fazla ${formatPrice(payment.amount - reserved)} iade edilebilir.`, { field: "amount" });
    const refund = await tx.refund.create({ data: { paymentId: payment.id, amount: request.amount, reason: request.reason, actorId: request.actorId } });
    return { refund, payment };
  });

  if (payment.provider === "IYZICO") {
    let response;
    try {
      response = await refundIyzicoPayment({ paymentId: payment.providerPaymentId!, amount: request.amount, conversationId: refund.id, ip: request.ip });
    } catch (error) {
      logger.error("İade sonucu belirsiz", { refund: refund.id, error });
      await db.refund.update({ where: { id: refund.id }, data: { errorMessage: "iyzico yanıt vermedi. Sonucu iyzico panelinden kontrol edip burada işaretleyin." } });
      return { status: "PENDING" };
    }
    if (response.status !== "success") {
      await db.refund.update({ where: { id: refund.id }, data: { status: "FAILED", errorMessage: `${response.errorCode ?? ""} ${response.errorMessage ?? "iyzico iadeyi reddetti."}`.trim() } });
      throw new AppError("EXTERNAL", `iyzico iadeyi reddetti: ${response.errorMessage ?? "neden belirtilmedi"}`);
    }
  }
  await completeRefund(refund.id, { restock: request.restock, actorId: request.actorId });
  return { status: "SUCCEEDED" };
}

export async function completeRefund(refundId: string, options: { restock: boolean; actorId: string }): Promise<void> {
  const { order, amount } = await db.$transaction(async (tx) => {
    const target = await tx.refund.findUnique({ where: { id: refundId }, include: { payment: true } });
    if (!target) throw new AppError("NOT_FOUND", "İade kaydı bulunamadı.");
    const order = await lockOrder(tx, target.payment.orderId);
    const claimed = await tx.refund.updateMany({ where: { id: refundId, status: "PENDING" }, data: { status: "SUCCEEDED", errorMessage: null } });
    if (claimed.count === 0) throw new AppError("CONFLICT", "Bu iade zaten sonuçlanmış.");
    const total = (await tx.refund.aggregate({ where: { paymentId: target.paymentId, status: "SUCCEEDED" }, _sum: { amount: true } }))._sum.amount ?? 0;
    const isFull = total >= target.payment.amount;
    await tx.payment.update({ where: { id: target.paymentId }, data: { status: isFull ? "REFUNDED" : "PARTIALLY_REFUNDED" } });

    const note = `${formatPrice(target.amount)} iade edildi: ${target.reason}`;
    // Çift ödemenin iadesi siparişi kapatmaz: geçerli başka tahsilat varsa sipariş sürer.
    const otherPayment = await tx.payment.count({ where: { orderId: order.id, id: { not: target.paymentId }, status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED"] } } });
    if (isFull && otherPayment === 0) {
      const wasCancelled = order.status === "CANCELLED";
      await transitionOrder(tx, order, "REFUNDED", { actorId: options.actorId, note, data: { attentionNote: null } });
      if (!wasCancelled) {
        if (options.restock) await releaseStock(tx, order.id, "RETURNED", options.actorId);
        await tx.$executeRaw`UPDATE "Book" b SET "soldCount" = GREATEST(0, b."soldCount" - i."quantity") FROM "OrderItem" i WHERE i."orderId" = ${order.id} AND i."bookId" = b."id"`;
      }
    } else {
      await tx.orderEvent.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: order.status, note, actorId: options.actorId } });
      if (isFull) await tx.order.update({ where: { id: order.id }, data: { attentionNote: null } });
    }
    return { order, amount: target.amount };
  });
  await sendRefundNotice(order, amount);
}

export async function markRefundFailed(refundId: string): Promise<void> {
  const updated = await db.refund.updateMany({ where: { id: refundId, status: "PENDING" }, data: { status: "FAILED", errorMessage: "Yönetici iyzico panelinden kontrol etti: iade yapılmamış." } });
  if (updated.count === 0) throw new AppError("CONFLICT", "Bu iade zaten sonuçlanmış.");
}
