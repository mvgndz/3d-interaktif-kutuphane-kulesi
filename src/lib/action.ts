import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import { AppError, GENERIC_ERROR } from "./errors";
import { logger } from "./logger";
import type { ActionState } from "./action-state";

/** FormData'yı düz nesneye çevirir; aynı adlı alanlar diziye dönüşür. */
export function formToObject(formData: FormData): Record<string, FormDataEntryValue | FormDataEntryValue[]> {
  const result: Record<string, FormDataEntryValue | FormDataEntryValue[]> = {};
  for (const key of new Set(formData.keys())) {
    if (key.startsWith("$ACTION")) continue;
    const values = formData.getAll(key);
    result[key] = values.length > 1 ? values : values[0]!;
  }
  return result;
}

export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new InputError(result.error);
}

class InputError extends Error {
  readonly fieldErrors: Record<string, string> = {};
  constructor(error: z.ZodError) {
    super("Girdi doğrulanamadı");
    for (const issue of error.issues) {
      const field = String(issue.path[0] ?? "form");
      this.fieldErrors[field] ??= issue.message;
    }
  }
}

/** Sunucu eylemlerinin ortak kabı: beklenen hatayı kullanıcıya, beklenmeyeni günlüğe yazar. */
export async function runAction<T>(name: string, handler: () => Promise<ActionState<T>>): Promise<ActionState<T>> {
  try {
    return await handler();
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof InputError) {
      return { ok: false, message: error.fieldErrors.form ?? "Lütfen işaretli alanları kontrol edin.", fieldErrors: error.fieldErrors };
    }
    if (error instanceof AppError) {
      if (error.cause) logger.warn("İşlem reddedildi", { action: name, code: error.code, cause: error.cause });
      return { ok: false, message: error.message, fieldErrors: error.field ? { [error.field]: error.message } : undefined };
    }
    logger.error("Sunucu eylemi başarısız", { action: name, error });
    return { ok: false, message: GENERIC_ERROR };
  }
}
