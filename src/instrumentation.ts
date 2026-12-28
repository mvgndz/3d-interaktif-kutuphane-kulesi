import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getEnv, isGeminiConfigured, isIyzicoConfigured, isBankTransferConfigured, isMailConfigured } = await import("@/lib/env");
  const { logger } = await import("@/lib/logger");
  getEnv(); // Eksik veya hatalı yapılandırmada sunucu açılmaz.
  logger.info("MasterStore başlatıldı", {
    kartOdemesi: isIyzicoConfigured(),
    havale: isBankTransferConfigured(),
    eposta: isMailConfigured(),
    danisman: isGeminiConfigured(),
  });
}

/** Yakalanmamış sunucu hataları: günlüğe ve tanımlıysa uyarı kancasına. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("@/lib/monitoring");
  const path = request.path.split("?")[0] ?? "/";
  await reportError(error, { path, method: request.method, route: context.routePath, type: context.routeType });
};
