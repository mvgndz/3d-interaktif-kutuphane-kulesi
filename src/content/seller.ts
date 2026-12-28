import { getEnv } from "@/lib/env";

const MISSING = "[henüz girilmedi]";

/** Sözleşmelerde görünen satıcı bilgileri ortam değişkenlerinden gelir. */
export function getSeller() {
  const env = getEnv();
  const isComplete = Boolean(env.SELLER_NAME && env.SELLER_ADDRESS && env.SELLER_PHONE && env.SELLER_EMAIL);
  return {
    isComplete,
    name: env.SELLER_NAME ?? MISSING,
    address: env.SELLER_ADDRESS ?? MISSING,
    phone: env.SELLER_PHONE ?? MISSING,
    email: env.SELLER_EMAIL ?? MISSING,
    taxInfo: env.SELLER_TAX_INFO ?? MISSING,
    mersis: env.SELLER_MERSIS ?? MISSING,
    site: new URL(env.APP_URL).host,
  };
}
export type Seller = ReturnType<typeof getSeller>;
