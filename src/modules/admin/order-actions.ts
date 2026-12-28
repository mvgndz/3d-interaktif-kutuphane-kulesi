"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formToObject, parseInput } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";
import { expireCatalog } from "@/lib/cache";
import { parsePrice } from "@/lib/money";
import { getClientIp } from "@/lib/request";
import { checkbox, id, text } from "@/lib/validation";
import { clearAttention, markDelivered, shipOrder, startPreparing } from "@/modules/orders/fulfilment";
import { cancelReasonSchema, shipOrderSchema } from "@/modules/orders/schemas";
import { cancelOrderByStaff, completeRefund, confirmBankTransfer, markRefundFailed, refundPayment } from "@/modules/payments/service";
import { runAdminAction } from "./action";

const refresh = () => {
  expireCatalog(); // Stok ve satış sayıları değişmiş olabilir.
  revalidatePath("/yonetim", "layout");
};
const orderIdFrom = (formData: FormData) => parseInput(id, formData.get("orderId"));

export async function prepareOrderAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("prepare-order", "orders:manage", async (admin) => {
    const orderId = orderIdFrom(formData);
    await startPreparing(orderId, admin.id);
    refresh();
    return { ok: true, message: "Sipariş hazırlanıyor.", audit: { action: "sipariş.hazırla", entity: "Order", entityId: orderId } };
  });
}

export async function shipOrderAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("ship-order", "orders:manage", async (admin) => {
    const orderId = orderIdFrom(formData);
    const input = parseInput(shipOrderSchema, formToObject(formData));
    await shipOrder(orderId, input, admin.id);
    refresh();
    return { ok: true, message: "Kargo bilgisi kaydedildi.", audit: { action: "sipariş.kargola", entity: "Order", entityId: orderId, details: input } };
  });
}

export async function deliverOrderAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("deliver-order", "orders:manage", async (admin) => {
    const orderId = orderIdFrom(formData);
    await markDelivered(orderId, admin.id);
    refresh();
    return { ok: true, message: "Sipariş teslim edildi.", audit: { action: "sipariş.teslim", entity: "Order", entityId: orderId } };
  });
}

export async function cancelOrderByStaffAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("cancel-order", "orders:manage", async (admin) => {
    const orderId = orderIdFrom(formData);
    const { reason } = parseInput(cancelReasonSchema, formToObject(formData));
    await cancelOrderByStaff(orderId, reason, admin.id);
    refresh();
    return { ok: true, message: "Sipariş iptal edildi, stok geri açıldı.", audit: { action: "sipariş.iptal", entity: "Order", entityId: orderId, details: { reason } } };
  });
}

export async function clearAttentionAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("clear-attention", "orders:manage", async (admin) => {
    const orderId = orderIdFrom(formData);
    await clearAttention(orderId, admin.id);
    refresh();
    return { ok: true, message: "Uyarı kapatıldı.", audit: { action: "sipariş.uyarı-kapat", entity: "Order", entityId: orderId } };
  });
}

export async function confirmBankTransferAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("confirm-bank-transfer", "payments:manage", async (admin) => {
    const orderId = orderIdFrom(formData);
    await confirmBankTransfer(orderId, admin.id);
    refresh();
    return { ok: true, message: "Havale onaylandı.", audit: { action: "ödeme.havale-onay", entity: "Order", entityId: orderId } };
  });
}

const refundSchema = z.object({
  paymentId: id,
  amount: z.string({ error: "Tutar yazın." }).transform((value, ctx) => {
    const kurus = parsePrice(value);
    if (kurus === null || kurus <= 0) ctx.addIssue({ code: "custom", message: "Tutarı 129,90 biçiminde yazın." });
    return kurus ?? 0;
  }),
  reason: text("İade nedeni", 300, 3),
  restock: checkbox,
});

export async function refundAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("refund", "payments:manage", async (admin) => {
    const orderId = orderIdFrom(formData);
    const input = parseInput(refundSchema, formToObject(formData));
    const { status } = await refundPayment({ orderId, ...input, actorId: admin.id, ip: await getClientIp() });
    refresh();
    return {
      ok: status === "SUCCEEDED",
      message: status === "SUCCEEDED" ? "İade yapıldı." : "iyzico yanıt vermedi; iadenin sonucu belirsiz. iyzico panelinden kontrol edip aşağıdan işaretleyin.",
      audit: { action: "ödeme.iade", entity: "Order", entityId: orderId, details: { amount: input.amount, reason: input.reason, status } },
    };
  });
}

export async function resolveRefundAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("resolve-refund", "payments:manage", async (admin) => {
    const input = parseInput(z.object({ refundId: id, outcome: z.enum(["succeeded", "failed"]), restock: checkbox }), formToObject(formData));
    if (input.outcome === "succeeded") await completeRefund(input.refundId, { restock: input.restock, actorId: admin.id });
    else await markRefundFailed(input.refundId);
    refresh();
    return { ok: true, message: "İade sonucu kaydedildi.", audit: { action: "ödeme.iade-sonuç", entity: "Refund", entityId: input.refundId, details: { outcome: input.outcome } } };
  });
}
