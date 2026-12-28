"use server";

import { z } from "zod";
import { parseInput, runAction } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { email } from "@/lib/validation";
import { assertMailAvailable } from "@/modules/email/transport";
import { confirmSubscription, subscribe, unsubscribe } from "./service";

export async function subscribeAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("newsletter", async () => {
    await enforceRateLimit(RATE_LIMITS.newsletter, await getClientIp());
    const input = parseInput(z.object({ email }), { email: formData.get("email") });
    assertMailAvailable();
    await subscribe(input.email);
    return { ok: true, message: "Onay bağlantısını e-postanıza gönderdik. Aboneliğiniz onayladığınızda başlar." };
  });
}

const tokenSchema = z.string().min(20, "Bağlantı geçersiz.").max(100, "Bağlantı geçersiz.");

/** Bağlantıyı yalnızca açmak işlem yapmaz; e-posta tarayıcıları istemeden onaylayamaz. */
export async function confirmSubscriptionAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("newsletter-confirm", async () =>
    (await confirmSubscription(parseInput(tokenSchema, formData.get("jeton"))))
      ? { ok: true, message: "Aboneliğiniz başladı. Yeni gelenleri ilk siz duyacaksınız." }
      : { ok: false, message: "Bağlantı geçersiz veya kullanılmış." });
}

export async function unsubscribeAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("newsletter-unsubscribe", async () =>
    (await unsubscribe(parseInput(tokenSchema, formData.get("jeton"))))
      ? { ok: true, message: "Bültenden ayrıldınız. Artık ileti göndermeyeceğiz." }
      : { ok: false, message: "Bağlantı geçersiz." });
}
