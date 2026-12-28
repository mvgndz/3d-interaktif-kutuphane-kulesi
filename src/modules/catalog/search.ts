import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { foldTurkish } from "@/lib/text";
import { bookCardInclude, toBookCard, type BookCard } from "./dto";
import { PAGE_SIZE, type BookFilters, type SortKey } from "./filters";

export type SearchResult = { books: BookCard[]; total: number; page: number; pageCount: number; isFuzzy: boolean };

const ORDER_BY: Record<Exclude<SortKey, "onerilen">, Prisma.Sql> = {
  "yeni-eklenen": Prisma.sql`b."createdAt" DESC`,
  "cok-satan": Prisma.sql`b."soldCount" DESC`,
  puan: Prisma.sql`b."ratingAverage" DESC, b."ratingCount" DESC`,
  "fiyat-artan": Prisma.sql`b."price" ASC`,
  "fiyat-azalan": Prisma.sql`b."price" DESC`,
  "ada-gore": Prisma.sql`b."searchText" ASC`,
};

/** LIKE joker karakterleri foldTurkish ile zaten elenir; yine de parametre olarak bağlanır. */
const contains = (token: string) => Prisma.sql`b."searchText" LIKE ${`%${token}%`}`;

function conditions(filters: BookFilters, textCondition: Prisma.Sql | null): Prisma.Sql {
  const where: Prisma.Sql[] = [Prisma.sql`b."isActive"`];
  if (textCondition) where.push(textCondition);
  if (filters.category) {
    where.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "BookCategory" bc JOIN "Category" c ON c."id" = bc."categoryId" LEFT JOIN "Category" p ON p."id" = c."parentId"
      WHERE bc."bookId" = b."id" AND (c."slug" = ${filters.category} OR p."slug" = ${filters.category}))`);
  }
  if (filters.author) {
    where.push(Prisma.sql`EXISTS (SELECT 1 FROM "BookAuthor" ba JOIN "Author" a ON a."id" = ba."authorId" WHERE ba."bookId" = b."id" AND a."slug" = ${filters.author})`);
  }
  if (filters.publisher) {
    where.push(Prisma.sql`b."publisherId" = (SELECT "id" FROM "Publisher" WHERE "slug" = ${filters.publisher})`);
  }
  if (filters.minPrice !== undefined) where.push(Prisma.sql`b."price" >= ${filters.minPrice}`);
  if (filters.maxPrice !== undefined) where.push(Prisma.sql`b."price" <= ${filters.maxPrice}`);
  if (filters.inStock) where.push(Prisma.sql`i."quantity" > 0`);
  if (filters.onSale) where.push(Prisma.sql`b."listPrice" IS NOT NULL`);
  return Prisma.join(where, " AND ");
}

async function run(filters: BookFilters, text: { condition: Prisma.Sql; rank: Prisma.Sql } | null) {
  const where = conditions(filters, text?.condition ?? null);
  const order =
    filters.sort === "onerilen"
      ? Prisma.sql`(i."quantity" > 0) DESC, ${text ? Prisma.sql`${text.rank},` : Prisma.empty} b."isFeatured" DESC, b."soldCount" DESC, b."createdAt" DESC`
      : ORDER_BY[filters.sort];
  const from = Prisma.sql`FROM "Book" b JOIN "Inventory" i ON i."bookId" = b."id" WHERE ${where}`;
  const [rows, counts] = await Promise.all([
    db.$queryRaw<{ id: string }[]>`SELECT b."id" ${from} ORDER BY ${order}, b."id" LIMIT ${PAGE_SIZE} OFFSET ${(filters.page - 1) * PAGE_SIZE}`,
    db.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${from}`,
  ]);
  return { ids: rows.map((row) => row.id), total: counts[0]?.total ?? 0 };
}

export async function getBookCardsByIds(ids: string[]): Promise<BookCard[]> {
  if (ids.length === 0) return [];
  const rows = await db.book.findMany({ where: { id: { in: ids } }, include: bookCardInclude });
  const byId = new Map(rows.map((row) => [row.id, toBookCard(row)]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/**
 * Katalog araması. Önce tüm kelimeleri içeren kitaplar aranır (trigram indeksi kullanır);
 * sonuç yoksa yazım hatasına dayanıklı benzerlik aramasına geçilir.
 */
export async function searchBooks(filters: BookFilters): Promise<SearchResult> {
  const query = filters.q ? foldTurkish(filters.q) : "";
  let isFuzzy = false;
  let result: { ids: string[]; total: number };

  if (filters.q && !query) {
    result = { ids: [], total: 0 };
  } else if (query) {
    const tokens = [...new Set(query.split(" "))].slice(0, 8);
    result = await run(filters, {
      condition: Prisma.join(tokens.map(contains), " AND "),
      // Metin başlıkla başladığı için erken eşleşme başlık eşleşmesidir.
      rank: Prisma.sql`COALESCE(NULLIF(position(${query} IN b."searchText"), 0), 100000) ASC, word_similarity(${query}, b."searchText") DESC`,
    });
    if (result.total === 0 && query.length >= 4) {
      isFuzzy = true;
      const similarity = Prisma.sql`word_similarity(${query}, b."searchText")`;
      result = await run(filters, { condition: Prisma.sql`${similarity} >= 0.45`, rank: Prisma.sql`${similarity} DESC` });
    }
  } else {
    result = await run(filters, null);
  }

  return {
    books: await getBookCardsByIds(result.ids),
    total: result.total,
    page: filters.page,
    pageCount: Math.max(1, Math.ceil(result.total / PAGE_SIZE)),
    isFuzzy: isFuzzy && result.total > 0,
  };
}
