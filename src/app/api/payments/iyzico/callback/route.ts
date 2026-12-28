import { expireCatalogFromRoute } from "@/lib/cache";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { enforceRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request";
import { absoluteUrl } from "@/lib/url";
import { syncIyzicoPayment, type SettlementResult } from "@/modules/payments/service";

const NOTICES: Record<SettlementResult["outcome"], string> = {
  paid: "alindi",
  "already-processed": "alindi",
  pending: "inceleniyor",
  failed: "odeme-basarisiz",
  mismatch: "inceleniyor",
};

/** 303: tarayıcı POST'u GET'e çevirir ve oturum çerezini gönderir. */
const redirectTo = (path: string) => new Response(null, { status: 303, headers: { Location: absoluteUrl(path), "Cache-Control": "no-store" } });

/**
 * iyzico ödeme sayfasından dönüş. Tarayıcıdan gelen bilginin tek işlevi hangi ödemenin
 * sorulacağını bildirmektir; sonuç iyzico'dan sunucu tarafında alınır.
 */
export async function POST(request: Request) {
  let token: FormDataEntryValue | null;
  try {
    token = (await request.formData()).get("token");
  } catch (error) {
    logger.warn("Ödeme dönüşü okunamadı", { error });
    return redirectTo("/hesabim/siparisler");
  }
  if (typeof token !== "string" || !/^[\w-]{8,100}$/.test(token)) return redirectTo("/hesabim/siparisler");

  try {
    await enforceRateLimit(RATE_LIMITS.paymentCallback, clientIpFrom(request.headers));
    const result = await syncIyzicoPayment(token);
    if (!result) return redirectTo("/hesabim/siparisler");
    expireCatalogFromRoute();
    return redirectTo(`/hesabim/siparisler/${result.orderNumber}?durum=${NOTICES[result.outcome]}`);
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    logger.warn("Ödeme sonucu dönüşte alınamadı; bildirim veya bakım görevi tamamlayacak", { code: error.code });
    const payment = await db.payment.findUnique({ where: { providerToken: token }, select: { order: { select: { number: true } } } });
    return redirectTo(payment ? `/hesabim/siparisler/${payment.order.number}?durum=dogrulanamadi` : "/hesabim/siparisler");
  }
}
