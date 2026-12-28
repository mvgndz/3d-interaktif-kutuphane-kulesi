import { z } from "zod";
import { isValidIsbn13, normalizeIsbn } from "@/lib/isbn";
import { parsePrice } from "@/lib/money";
import { checkbox, id, optionalText, text } from "@/lib/validation";

const priceField = (label: string) =>
  z.string({ error: `${label} gerekli.` }).transform((value, ctx) => {
    const kurus = parsePrice(value);
    if (kurus === null || kurus <= 0) {
      ctx.addIssue({ code: "custom", message: `${label} "129,90" biçiminde olmalı.` });
      return z.NEVER;
    }
    return kurus;
  });

const optionalNumber = (min: number, max: number, message: string) =>
  z.preprocess((value) => (value === "" || value === undefined ? null : value), z.coerce.number({ error: message }).int(message).min(min, message).max(max, message).nullable());

const idList = z.preprocess((value) => (value === undefined || value === "" ? [] : Array.isArray(value) ? value : [value]), z.array(id));

export const bookSchema = z
  .object({
    title: text("Kitap adı", 200),
    subtitle: optionalText(200),
    isbn: z.string().optional().transform((value) => (value?.trim() ? normalizeIsbn(value) : null)).pipe(z.string().refine(isValidIsbn13, "ISBN-13 geçersiz: rakamları ve kontrol hanesini gözden geçirin.").nullable()),
    description: text("Açıklama", 6000, 20),
    language: text("Dil", 40),
    translator: optionalText(120),
    pageCount: optionalNumber(1, 10_000, "Sayfa sayısı 1-10.000 arasında olmalı."),
    publishedYear: optionalNumber(1450, 2100, "Basım yılı geçersiz."),
    binding: z.enum(["PAPERBACK", "HARDCOVER"], { error: "Cilt türü seçin." }),
    price: priceField("Satış fiyatı"),
    listPrice: z.preprocess((value) => (value === "" || value === undefined ? null : value), priceField("Liste fiyatı").nullable()),
    publisherId: z.string({ error: "Yayınevi seçin." }).regex(/^[a-z0-9]{8,40}$/, "Yayınevi seçin."),
    authorIds: idList.refine((value) => value.length > 0, "En az bir yazar seçin."),
    categoryIds: idList.refine((value) => value.length > 0, "En az bir kategori seçin."),
    isActive: checkbox,
    isFeatured: checkbox,
  })
  .refine((value) => value.listPrice === null || value.listPrice > value.price, { path: ["listPrice"], message: "Liste fiyatı satış fiyatından yüksek olmalı." });

export type BookInput = z.output<typeof bookSchema>;

const nameList = (label: string) => z.string({ error: `${label} gerekli.` }).transform((value) => value.split("|").map((name) => name.trim()).filter(Boolean)).pipe(z.array(z.string().max(120)).min(1, `${label} gerekli.`));
const yesNo = (value: string | undefined, fallback: boolean) => (value ? value.toLocaleLowerCase("tr") === "evet" : fallback);

/** CSV satırı. Yazar ve kategoriler "|" ile ayrılır; fiyat, ISBN ve metin kuralları panelle aynıdır. */
export const bookImportSchema = z
  .object({
    baslik: text("baslik", 200),
    alt_baslik: optionalText(200),
    isbn: bookSchema.shape.isbn,
    aciklama: text("aciklama", 6000, 20),
    yazarlar: nameList("yazarlar"),
    kategoriler: nameList("kategoriler"),
    yayinevi: text("yayinevi", 120, 2),
    dil: z.string().optional().transform((value) => value || "Türkçe"),
    cevirmen: optionalText(120),
    sayfa: bookSchema.shape.pageCount,
    yil: bookSchema.shape.publishedYear,
    cilt: z.string().optional(),
    fiyat: priceField("fiyat"),
    liste_fiyati: bookSchema.shape.listPrice,
    stok: z.coerce.number({ error: "stok sayı olmalı." }).int("stok tam sayı olmalı.").min(0).max(100_000),
    satista: z.string().optional(),
    one_cikan: z.string().optional(),
    kapak: optionalText(200),
  })
  .refine((row) => row.liste_fiyati === null || row.liste_fiyati > row.fiyat, { path: ["liste_fiyati"], message: "liste_fiyati, fiyattan yüksek olmalı." })
  .transform((row) => ({
    title: row.baslik, subtitle: row.alt_baslik, isbn: row.isbn, description: row.aciklama, language: row.dil, translator: row.cevirmen, pageCount: row.sayfa, publishedYear: row.yil,
    binding: row.cilt?.toLocaleLowerCase("tr") === "ciltli" ? ("HARDCOVER" as const) : ("PAPERBACK" as const),
    price: row.fiyat, listPrice: row.liste_fiyati, isActive: yesNo(row.satista, true), isFeatured: yesNo(row.one_cikan, false),
    publisher: row.yayinevi, authors: row.yazarlar, categories: row.kategoriler, stock: row.stok, kapak: row.kapak,
  }));

export const authorSchema = z.object({ name: text("Yazar adı", 120, 2), bio: optionalText(2000) });
export const publisherSchema = z.object({ name: text("Yayınevi adı", 120, 2), description: optionalText(2000) });
export const categorySchema = z.object({
  name: text("Kategori adı", 80, 2),
  description: optionalText(500),
  parentId: z.string().optional().transform((value) => value || null).pipe(id.nullable()),
  sortOrder: z.coerce.number().int().min(0).max(999).catch(0),
});

export const stockSchema = z.object({
  mode: z.enum(["add", "set"]),
  amount: z.coerce.number({ error: "Miktar yazın." }).int("Miktar tam sayı olmalı.").min(-10_000).max(100_000),
  lowStockThreshold: z.coerce.number().int().min(0).max(1000),
  note: optionalText(200),
});
