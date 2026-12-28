import "server-only";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { sendShipmentNotice } from "@/modules/email/messages";
import { carrierLabel, type CarrierKey } from "@/modules/shipping/carriers";
import { lockOrder, transitionOrder } from "./service";

/** Mağazanın elle ilerletebildiği aşamalar. Ödeme ve iade durumları yalnızca ödeme modülünden değişir. */
export async function startPreparing(orderId: string, actorId: string) {
  await db.$transaction(async (tx) => transitionOrder(tx, await lockOrder(tx, orderId), "PREPARING", { actorId }));
}

export async function shipOrder(orderId: string, input: { carrier: CarrierKey; trackingNumber: string }, actorId: string) {
  const order = await db.$transaction(async (tx) => {
    const locked = await lockOrder(tx, orderId);
    const shipment = { ...input, status: "SHIPPED" as const, shippedAt: new Date() };
    if (locked.status === "SHIPPED") {
      // Yanlış girilen takip numarası düzeltilebilir.
      await tx.shipment.update({ where: { orderId }, data: input });
      await tx.orderEvent.create({ data: { orderId, fromStatus: "SHIPPED", toStatus: "SHIPPED", actorId, note: `Takip numarası düzeltildi: ${input.trackingNumber}` } });
      return locked;
    }
    await tx.shipment.upsert({ where: { orderId }, create: { orderId, ...shipment }, update: shipment });
    return transitionOrder(tx, locked, "SHIPPED", { actorId, note: `${carrierLabel(input.carrier)}, takip no ${input.trackingNumber}` });
  });
  await sendShipmentNotice(order, input.carrier, input.trackingNumber);
}

export async function markDelivered(orderId: string, actorId: string) {
  await db.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    await transitionOrder(tx, order, "DELIVERED", { actorId });
    await tx.shipment.update({ where: { orderId }, data: { status: "DELIVERED", deliveredAt: new Date() } });
  });
}

export async function clearAttention(orderId: string, actorId: string) {
  await db.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!order.attentionNote) throw new AppError("CONFLICT", "Bu siparişte açık uyarı yok.");
    await tx.order.update({ where: { id: orderId }, data: { attentionNote: null } });
    await tx.orderEvent.create({ data: { orderId, fromStatus: order.status, toStatus: order.status, actorId, note: `Uyarı incelendi: ${order.attentionNote}` } });
  });
}
