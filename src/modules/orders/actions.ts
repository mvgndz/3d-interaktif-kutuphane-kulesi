"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { formToObject, parseInput, runAction } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";
import { expireCatalog } from "@/lib/cache";
import { logger } from "@/lib/logger";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { assertUser } from "@/modules/auth/guards";
import { cancelOrderByCustomer, startCardPayment } from "@/modules/payments/service";
import { checkoutSchema, orderNumberSchema } from "./schemas";
import { createOrder } from "./service";

export async function placeOrderAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("place-order", async () => {
    const user = await assertUser();
    await enforceRateLimit(RATE_LIMITS.checkout, user.id);
    const input = parseInput(checkoutSchema, formToObject(formData));
    const order = await createOrder(user, input);
    expireCatalog();
    revalidatePath("/", "layout");

    const orderPath = `/hesabim/siparisler/${order.number}`;
    if (order.paymentMethod !== "CARD" || order.status !== "PENDING_PAYMENT") redirect(`${orderPath}?durum=alindi`);

    let paymentUrl: string;
    try {
      paymentUrl = await startCardPayment(user.id, order.number, await getClientIp());
    } catch (error) {
      // Sipariş ve stok ayrıldı; müşteri sipariş sayfasından yeniden deneyebilir.
      logger.warn("Sipariş oluştu ama ödeme sayfası açılamadı", { order: order.number, error });
      redirect(`${orderPath}?durum=odeme-acilamadi`);
    }
    redirect(paymentUrl);
  });
}

export async function retryPaymentAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("retry-payment", async () => {
    const user = await assertUser();
    await enforceRateLimit(RATE_LIMITS.payment, user.id);
    const number = parseInput(orderNumberSchema, formData.get("number"));
    redirect(await startCardPayment(user.id, number, await getClientIp()));
  });
}

export async function cancelOrderAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("cancel-order", async () => {
    const user = await assertUser();
    const number = parseInput(orderNumberSchema, formData.get("number"));
    await cancelOrderByCustomer(user.id, number);
    expireCatalog();
    revalidatePath(`/hesabim/siparisler/${number}`);
    return { ok: true, message: "Siparişiniz iptal edildi." };
  });
}
