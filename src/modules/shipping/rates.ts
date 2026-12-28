import { getEnv } from "@/lib/env";

export type ShippingPolicy = { fee: number; freeThreshold: number };

export const getShippingPolicy = (): ShippingPolicy => {
  const env = getEnv();
  return { fee: env.SHIPPING_FEE_KURUS, freeThreshold: env.FREE_SHIPPING_THRESHOLD_KURUS };
};

/** Ücretsiz kargo sınırı indirim sonrası tutara bakar. */
export const shippingFeeFor = (policy: ShippingPolicy, payableSubtotal: number, couponFreeShipping: boolean) =>
  couponFreeShipping || payableSubtotal >= policy.freeThreshold ? 0 : policy.fee;
