import "server-only";
import { DAY } from "@/lib/dates";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { GUEST_CART_LIFETIME } from "@/modules/cart/session";
import { expirePendingOrders, syncPendingCardPayments } from "@/modules/payments/service";

/** Düzenli bakım. Yinelenen çalıştırma güvenlidir. */
export async function runMaintenance() {
  const payments = await syncPendingCardPayments();
  const orders = await expirePendingOrders();
  const now = new Date();
  const before = (ms: number) => new Date(now.getTime() - ms);
  const [sessions, tokens, limits, cache, carts] = await db.$transaction([
    db.session.deleteMany({ where: { expiresAt: { lte: now } } }),
    db.authToken.deleteMany({ where: { expiresAt: { lte: before(DAY) } } }),
    db.rateLimit.deleteMany({ where: { resetAt: { lte: now } } }),
    db.cacheEntry.deleteMany({ where: { expiresAt: { lte: now } } }),
    db.cart.deleteMany({ where: { userId: null, updatedAt: { lte: before(GUEST_CART_LIFETIME) } } }),
  ]);
  const summary = { payments, orders, removed: { sessions: sessions.count, tokens: tokens.count, rateLimits: limits.count, cacheEntries: cache.count, guestCarts: carts.count } };
  logger.info("Bakım tamamlandı", summary);
  return summary;
}
