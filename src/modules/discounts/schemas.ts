import { z } from "zod";
import { DAY, istanbulDayStart } from "@/lib/dates";
import { parsePrice } from "@/lib/money";
import { checkbox, optionalText } from "@/lib/validation";

const blankToNull = (value: unknown) => (value === "" || value === undefined ? null : value);
const price = (value: string | undefined) => (value?.trim() ? parsePrice(value) : 0);
const limit = z.preprocess(blankToNull, z.coerce.number({ error: "Sayı yazın." }).int("Tam sayı yazın.").min(1, "En az 1 olmalı.").max(1_000_000).nullable());
const day = z.preprocess(blankToNull, z.iso.date("Tarih geçersiz.").nullable());

export const discountSchema = z
  .object({
    code: z.string({ error: "Kod gerekli." }).trim().transform((value) => value.toLocaleUpperCase("en-US")).pipe(z.string().regex(/^[A-Z0-9-]{3,32}$/, "Kod 3-32 karakter olmalı; yalnızca A-Z, rakam ve tire.")),
    description: optionalText(200),
    type: z.enum(["PERCENT", "FIXED", "FREE_SHIPPING"], { error: "İndirim türü seçin." }),
    value: z.string().optional(),
    minSubtotal: z.string().optional(),
    maxUses: limit,
    perUserLimit: limit,
    startsOn: day,
    endsOn: day,
    isActive: checkbox,
  })
  .transform(({ value, minSubtotal, startsOn, endsOn, ...rest }, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    const percent = Number(value);
    const amount = rest.type === "PERCENT" ? percent : rest.type === "FIXED" ? price(value) : 0;
    if (rest.type === "PERCENT" && !(Number.isInteger(percent) && percent >= 1 && percent <= 100)) fail("value", "Yüzde 1-100 arasında tam sayı olmalı.");
    if (rest.type === "FIXED" && !amount) fail("value", "Tutarı 50,00 biçiminde yazın.");
    const minimum = price(minSubtotal);
    if (minimum === null) fail("minSubtotal", "Tutarı 250,00 biçiminde yazın.");
    if (startsOn && endsOn && endsOn < startsOn) fail("endsOn", "Bitiş günü başlangıçtan önce olamaz.");
    return {
      ...rest,
      value: amount ?? 0,
      minSubtotal: minimum ?? 0,
      startsAt: startsOn ? istanbulDayStart(startsOn) : null,
      // Bitiş günü dâhildir: ertesi gün gece yarısına kadar geçerli.
      endsAt: endsOn ? new Date(istanbulDayStart(endsOn).getTime() + DAY) : null,
    };
  });

export type DiscountInput = z.output<typeof discountSchema>;
