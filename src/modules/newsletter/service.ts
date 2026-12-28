import "server-only";
import { randomToken, sha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { sendNewsletterConfirmation } from "@/modules/email/messages";

/** Çift onay: adres, gelen bağlantıya tıklanmadan listeye girmez. Mevcut aboneye sessizce aynı yanıt verilir. */
export async function subscribe(email: string): Promise<void> {
  const existing = await db.newsletterSubscriber.findUnique({ where: { email } });
  if (existing?.confirmedAt && !existing.unsubscribedAt) return;
  const token = randomToken();
  await db.newsletterSubscriber.upsert({
    where: { email },
    create: { email, tokenHash: sha256(token) },
    update: { tokenHash: sha256(token), confirmedAt: null, unsubscribedAt: null },
  });
  await sendNewsletterConfirmation(email, token);
}

export async function confirmSubscription(token: string): Promise<boolean> {
  const result = await db.newsletterSubscriber.updateMany({ where: { tokenHash: sha256(token), unsubscribedAt: null }, data: { confirmedAt: new Date() } });
  return result.count === 1;
}

export async function unsubscribe(token: string): Promise<boolean> {
  const result = await db.newsletterSubscriber.updateMany({ where: { tokenHash: sha256(token) }, data: { unsubscribedAt: new Date() } });
  return result.count === 1;
}
