import { z } from "zod";
import { handleApi, readJson } from "@/lib/api";
import { expireCatalogFromRoute } from "@/lib/cache";
import { isIyzicoConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request";
import { isWebhookSignatureValid } from "@/modules/payments/iyzico/client";
import { syncIyzicoPayment } from "@/modules/payments/service";

const asText = z.union([z.string(), z.number()]).transform(String);
const payloadSchema = z.object({
  iyziEventType: asText,
  iyziPaymentId: asText.optional().default(""),
  token: z.string().regex(/^[\w-]{8,100}$/),
  paymentConversationId: asText.optional().default(""),
  status: asText,
});

/**
 * iyzico bildirimi yalnızca "bu ödemeyi yeniden sor" işaretidir. Gövdedeki durum bilgisine
 * güvenilmez: sahte bildirim en fazla bir sorgu yaptırır, siparişi ödenmiş gösteremez.
 */
export function POST(request: Request) {
  return handleApi("iyzico-webhook", async () => {
    if (!isIyzicoConfigured()) throw new AppError("NOT_CONFIGURED", "Kart ödemesi kapalı.");
    await enforceRateLimit(RATE_LIMITS.paymentCallback, `bildirim:${clientIpFrom(request.headers)}`);
    const parsed = payloadSchema.safeParse(await readJson(request, 32_000));
    if (!parsed.success) throw new AppError("VALIDATION", "Bildirim biçimi geçersiz.");

    const signature = request.headers.get("x-iyz-signature-v3");
    if (signature && !isWebhookSignatureValid(signature, parsed.data)) {
      logger.error("iyzico bildirim imzası geçersiz", { event: parsed.data.iyziEventType });
      throw new AppError("UNAUTHENTICATED", "İmza geçersiz.");
    }
    if (!signature) logger.info("İmzasız iyzico bildirimi; sonuç sunucudan doğrulanacak", { event: parsed.data.iyziEventType });

    // Hata durumunda 2xx dönmez; iyzico bildirimi yeniden gönderir.
    const result = await syncIyzicoPayment(parsed.data.token);
    if (result) expireCatalogFromRoute();
    return Response.json({ received: true });
  });
}
