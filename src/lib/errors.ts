export type ErrorCode =
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "OUT_OF_STOCK"
  | "RATE_LIMITED"
  | "NOT_CONFIGURED"
  | "EXTERNAL";

const HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  OUT_OF_STOCK: 409,
  RATE_LIMITED: 429,
  NOT_CONFIGURED: 503,
  EXTERNAL: 502,
};

/** Kullanıcıya gösterilebilir, beklenen hata. `message` Türkçe ve sır içermeyen bir metindir. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly field?: string;

  constructor(code: ErrorCode, message: string, options?: { field?: string; cause?: unknown }) {
    super(message, { cause: options?.cause });
    this.name = "AppError";
    this.code = code;
    this.field = options?.field;
  }

  get status() {
    return HTTP_STATUS[this.code];
  }
}

export const GENERIC_ERROR = "Beklenmeyen bir sorun oluştu. Lütfen biraz sonra yeniden deneyin.";

/** Prisma'nın bilinen istek hatasını kodundan tanır (P2002: benzersiz alan, P2003: yabancı anahtar). */
export function isDbError(error: unknown, code: "P2002" | "P2003" | "P2025"): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === code;
}
