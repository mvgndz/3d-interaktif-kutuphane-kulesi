import { z } from "zod";

export const text = (label: string, max: number, min = 1) =>
  z.string({ error: `${label} gerekli.` }).trim().min(min, min === 1 ? `${label} gerekli.` : `${label} en az ${min} karakter olmalı.`).max(max, `${label} en fazla ${max} karakter olabilir.`);

export const optionalText = (max: number) =>
  z.string().trim().max(max, `En fazla ${max} karakter olabilir.`).optional().transform((value) => value || null);

export const email = z
  .string({ error: "E-posta gerekli." })
  .trim()
  .max(254, "E-posta çok uzun.")
  .transform((value) => value.toLowerCase())
  .pipe(z.email("Geçerli bir e-posta adresi yazın."));

export const password = z
  .string({ error: "Parola gerekli." })
  .min(10, "Parola en az 10 karakter olmalı.")
  .max(128, "Parola en fazla 128 karakter olabilir.")
  .refine((value) => new Set(value).size >= 5, "Parola daha fazla farklı karakter içermeli.");

/** 0532 123 45 67, +90 532…, 532… biçimlerini +905321234567 yapar. */
export const phone = z
  .string({ error: "Telefon gerekli." })
  .transform((value) => value.replace(/[\s()-]/g, "").replace(/^(\+?90|0)/, ""))
  .pipe(z.string().regex(/^[2-5]\d{9}$/, "Telefonu 05xx xxx xx xx biçiminde yazın."))
  .transform((value) => `+90${value}`);

export const id = z.string().regex(/^[a-z0-9]{8,40}$/, "Geçersiz kayıt.");
export const checkbox = z.preprocess((value) => value === "on" || value === "true" || value === true, z.boolean());

export const formatPhone = (value: string) =>
  value.replace(/^\+90(\d{3})(\d{3})(\d{2})(\d{2})$/, "0$1 $2 $3 $4");
