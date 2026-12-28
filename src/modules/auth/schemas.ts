import { z } from "zod";
import { checkbox, email, password, text } from "@/lib/validation";

export const registerSchema = z.object({
  firstName: text("Ad", 60),
  lastName: text("Soyad", 60),
  email,
  password,
  acceptTerms: checkbox.refine(Boolean, "Devam etmek için aydınlatma metnini onaylayın."),
});

export const loginSchema = z.object({
  email,
  password: z.string({ error: "Parola gerekli." }).min(1, "Parola gerekli.").max(128),
});

export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ token: z.string({ error: "Bağlantı geçersiz." }).min(20, "Bağlantı geçersiz.").max(100, "Bağlantı geçersiz."), password });

export const profileSchema = z.object({
  firstName: text("Ad", 60),
  lastName: text("Soyad", 60),
  phone: z.string().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string({ error: "Mevcut parola gerekli." }).min(1, "Mevcut parola gerekli.").max(128),
  password,
});

export type RegisterInput = z.output<typeof registerSchema>;
