import "server-only";
import type { AuthTokenType } from "@/generated/prisma/enums";
import { burnPasswordCheck, hashPassword, randomToken, sha256, verifyPassword } from "@/lib/crypto";
import { fromNow, HOUR } from "@/lib/dates";
import { db } from "@/lib/db";
import { AppError, isDbError } from "@/lib/errors";
import { sendPasswordResetEmail, sendVerificationEmail } from "@/modules/email/messages";
import type { RegisterInput } from "./schemas";

const TOKEN_LIFETIME: Record<AuthTokenType, number> = { EMAIL_VERIFICATION: 48 * HOUR, PASSWORD_RESET: HOUR };

async function issueToken(userId: string, type: AuthTokenType): Promise<string> {
  const token = randomToken();
  await db.$transaction([
    db.authToken.deleteMany({ where: { userId, type } }), // Eski bağlantılar geçersiz olur.
    db.authToken.create({ data: { userId, type, tokenHash: sha256(token), expiresAt: fromNow(TOKEN_LIFETIME[type]) } }),
  ]);
  return token;
}

export async function registerUser(input: RegisterInput) {
  const passwordHash = await hashPassword(input.password);
  try {
    const user = await db.user.create({
      data: { email: input.email, passwordHash, firstName: input.firstName, lastName: input.lastName },
    });
    await requestEmailVerification(user);
    return user;
  } catch (error) {
    if (isDbError(error, "P2002")) {
      throw new AppError("CONFLICT", "Bu e-posta ile bir hesap var. Giriş yapabilir veya parolanızı sıfırlayabilirsiniz.", { field: "email" });
    }
    throw error;
  }
}

/** Yanlış e-posta, yanlış parola ve kapalı hesap aynı mesajı verir. */
export async function authenticate(email: string, password: string) {
  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    await burnPasswordCheck(password);
    throw new AppError("UNAUTHENTICATED", "E-posta veya parola hatalı.");
  }
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid || !user.isActive) throw new AppError("UNAUTHENTICATED", "E-posta veya parola hatalı.");
  return user;
}

export async function requestEmailVerification(user: { id: string; email: string; firstName: string }) {
  const token = await issueToken(user.id, "EMAIL_VERIFICATION");
  await sendVerificationEmail(user, token);
}

export async function verifyEmail(token: string): Promise<boolean> {
  const record = await db.authToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!record || record.type !== "EMAIL_VERIFICATION" || record.expiresAt <= new Date()) return false;
  await db.$transaction([
    db.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } }),
    db.authToken.deleteMany({ where: { userId: record.userId, type: "EMAIL_VERIFICATION" } }),
  ]);
  return true;
}

/** Hesabın var olup olmadığını dışarı sızdırmaz. */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await db.user.findUnique({ where: { email } });
  if (!user?.isActive) return;
  await sendPasswordResetEmail(user, await issueToken(user.id, "PASSWORD_RESET"));
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const passwordHash = await hashPassword(newPassword);
  await db.$transaction(async (tx) => {
    // Koşullu güncelleme, aynı bağlantının iki kez kullanılmasını engeller.
    const tokenHash = sha256(token);
    const claimed = await tx.authToken.updateMany({
      where: { tokenHash, type: "PASSWORD_RESET", usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) throw new AppError("VALIDATION", "Bağlantı geçersiz veya süresi dolmuş. Yeni bir sıfırlama bağlantısı isteyin.");
    const { userId } = await tx.authToken.findUniqueOrThrow({ where: { tokenHash } });
    // Bağlantı e-postaya gittiği için adres de doğrulanmış olur.
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    await tx.user.update({ where: { id: userId }, data: { passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? new Date() } });
    await tx.session.deleteMany({ where: { userId } });
  });
}

export async function changePassword(userId: string, currentSessionId: string, currentPassword: string, newPassword: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    throw new AppError("VALIDATION", "Mevcut parola hatalı.", { field: "currentPassword" });
  }
  const passwordHash = await hashPassword(newPassword);
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash } }),
    db.session.deleteMany({ where: { userId, id: { not: currentSessionId } } }),
  ]);
}
