import { handleApi } from "@/lib/api";
import { expireCatalogFromRoute } from "@/lib/cache";
import { safeEqual } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { runMaintenance } from "@/modules/maintenance/service";

export const maxDuration = 300;

/** Dakikalar arayla çağrılır: Authorization: Bearer <CRON_SECRET>. Docker POST, Vercel zamanlayıcısı GET kullanır. */
export function POST(request: Request) {
  return handleApi("maintenance", async () => {
    const secret = getEnv().CRON_SECRET;
    if (!secret) throw new AppError("NOT_CONFIGURED", "CRON_SECRET tanımlı değil.");
    const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
    if (!safeEqual(given, secret)) throw new AppError("UNAUTHENTICATED", "Yetkisiz istek.");
    const summary = await runMaintenance();
    // İptal edilen siparişlerin stoğu yeniden satışa açıldı.
    if (summary.orders.cancelled > 0 || summary.payments.checked > 0) expireCatalogFromRoute();
    return Response.json(summary, { headers: { "Cache-Control": "no-store" } });
  });
}

export const GET = POST;
