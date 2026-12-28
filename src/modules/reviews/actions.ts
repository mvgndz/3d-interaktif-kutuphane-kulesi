"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formToObject, parseInput, runAction } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";
import { expireCatalog } from "@/lib/cache";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { id, text } from "@/lib/validation";
import { assertUser } from "@/modules/auth/guards";
import { submitReview } from "./service";

const reviewSchema = z.object({
  bookId: id,
  rating: z.coerce.number({ error: "Puan seçin." }).int().min(1, "Puan seçin.").max(5),
  body: text("Yorum", 2000, 10),
});

export async function submitReviewAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("submit-review", async () => {
    const user = await assertUser();
    await enforceRateLimit(RATE_LIMITS.review, user.id);
    const { bookId, ...input } = parseInput(reviewSchema, formToObject(formData));
    await submitReview(user.id, bookId, input);
    expireCatalog();
    revalidatePath("/kitap/[slug]", "page");
    return { ok: true, message: "Yorumunuz alındı. Onaylandıktan sonra yayımlanacak." };
  });
}
