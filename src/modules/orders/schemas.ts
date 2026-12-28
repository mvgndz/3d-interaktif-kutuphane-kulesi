import { z } from "zod";
import { CARRIER_KEYS } from "@/modules/shipping/carriers";
import { checkbox, id, optionalText, text } from "@/lib/validation";

export const checkoutSchema = z.object({
  addressId: z.string({ error: "Teslimat adresi seçin." }).pipe(id),
  paymentMethod: z.enum(["CARD", "BANK_TRANSFER"], { error: "Ödeme yöntemi seçin." }),
  note: optionalText(300),
  idempotencyKey: z.uuid("Ödeme formu geçersiz. Sayfayı yenileyin."),
  acceptTerms: checkbox.refine(Boolean, "Sipariş vermek için sözleşmeleri onaylayın."),
});

export const orderNumberSchema = z.string().regex(/^MS\d{6}-[A-Z0-9]{6}$/, "Sipariş numarası geçersiz.");
export const shipOrderSchema = z.object({
  carrier: z.enum(CARRIER_KEYS, { error: "Kargo firması seçin." }),
  trackingNumber: text("Takip numarası", 60, 4).regex(/^[A-Za-z0-9-]+$/, "Takip numarası yalnızca harf, rakam ve tire içerebilir."),
});
export const cancelReasonSchema = z.object({ reason: text("İptal nedeni", 300, 3) });
