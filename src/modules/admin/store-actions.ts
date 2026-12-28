"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formToObject, parseInput } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";
import { expireCatalog } from "@/lib/cache";
import { id } from "@/lib/validation";
import { discountSchema } from "@/modules/discounts/schemas";
import { deleteDiscount, saveDiscount } from "@/modules/discounts/service";
import { moderateReview } from "@/modules/reviews/service";
import { runAdminAction } from "./action";
import { updateUserAccess } from "./users";

const refresh = () => revalidatePath("/yonetim", "layout");

export async function saveDiscountAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("save-discount", "discounts:manage", async () => {
    const recordId = formData.get("recordId") ? parseInput(id, formData.get("recordId")) : undefined;
    const discount = await saveDiscount(parseInput(discountSchema, formToObject(formData)), recordId);
    refresh();
    return { ok: true, message: "İndirim kaydedildi.", audit: { action: recordId ? "indirim.güncelle" : "indirim.ekle", entity: "Discount", entityId: discount.id, details: { code: discount.code, type: discount.type, value: discount.value } } };
  });
}

export async function deleteDiscountAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("delete-discount", "discounts:manage", async () => {
    const recordId = parseInput(id, formData.get("recordId"));
    const outcome = await deleteDiscount(recordId);
    refresh();
    return { ok: true, message: outcome === "deleted" ? "İndirim silindi." : "Kullanılmış indirim silinmez; kapatıldı.", audit: { action: "indirim.sil", entity: "Discount", entityId: recordId, details: { outcome } } };
  });
}

export async function moderateReviewAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("moderate-review", "reviews:manage", async () => {
    const input = parseInput(z.object({ reviewId: id, status: z.enum(["APPROVED", "REJECTED"]) }), formToObject(formData));
    await moderateReview(input.reviewId, input.status);
    expireCatalog();
    refresh();
    return { ok: true, message: input.status === "APPROVED" ? "Yorum yayımlandı." : "Yorum reddedildi.", audit: { action: "yorum.karar", entity: "Review", entityId: input.reviewId, details: { status: input.status } } };
  });
}

export async function updateUserAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("update-user", "users:manage", async (admin) => {
    const input = parseInput(z.object({ userId: id, role: z.enum(["CUSTOMER", "STAFF", "ADMIN"]), isActive: z.enum(["true", "false"]).transform((value) => value === "true") }), formToObject(formData));
    const user = await updateUserAccess(input, admin.id);
    refresh();
    return { ok: true, message: `${user.firstName} ${user.lastName} güncellendi.`, audit: { action: "kullanıcı.yetki", entity: "User", entityId: user.id, details: { role: input.role, isActive: input.isActive } } };
  });
}
