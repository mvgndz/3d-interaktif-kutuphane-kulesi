import "server-only";
import { db } from "./db";
import { AppError } from "./errors";
import { logger } from "./logger";

export type RateLimitRule = { name: string; limit: number; windowSeconds: number };

/** Sabit pencereli sayaç. Tek SQL ifadesi atomik olduğundan eşzamanlı istekler sınırı aşamaz. */
export async function consumeRateLimit(rule: RateLimitRule, subject: string): Promise<{ allowed: boolean; remaining: number; retryAfter: number }> {
  const key = `${rule.name}:${subject}`;
  const rows = await db.$queryRaw<{ count: number; retryAfter: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, now() + make_interval(secs => ${rule.windowSeconds}))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= now() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= now() THEN EXCLUDED."resetAt" ELSE "RateLimit"."resetAt" END
    RETURNING "count", GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("resetAt" - now()))))::int AS "retryAfter"`;
  const row = rows[0] ?? { count: 1, retryAfter: rule.windowSeconds };
  return { allowed: row.count <= rule.limit, remaining: Math.max(0, rule.limit - row.count), retryAfter: row.retryAfter };
}

export async function enforceRateLimit(rule: RateLimitRule, subject: string): Promise<void> {
  const result = await consumeRateLimit(rule, subject);
  if (result.allowed) return;
  logger.warn("Hız sınırı aşıldı", { rule: rule.name });
  const wait = result.retryAfter > 90 ? `${Math.ceil(result.retryAfter / 60)} dakika` : `${result.retryAfter} saniye`;
  throw new AppError("RATE_LIMITED", `Çok fazla deneme yapıldı. ${wait} sonra yeniden deneyin.`);
}

export const resetRateLimit = (rule: RateLimitRule, subject: string) =>
  db.rateLimit.deleteMany({ where: { key: `${rule.name}:${subject}` } });

export const RATE_LIMITS = {
  loginByIp: { name: "login-ip", limit: 30, windowSeconds: 15 * 60 },
  loginByAccount: { name: "login-account", limit: 8, windowSeconds: 15 * 60 },
  register: { name: "register", limit: 10, windowSeconds: 60 * 60 },
  passwordReset: { name: "password-reset", limit: 5, windowSeconds: 60 * 60 },
  verificationEmail: { name: "verification-email", limit: 4, windowSeconds: 60 * 60 },
  newsletter: { name: "newsletter", limit: 5, windowSeconds: 60 * 60 },
  cart: { name: "cart", limit: 120, windowSeconds: 60 },
  coupon: { name: "coupon", limit: 15, windowSeconds: 10 * 60 },
  checkout: { name: "checkout", limit: 12, windowSeconds: 10 * 60 },
  payment: { name: "payment", limit: 20, windowSeconds: 10 * 60 },
  paymentCallback: { name: "payment-callback", limit: 120, windowSeconds: 60 },
  review: { name: "review", limit: 10, windowSeconds: 60 * 60 },
  search: { name: "search", limit: 90, windowSeconds: 60 },
} satisfies Record<string, RateLimitRule>;
