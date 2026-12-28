import "server-only";
import type { DbClient } from "@/lib/db";

/** İptal edilen siparişler kupon hakkını tüketmez. */
export const countUserUsage = (client: DbClient, discountId: string, userId: string | null) =>
  userId ? client.order.count({ where: { discountId, userId, status: { not: "CANCELLED" } } }) : Promise.resolve(0);
