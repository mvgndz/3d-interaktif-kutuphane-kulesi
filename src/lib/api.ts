import "server-only";
import { AppError, GENERIC_ERROR } from "./errors";
import { logger } from "./logger";

export const errorResponse = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });

/** API uçlarının ortak kabı: beklenen hata kendi koduyla, beklenmeyen hata ayrıntısız 500 döner. */
export async function handleApi(name: string, handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof AppError) return errorResponse(error.status, error.code, error.message);
    logger.error("API isteği başarısız", { route: name, error });
    return errorResponse(500, "INTERNAL", GENERIC_ERROR);
  }
}

/** Tarayıcıdan gelen durum değiştiren isteklerde kaynak denetimi (CSRF). */
export function assertSameOrigin(request: Request, appUrl: string): void {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(appUrl).origin) throw new AppError("FORBIDDEN", "Bu istek kabul edilmedi.");
}

export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  const text = await request.text();
  if (Buffer.byteLength(text) > maxBytes) throw new AppError("VALIDATION", "İstek çok büyük.");
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("VALIDATION", "İstek okunamadı.");
  }
}
