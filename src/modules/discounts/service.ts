import "server-only";
import { db } from "@/lib/db";
import { AppError, isDbError } from "@/lib/errors";
import type { DiscountInput } from "./schemas";

export async function saveDiscount(input: DiscountInput, discountId?: string) {
  try {
    return discountId ? await db.discount.update({ where: { id: discountId }, data: input }) : await db.discount.create({ data: input });
  } catch (error) {
    if (isDbError(error, "P2002")) throw new AppError("CONFLICT", "Bu kodla bir indirim zaten var.", { field: "code" });
    if (isDbError(error, "P2025")) throw new AppError("NOT_FOUND", "İndirim bulunamadı.");
    throw error;
  }
}

/** Siparişte kullanılmış kod silinmez; rapor bağlantısı korunsun diye kapatılır. */
export async function deleteDiscount(discountId: string): Promise<"deleted" | "closed"> {
  if ((await db.order.count({ where: { discountId } })) > 0) {
    await db.discount.update({ where: { id: discountId }, data: { isActive: false } });
    return "closed";
  }
  await db.discount.deleteMany({ where: { id: discountId } });
  return "deleted";
}
