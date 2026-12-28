import { z } from "zod";
import { parsePrice, toPriceInput } from "@/lib/money";

export const SORT_OPTIONS = {
  onerilen: "Önerilen",
  "yeni-eklenen": "Yeni eklenen",
  "cok-satan": "Çok satan",
  puan: "Okur puanı",
  "fiyat-artan": "Fiyat: düşükten yükseğe",
  "fiyat-azalan": "Fiyat: yüksekten düşüğe",
  "ada-gore": "Ada göre (A-Z)",
} as const;

export type SortKey = keyof typeof SORT_OPTIONS;
export const PAGE_SIZE = 24;

export type BookFilters = {
  q?: string;
  category?: string;
  author?: string;
  publisher?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock: boolean;
  onSale: boolean;
  sort: SortKey;
  page: number;
};

const slug = z.string().regex(/^[a-z0-9-]{1,100}$/).optional().catch(undefined);
const price = z.string().optional().transform((value) => (value ? (parsePrice(value) ?? undefined) : undefined)).catch(undefined);
const flag = z.string().optional().transform((value) => value === "1").catch(false);

const schema = z.object({
  q: z.string().trim().max(100).optional().transform((value) => value || undefined).catch(undefined),
  kategori: slug,
  yazar: slug,
  yayinevi: slug,
  min: price,
  max: price,
  stok: flag,
  indirim: flag,
  sirala: z.enum(Object.keys(SORT_OPTIONS) as [SortKey, ...SortKey[]]).catch("onerilen"),
  sayfa: z.coerce.number().int().min(1).max(500).catch(1),
});

export type RawSearchParams = Record<string, string | string[] | undefined>;

/** Bozuk adres parametreleri hata vermez; yok sayılır. */
export function parseBookFilters(params: RawSearchParams): BookFilters {
  const flat = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const p = schema.parse(flat);
  return { q: p.q, category: p.kategori, author: p.yazar, publisher: p.yayinevi, minPrice: p.min, maxPrice: p.max, inStock: p.stok, onSale: p.indirim, sort: p.sirala, page: p.sayfa };
}

/** Filtreleri kısa ve kararlı bir sorgu dizesine çevirir; varsayılanlar yazılmaz. */
export function filtersToQuery(filters: Partial<BookFilters>): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("kategori", filters.category);
  if (filters.author) params.set("yazar", filters.author);
  if (filters.publisher) params.set("yayinevi", filters.publisher);
  if (filters.minPrice !== undefined) params.set("min", toPriceInput(filters.minPrice));
  if (filters.maxPrice !== undefined) params.set("max", toPriceInput(filters.maxPrice));
  if (filters.inStock) params.set("stok", "1");
  if (filters.onSale) params.set("indirim", "1");
  if (filters.sort && filters.sort !== "onerilen") params.set("sirala", filters.sort);
  if (filters.page && filters.page > 1) params.set("sayfa", String(filters.page));
  const query = params.toString();
  return query ? `?${query}` : "";
}
