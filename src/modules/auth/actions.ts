"use server";

import { redirect } from "next/navigation";
import { formToObject, parseInput, runAction } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";
import { enforceRateLimit, RATE_LIMITS, resetRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { safeRedirectPath } from "@/lib/url";
import { mergeGuestCart } from "@/modules/cart/session";
import { assertMailAvailable } from "@/modules/email/transport";
import { assertUser } from "./guards";
import { changePasswordSchema, forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "./schemas";
import { authenticate, changePassword, registerUser, requestEmailVerification, requestPasswordReset, resetPassword, verifyEmail } from "./service";
import { createSession, destroyCurrentSession } from "./session";

export async function registerAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("register", async () => {
    await enforceRateLimit(RATE_LIMITS.register, await getClientIp());
    const user = await registerUser(parseInput(registerSchema, formToObject(formData)));
    await createSession(user.id);
    await mergeGuestCart(user.id);
    redirect(safeRedirectPath(formData.get("devam")));
  });
}

export async function loginAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("login", async () => {
    const input = parseInput(loginSchema, formToObject(formData));
    await enforceRateLimit(RATE_LIMITS.loginByIp, await getClientIp());
    await enforceRateLimit(RATE_LIMITS.loginByAccount, input.email);
    const user = await authenticate(input.email, input.password);
    await resetRateLimit(RATE_LIMITS.loginByAccount, input.email);
    await createSession(user.id);
    await mergeGuestCart(user.id);
    redirect(safeRedirectPath(formData.get("devam"), user.role === "CUSTOMER" ? "/hesabim" : "/yonetim"));
  });
}

export async function logoutAction(): Promise<void> {
  await destroyCurrentSession();
  redirect("/");
}

export async function forgotPasswordAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("forgot-password", async () => {
    const { email } = parseInput(forgotPasswordSchema, formToObject(formData));
    assertMailAvailable();
    await enforceRateLimit(RATE_LIMITS.passwordReset, await getClientIp());
    await enforceRateLimit(RATE_LIMITS.passwordReset, email);
    await requestPasswordReset(email);
    return { ok: true, message: "Bu adresle bir hesap varsa sıfırlama bağlantısını gönderdik. Bağlantı 1 saat geçerli." };
  });
}

export async function resetPasswordAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("reset-password", async () => {
    await enforceRateLimit(RATE_LIMITS.passwordReset, await getClientIp());
    const input = parseInput(resetPasswordSchema, formToObject(formData));
    await resetPassword(input.token, input.password);
    redirect("/giris?durum=parola-degisti");
  });
}

export async function verifyEmailAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("verify-email", async () => {
    await enforceRateLimit(RATE_LIMITS.passwordReset, `dogrulama:${await getClientIp()}`);
    const token = parseInput(resetPasswordSchema.shape.token, formData.get("jeton"));
    return (await verifyEmail(token))
      ? { ok: true, message: "E-posta adresiniz doğrulandı. Teşekkürler." }
      : { ok: false, message: "Bağlantının süresi dolmuş veya kullanılmış. Hesabınızdan yeni bir bağlantı isteyebilirsiniz." };
  });
}

export async function resendVerificationAction(): Promise<ActionState> {
  return runAction("resend-verification", async () => {
    const user = await assertUser();
    if (user.emailVerified) return { ok: true, message: "E-posta adresiniz zaten doğrulanmış." };
    assertMailAvailable();
    await enforceRateLimit(RATE_LIMITS.verificationEmail, user.id);
    await requestEmailVerification(user);
    return { ok: true, message: `Doğrulama bağlantısını ${user.email} adresine gönderdik.` };
  });
}

export async function changePasswordAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("change-password", async () => {
    const user = await assertUser();
    await enforceRateLimit(RATE_LIMITS.loginByAccount, `parola:${user.id}`);
    const input = parseInput(changePasswordSchema, formToObject(formData));
    await changePassword(user.id, user.sessionId, input.currentPassword, input.password);
    return { ok: true, message: "Parolanız değişti. Diğer cihazlardaki oturumlar kapatıldı." };
  });
}
