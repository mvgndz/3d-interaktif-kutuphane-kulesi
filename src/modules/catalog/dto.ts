import type { Prisma } from "@/generated/prisma/client";
import type { Binding } from "@/generated/prisma/enums";
import { DAY } from "@/lib/dates";

export const bookCardInclude = {
  authors: { include: { author: { select: { name: true, slug: true } } }, orderBy: { position: "asc" } },
  inventory: { select: { quantity: true } },
} satisfies Prisma.BookInclude;

type BookCardRow = Prisma.BookGetPayload<{ include: typeof bookCardInclude }>;

/** Önbelleğe alınabilen (JSON uyumlu) kitap kartı. */
export type BookCard = {
  id: string;
  slug: string;
  title: string;
  authors: { name: string; slug: string }[];
  price: number;
  listPrice: number | null;
  coverImage: string | null;
  coverColor: string;
  pageCount: number | null;
  ratingAverage: number;
  ratingCount: number;
  stock: number;
  isNew: boolean;
};

export const toBookCard = (book: BookCardRow): BookCard => ({
  id: book.id,
  slug: book.slug,
  title: book.title,
  authors: book.authors.map(({ author }) => author),
  price: book.price,
  listPrice: book.listPrice,
  coverImage: book.coverImage,
  coverColor: book.coverColor,
  pageCount: book.pageCount,
  ratingAverage: Number(book.ratingAverage),
  ratingCount: book.ratingCount,
  stock: book.inventory?.quantity ?? 0,
  isNew: Date.now() - book.createdAt.getTime() < 30 * DAY,
});

export const authorNames = (book: Pick<BookCard, "authors">) => book.authors.map((author) => author.name).join(", ");
export const BINDING_LABELS: Record<Binding, string> = { PAPERBACK: "Karton kapak", HARDCOVER: "Ciltli" };
