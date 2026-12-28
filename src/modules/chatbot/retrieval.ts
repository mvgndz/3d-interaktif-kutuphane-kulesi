import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { ChatIntent } from "./intent";
import type { ChatBook } from "./schemas";

export const MAX_CANDIDATES = 8;

export type Candidate = ChatBook & { id: string; category: string; pageCount: number | null; description: string };

const candidateInclude = {
  authors: { include: { author: { select: { name: true } } }, orderBy: { position: "asc" } },
  categories: { include: { category: { select: { name: true } } }, orderBy: { isPrimary: "desc" } },
  inventory: { select: { quantity: true } },
} satisfies Prisma.BookInclude;

function toCandidate(book: Prisma.BookGetPayload<{ include: typeof candidateInclude }>): Candidate {
  return {
    id: book.id, slug: book.slug, title: book.title,
    author: book.authors.map(({ author }) => author.name).join(", "),
    category: book.categories.map(({ category }) => category.name).slice(0, 2).join(", "),
    price: book.price, listPrice: book.listPrice, pageCount: book.pageCount, description: book.description,
    coverImage: book.coverImage, coverColor: book.coverColor, inStock: (book.inventory?.quantity ?? 0) > 0,
  };
}

export async function loadCandidates(ids: string[]): Promise<Candidate[]> {
  if (ids.length === 0) return [];
  const rows = await db.book.findMany({ where: { id: { in: ids }, isActive: true }, include: candidateInclude });
  const byId = new Map(rows.map((row) => [row.id, toCandidate(row)]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

export async function findBookBySlug(slug: string): Promise<Candidate | null> {
  const row = await db.book.findFirst({ where: { slug, isActive: true }, include: candidateInclude });
  return row ? toCandidate(row) : null;
}

/** Her terim için puan: başlık/yazar/kategori eşleşmesi güçlü, açıklama eşleşmesi zayıf; kitabın kendi kategorisi üst kategoriden önce gelir. */
function scoreSql(intent: ChatIntent): Prisma.Sql {
  const parts = [
    ...intent.terms.map((term) => [term, 6, 2] as const),
    ...intent.contextTerms.map((term) => [term, 3, 1] as const),
  ].map(([term, strong, weak]) =>
    Prisma.sql`(CASE WHEN b."searchText" LIKE ${`%${term}%`} THEN ${strong}::int WHEN to_tsvector('turkish', b."description") @@ plainto_tsquery('turkish', ${term}) THEN ${weak}::int ELSE 0 END
      + CASE WHEN EXISTS (SELECT 1 FROM "BookCategory" bc JOIN "Category" c ON c."id" = bc."categoryId" WHERE bc."bookId" = b."id" AND c."slug" LIKE ${`%${term.replaceAll(" ", "-")}%`}) THEN ${weak}::int ELSE 0 END)`);
  return parts.length > 0 ? Prisma.join(parts, " + ") : Prisma.sql`0`;
}

/**
 * Modele gidecek adaylar yalnızca buradan çıkar: satışta, stokta ve bütçeye uygun en fazla 8 kitap.
 * `matched` false ise eşleşme yoktur ve genel seçki döner; model bunu bilir.
 */
export async function retrieveCandidates(intent: ChatIntent): Promise<{ books: Candidate[]; matched: boolean }> {
  const filters = [Prisma.sql`b."isActive"`, Prisma.sql`i."quantity" > 0`];
  if (intent.minPrice !== undefined) filters.push(Prisma.sql`b."price" >= ${intent.minPrice}`);
  if (intent.maxPrice !== undefined) filters.push(Prisma.sql`b."price" <= ${intent.maxPrice}`);
  if (intent.maxPages !== undefined) filters.push(Prisma.sql`COALESCE(b."pageCount", 0) <= ${intent.maxPages}`);
  const where = Prisma.join(filters, " AND ");
  const hasTerms = intent.terms.length + intent.contextTerms.length > 0;

  const rows = await db.$queryRaw<{ id: string; score: number }[]>`
    SELECT b."id", (${scoreSql(intent)})::int AS score
    FROM "Book" b JOIN "Inventory" i ON i."bookId" = b."id"
    WHERE ${where}
    ORDER BY score DESC, b."soldCount" DESC, b."isFeatured" DESC, b."id"
    LIMIT ${MAX_CANDIDATES}`;
  const matches = rows.filter((row) => row.score > 0);
  const matched = matches.length > 0;
  return { books: await loadCandidates((hasTerms && matched ? matches : rows).map((row) => row.id)), matched: matched || !hasTerms };
}
