import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { cachedCatalog } from "@/lib/cache";
import { db } from "@/lib/db";
import { bookCardInclude, toBookCard } from "@/modules/catalog/dto";
import { parseBookFilters } from "@/modules/catalog/filters";
import { searchBooks } from "@/modules/catalog/search";
import { floorOf, sectionOf, type FoundBook, type ShelfBook } from "./shelf-logic";
import { COLLECTIONS, getTowerFloors } from "./queries";

/** Bir katta rafa dizilen en çok kitap; fazlası aramayla ve kategori sayfasıyla bulunur. */
const SHELF_LIMIT = 400;
const SEARCH_LIMIT = 10;
const MATES_LIMIT = 12;

const include = { ...bookCardInclude, categories: { select: { category: { select: { id: true, name: true, parent: { select: { id: true, name: true } } } } } } } satisfies Prisma.BookInclude;
type Row = Prisma.BookGetPayload<{ include: typeof include }>;
const categoriesOf = (row: Row) => row.categories.map(({ category }) => category);
const namesOf = (row: Row) => categoriesOf(row).map(({ name }) => name);

/** Katın rafındaki gerçek kitaplar; öne çıkan, çok satan ve stoktakiler önce gelir. */
export async function loadShelf(level: number): Promise<ShelfBook[]> {
  const floor = (await getTowerFloors()).find((item) => item.level === level);
  if (!floor) return [];
  const ids = floor.categoryIds;
  const source = ids.length > 0
    ? { where: { categories: { some: { category: { OR: [{ id: { in: ids } }, { parentId: { in: ids } }] } } } }, orderBy: [{ isFeatured: "desc" }, { soldCount: "desc" }, { id: "asc" }] } satisfies Pick<Prisma.BookFindManyArgs, "where" | "orderBy">
    : COLLECTIONS[floor.collection ?? "arrivals"];
  const rows = await db.book.findMany({ where: { isActive: true, ...source.where }, orderBy: source.orderBy, take: SHELF_LIMIT, include });
  const books = rows.map((row): ShelfBook => ({ ...toBookCard(row), categories: namesOf(row), section: sectionOf(floor, categoriesOf(row)) }));
  return [...books.filter(({ stock }) => stock > 0), ...books.filter(({ stock }) => stock <= 0)];
}
export const getShelf = cachedCatalog("tower-shelf", loadShelf);

async function locate(rows: readonly Row[]): Promise<FoundBook[]> {
  const floors = await getTowerFloors();
  return rows.map((row) => {
    const floor = floorOf(floors, categoriesOf(row));
    return { ...toBookCard(row), categories: namesOf(row), level: floor?.level ?? null, floor: floor?.name ?? null };
  });
}

/** Verilen sırayla yayındaki kitaplar; yayından kalkanlar listeden düşer. */
export async function loadBooks(ids: readonly string[]): Promise<FoundBook[]> {
  if (ids.length === 0) return [];
  const rows = await db.book.findMany({ where: { id: { in: [...ids] }, isActive: true }, include });
  const byId = new Map((await locate(rows)).map((book) => [book.id, book]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** Mağazanın kendi araması (yazım hatasına dayanıklı); her sonuca kulede durduğu kat eklenir. */
export async function searchTower(query: string): Promise<{ books: FoundBook[]; total: number }> {
  const { books, total } = await searchBooks(parseBookFilters({ q: query }));
  return { books: await loadBooks(books.slice(0, SEARCH_LIMIT).map(({ id }) => id)), total };
}

/** Aynı rafın öteki kitapları: kitabın kendi bölümünden, stoktakiler önce. */
export async function loadShelfMates(id: string): Promise<FoundBook[]> {
  const own = await db.bookCategory.findMany({ where: { bookId: id }, select: { categoryId: true } });
  const rows = await db.book.findMany({
    where: { isActive: true, id: { not: id }, categories: { some: { categoryId: { in: own.map(({ categoryId }) => categoryId) } } } },
    orderBy: [{ isFeatured: "desc" }, { soldCount: "desc" }, { id: "asc" }], take: MATES_LIMIT * 2, include,
  });
  const books = await locate(rows);
  return [...books.filter(({ stock }) => stock > 0), ...books.filter(({ stock }) => stock <= 0)].slice(0, MATES_LIMIT);
}
export const getShelfMates = cachedCatalog("tower-mates", loadShelfMates);
