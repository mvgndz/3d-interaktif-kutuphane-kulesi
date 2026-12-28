import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { cachedCatalog } from "@/lib/cache";
import { db } from "@/lib/db";
import { bookCardInclude, toBookCard, type BookCard } from "./dto";

const listCards = async (where: Prisma.BookWhereInput, orderBy: Prisma.BookOrderByWithRelationInput[], take: number) =>
  (await db.book.findMany({ where: { isActive: true, ...where }, orderBy, take, include: bookCardInclude })).map(toBookCard);

const IN_STOCK: Prisma.BookWhereInput = { inventory: { quantity: { gt: 0 } } };

export async function loadHomeSections() {
  const [featured, newArrivals, bestsellers, onSale] = await Promise.all([
    listCards({ isFeatured: true, ...IN_STOCK }, [{ updatedAt: "desc" }], 12),
    listCards({}, [{ createdAt: "desc" }, { id: "desc" }], 18),
    listCards({ soldCount: { gt: 0 } }, [{ soldCount: "desc" }, { id: "asc" }], 6),
    listCards({ listPrice: { not: null }, ...IN_STOCK }, [{ updatedAt: "desc" }], 16),
  ]);
  return { featured, newArrivals, bestsellers, onSale };
}
export const getHomeSections = cachedCatalog("home", loadHomeSections);

export type CategoryNode = { id: string; name: string; slug: string; description: string | null; bookCount: number; children: Omit<CategoryNode, "children">[] };

/** Üst kategori sayısı alt kategorilerdeki kitapları da kapsar; aynı kitap bir kez sayılır. */
export async function loadCategoryTree(): Promise<CategoryNode[]> {
  const [categories, counts] = await Promise.all([
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.$queryRaw<{ id: string; total: number }[]>`
      SELECT c."id", count(DISTINCT b."id")::int AS total
      FROM "Category" c
      LEFT JOIN "Category" child ON child."parentId" = c."id"
      JOIN "BookCategory" bc ON bc."categoryId" IN (c."id", child."id")
      JOIN "Book" b ON b."id" = bc."bookId" AND b."isActive"
      GROUP BY c."id"`,
  ]);
  const totals = new Map(counts.map((row) => [row.id, row.total]));
  const node = ({ id, name, slug, description }: (typeof categories)[number]) => ({ id, name, slug, description, bookCount: totals.get(id) ?? 0 });
  return categories
    .filter((category) => category.parentId === null)
    .map((category) => ({ ...node(category), children: categories.filter((child) => child.parentId === category.id).map(node) }));
}
export const getCategoryTree = cachedCatalog("category-tree", loadCategoryTree);

/** Ana sayfadaki kategori vitrinleri: kitabı olan her üst kategoriden üç kapak. */
export const getCategoryShowcase = cachedCatalog("category-showcase", async () => {
  const parents = (await loadCategoryTree()).filter((category) => category.bookCount > 0);
  return Promise.all(
    parents.slice(0, 4).map(async (category) => ({
      ...category,
      books: await listCards(
        { categories: { some: { category: { OR: [{ id: category.id }, { parentId: category.id }] } } } },
        [{ isFeatured: "desc" }, { soldCount: "desc" }, { id: "asc" }],
        3,
      ),
    })),
  );
});

export type Facet = { name: string; slug: string; bookCount: number };

const loadFacets = async (): Promise<{ authors: Facet[]; publishers: Facet[] }> => {
  const activeBooks = { where: { isActive: true } };
  const [authors, publishers] = await Promise.all([
    db.author.findMany({
      where: { books: { some: { book: { isActive: true } } } },
      orderBy: { name: "asc" },
      select: { name: true, slug: true, _count: { select: { books: { where: { book: { isActive: true } } } } } },
    }),
    db.publisher.findMany({
      where: { books: { some: { isActive: true } } },
      orderBy: { name: "asc" },
      select: { name: true, slug: true, _count: { select: { books: activeBooks } } },
    }),
  ]);
  const toFacet = (row: { name: string; slug: string; _count: { books: number } }) => ({ name: row.name, slug: row.slug, bookCount: row._count.books });
  return { authors: authors.map(toFacet), publishers: publishers.map(toFacet) };
};
export const getFacets = cachedCatalog("facets", loadFacets);

