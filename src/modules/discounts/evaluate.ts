import type { DiscountType } from "@/generated/prisma/enums";
import { formatPrice } from "@/lib/money";
import { shippingFeeFor, type ShippingPolicy } from "@/modules/shipping/rates";

export type DiscountRule = {
  code: string;
  type: DiscountType;
  value: number;
  minSubtotal: number;
  maxUses: number | null;
  perUserLimit: number | null;
  usedCount: number;
  startsAt: Date | null;
  endsAt: Date | null;
  isActive: boolean;
};

export type DiscountResult = { ok: true; amount: number; freeShipping: boolean } | { ok: false; reason: string };

/** Kupon kurallarının tek yeri: sepet gösterimi de sipariş oluşturma da burayı kullanır. */
export function evaluateDiscount(rule: DiscountRule, context: { subtotal: number; userUsage: number; now?: Date }): DiscountResult {
  const now = context.now ?? new Date();
  const reject = (reason: string): DiscountResult => ({ ok: false, reason });
  if (!rule.isActive) return reject("Bu kupon artık geçerli değil.");
  if (rule.startsAt && rule.startsAt > now) return reject("Bu kuponun kullanım süresi henüz başlamadı.");
  if (rule.endsAt && rule.endsAt <= now) return reject("Bu kuponun süresi dolmuş.");
  if (rule.maxUses !== null && rule.usedCount >= rule.maxUses) return reject("Bu kuponun kullanım hakkı tükendi.");
  if (rule.perUserLimit !== null && context.userUsage >= rule.perUserLimit) return reject("Bu kuponu daha önce kullandınız.");
  if (context.subtotal < rule.minSubtotal) return reject(`Bu kupon ${formatPrice(rule.minSubtotal)} ve üzeri sepetlerde geçerli.`);

  switch (rule.type) {
    case "PERCENT":
      return { ok: true, amount: Math.floor((context.subtotal * rule.value) / 100), freeShipping: false };
    case "FIXED":
      return { ok: true, amount: Math.min(rule.value, context.subtotal), freeShipping: false };
    case "FREE_SHIPPING":
      return { ok: true, amount: 0, freeShipping: true };
  }
}

export type Totals = { subtotal: number; discountTotal: number; shippingFee: number; total: number };

export function computeTotals(subtotal: number, discount: DiscountResult | null, policy: ShippingPolicy): Totals {
  const applied = discount?.ok ? discount : { amount: 0, freeShipping: false };
  const payable = subtotal - applied.amount;
  const shippingFee = subtotal === 0 ? 0 : shippingFeeFor(policy, payable, applied.freeShipping);
  return { subtotal, discountTotal: applied.amount, shippingFee, total: payable + shippingFee };
}

export const DISCOUNT_TYPE_LABELS: Record<DiscountType, string> = { PERCENT: "Yüzde", FIXED: "Sabit tutar", FREE_SHIPPING: "Ücretsiz kargo" };

export const describeDiscount = (rule: Pick<DiscountRule, "type" | "value">) =>
  rule.type === "PERCENT" ? `%${rule.value} indirim` : rule.type === "FIXED" ? `${formatPrice(rule.value)} indirim` : "Ücretsiz kargo";
