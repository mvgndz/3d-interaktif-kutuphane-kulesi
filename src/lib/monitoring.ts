import { getEnv } from "./env";
import { logger } from "./logger";

let lastAlertAt = 0;

/** Hatayı günlüğe yazar; ERROR_WEBHOOK_URL tanımlıysa dakikada en fazla bir uyarı gönderir (Slack/Discord uyumlu). */
export async function reportError(error: unknown, context: Record<string, unknown> = {}): Promise<void> {
  const digest = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined;
  logger.error("Yakalanmamış sunucu hatası", { ...context, digest, error });

  const webhook = getEnv().ERROR_WEBHOOK_URL;
  if (!webhook || Date.now() - lastAlertAt < 60_000) return;
  lastAlertAt = Date.now();
  const text = `MasterStore hatası: ${error instanceof Error ? error.message : String(error)}\n${JSON.stringify({ ...context, digest })}`.slice(0, 1500);
  try {
    await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, content: text }),
      signal: AbortSignal.timeout(5_000),
    });
  } catch (webhookError) {
    logger.warn("Hata uyarısı gönderilemedi", { error: webhookError });
  }
}
