"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseInput, runAction } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";
import { AppError } from "@/lib/errors";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { MAX_ITEM_QUANTITY } from "@/lib/site";
import { id } from "@/lib/validation";
import { addToCart, applyCoupon, removeCartItem, removeCoupon, setCartQuantity } from "./service";
import { ensureCartId, requireCartId } from "./session";

const quantitySchema = z.coerce.number().int().min(0).max(MAX_ITEM_QUANTITY, `En fazla ${MAX_ITEM_QUANTITY} adet seçebilirsiniz.`);

async function currentCart(): Promise<string> {
  const cartId = await requireCartId();
  if (!cartId) throw new AppError("NOT_FOUND", "Sepetiniz boş.");
  return cartId;
}

/** Üst menüdeki sepet sayacı da yenilensin. */
const refreshCart = () => revalidatePath("/", "layout");

export async function addToCartAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("add-to-cart", async () => {
    await enforceRateLimit(RATE_LIMITS.cart, await getClientIp());
    const bookId = parseInput(id, formData.get("bookId"));
    const quantity = parseInput(quantitySchema.min(1), formData.get("quantity") ?? 1);
    await addToCart(await ensureCartId(), bookId, quantity);
    refreshCart();
    return { ok: true, message: "Sepete eklendi." };
  });
}

export async function setQuantityAction(itemId: string, quantity: number): Promise<ActionState> {
  return runAction("set-quantity", async () => {
    await enforceRateLimit(RATE_LIMITS.cart, await getClientIp());
    await setCartQuantity(await currentCart(), parseInput(id, itemId), parseInput(quantitySchema, quantity));
    refreshCart();
    return { ok: true };
  });
}

export async function removeItemAction(itemId: string): Promise<ActionState> {
  return runAction("remove-item", async () => {
    await removeCartItem(await currentCart(), parseInput(id, itemId));
    refreshCart();
    return { ok: true, message: "Ürün sepetten çıkarıldı." };
  });
}

export async function applyCouponAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("apply-coupon", async () => {
    await enforceRateLimit(RATE_LIMITS.coupon, await getClientIp());
    const code = parseInput(z.string().trim().min(3, "Kupon kodu yazın.").max(32, "Kupon kodu geçersiz."), formData.get("code") ?? "");
    await applyCoupon(await currentCart(), code);
    refreshCart();
    return { ok: true, message: "Kupon uygulandı." };
  });
}

export async function removeCouponAction(): Promise<ActionState> {
  return runAction("remove-coupon", async () => {
    await removeCoupon(await currentCart());
    refreshCart();
    return { ok: true, message: "Kupon kaldırıldı." };
  });
}
