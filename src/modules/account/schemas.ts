import { z } from "zod";
import { checkbox, phone, text } from "@/lib/validation";
import { PROVINCES } from "@/lib/provinces";

export const addressSchema = z.object({
  title: text("Adres başlığı", 40),
  fullName: text("Ad soyad", 100, 3),
  phone,
  city: z.enum(PROVINCES, { error: "İl seçin." }),
  district: text("İlçe", 60),
  line: text("Açık adres", 400, 10),
  postalCode: z.string().trim().optional().transform((value) => value || null).pipe(z.string().regex(/^\d{5}$/, "Posta kodu 5 haneli olmalı.").nullable()),
  isDefault: checkbox,
});

export type AddressInput = z.output<typeof addressSchema>;
