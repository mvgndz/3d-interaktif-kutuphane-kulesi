import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { randomToken, sha256 } from "@/lib/crypto";
import { DAY } from "@/lib/dates";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { getCurrentUser } from "@/modules/auth/session";
import { emptyCart, ensureUserCart, findUserCart, loadCart, mergeCarts, type CartView } from "./service";

const COOKIE = "ms_sepet";
export const GUEST_CART_LIFETIME = 60 * DAY;

async function findCartId(): Promise<string | null> {
  const user = await getCurrentUser();
  if (user) return (await findUserCart(user.id))?.id ?? null;
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return (await db.cart.findUnique({ where: { tokenHash: sha256(token) }, select: { id: true } }))?.id ?? null;
}

/** Sayfa çizimi sırasında güvenle çağrılır; sepet yoksa oluşturmaz. */
export const getCart = cache(async (): Promise<CartView> => {
  const cartId = await findCartId();
  return cartId ? loadCart(cartId) : emptyCart();
});

export const getCartCount = cache(async (): Promise<number> => {
  const cartId = await findCartId();
  if (!cartId) return 0;
  const result = await db.cartItem.aggregate({ where: { cartId }, _sum: { quantity: true } });
  return result._sum.quantity ?? 0;
});

export const requireCartId = async () => findCartId();

/** Yalnızca sunucu eylemlerinde: gerekirse ziyaretçi sepeti ve çerezini oluşturur. */
export async function ensureCartId(): Promise<string> {
  const user = await getCurrentUser();
  if (user) return (await ensureUserCart(user.id)).id;
  const existing = await findCartId();
  if (existing) return existing;
  const token = randomToken();
  const cart = await db.cart.create({ data: { tokenHash: sha256(token) } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, secure: getEnv().APP_URL.startsWith("https://"), sameSite: "lax", path: "/", maxAge: GUEST_CART_LIFETIME / 1000,
  });
  return cart.id;
}

export async function mergeGuestCart(userId: string): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return;
  await mergeCarts(sha256(token), userId);
  store.delete(COOKIE);
}