export async function loadBookDetail(slug: string) {
  const book = await db.book.findFirst({
    where: { slug, isActive: true },
    include: {
      ...bookCardInclude,
      authors: { include: { author: true }, orderBy: { position: "asc" } },
      publisher: true,
      categories: { include: { category: { include: { parent: true } } }, orderBy: { isPrimary: "desc" } },
    },
  });
  if (!book) return null;
  const primary = book.categories[0]?.category;
  return {
    ...toBookCard(book),
    subtitle: book.subtitle,
    isbn: book.isbn,
    description: book.description,
    language: book.language,
    translator: book.translator,
    publishedYear: book.publishedYear,
    binding: book.binding,
    updatedAt: book.updatedAt.toISOString(),
    publisher: { name: book.publisher.name, slug: book.publisher.slug },
    authorDetails: book.authors.map(({ author }) => ({ name: author.name, slug: author.slug, bio: author.bio })),
    categories: book.categories.map(({ category }) => ({ id: category.id, name: category.name, slug: category.slug })),
    breadcrumb: primary
      ? [...(primary.parent ? [{ name: primary.parent.name, slug: primary.parent.slug }] : []), { name: primary.name, slug: primary.slug }]
      : [],
  };
}
export type BookDetail = NonNullable<Awaited<ReturnType<typeof loadBookDetail>>>;
export const getBookDetail = cache(cachedCatalog("book-detail", loadBookDetail));

/** Aynı kategoriden veya yazardan, stokta olan kitaplar. */
export const getSimilarBooks = cachedCatalog("similar", async (bookId: string, categoryIds: string[], authorSlugs: string[]): Promise<BookCard[]> =>
  listCards(
    {
      id: { not: bookId },
      ...IN_STOCK,
      OR: [{ categories: { some: { categoryId: { in: categoryIds } } } }, { authors: { some: { author: { slug: { in: authorSlugs } } } } }],
    },
    [{ soldCount: "desc" }, { isFeatured: "desc" }, { createdAt: "desc" }],
    6,
  ),
);

export const getAuthor = cache(cachedCatalog("author", (slug: string) => db.author.findUnique({ where: { slug }, select: { name: true, slug: true, bio: true } })));
export const getPublisher = cache(cachedCatalog("publisher", (slug: string) => db.publisher.findUnique({ where: { slug }, select: { name: true, slug: true, description: true } })));
export const getCategory = cache(async (slug: string) => {
  const tree = await getCategoryTree();
  for (const parent of tree) {
    if (parent.slug === slug) return { ...parent, parent: null };
    const child = parent.children.find((item) => item.slug === slug);
    if (child) return { ...child, children: [], parent: { name: parent.name, slug: parent.slug } };
  }
  return null;
});

export const getSitemapEntries = cachedCatalog("sitemap", async () => {
  const [books, authors, publishers, categories] = await Promise.all([
    db.book.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true }, orderBy: { createdAt: "asc" }, take: 45_000 }),
    db.author.findMany({ where: { books: { some: { book: { isActive: true } } } }, select: { slug: true, updatedAt: true } }),
    db.publisher.findMany({ where: { books: { some: { isActive: true } } }, select: { slug: true, updatedAt: true } }),
    db.category.findMany({ select: { slug: true, updatedAt: true } }),
  ]);
  const map = (prefix: string, rows: { slug: string; updatedAt: Date }[]) => rows.map((row) => ({ path: `${prefix}/${row.slug}`, updatedAt: row.updatedAt.toISOString() }));
  return [...map("/kategori", categories), ...map("/kitap", books), ...map("/yazar", authors), ...map("/yayinevi", publishers)];
}, 3600);
