import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { cachedCatalog } from "@/lib/cache";
import { db } from "@/lib/db";
import { bookCardInclude, toBookCard } from "@/modules/catalog/dto";
import { loadCategoryTree } from "@/modules/catalog/queries";
import { resolveThemeForSection, type ThemeId } from "../themes/registry";
import { blend, rank, themesOf, wrapParcels, type Intent, type Parcel, type TowerBook } from "./picks-logic";
import { getTowerFloors } from "./queries";
import { loadBooks } from "./shelves";

const POOL = 150;
export const PICK_COUNT = 3;

const include = { ...bookCardInclude, publisher: { select: { name: true } }, categories: { include: { category: { select: { name: true } } } } } satisfies Prisma.BookInclude;
const toTowerBook = (book: Prisma.BookGetPayload<{ include: typeof include }>): TowerBook => ({
  ...toBookCard(book), publisher: book.publisher.name, description: book.description, categories: book.categories.map(({ category }) => category.name),
});
const loadPool = async (where: Prisma.BookWhereInput) =>
  (await db.book.findMany({ where: { isActive: true, ...where }, orderBy: [{ isFeatured: "desc" }, { soldCount: "desc" }, { id: "asc" }], take: POOL, include })).map(toTowerBook);

type Tagged = { theme: ThemeId; books: TowerBook[] };

/** Bir temanın rafı: adı o temaya çıkan kategoriler; tanınmayan alt kategori üst kategorisinin temasını alır. */
export async function loadThemeShelf(theme: ThemeId): Promise<Tagged> {
  const ids = (await loadCategoryTree()).flatMap((parent) => {
    const own = resolveThemeForSection(parent.name);
    return [...(own === theme && parent.children.length === 0 ? [parent.id] : []), ...parent.children.filter((child) => (resolveThemeForSection(child.name) ?? own) === theme).map((child) => child.id)];
  });
  return { theme, books: ids.length > 0 ? await loadPool({ categories: { some: { categoryId: { in: ids } } } }) : [] };
}

export async function loadPicks(trail: Intent[]): Promise<TowerBook[]> {
  const shelves = await Promise.all([...new Set(trail.flatMap(themesOf))].map(loadThemeShelf));
  const tags = new Map<string, Set<ThemeId>>();
  for (const { theme, books } of shelves) for (const { id } of books) tags.set(id, (tags.get(id) ?? new Set()).add(theme));
  const all = new Map(shelves.flatMap(({ books }) => books).map((book) => [book.id, book]));
  // Raflarda yeterli kitap yoksa mağazanın geri kalanından tamamlanır; uydurma kitap gösterilmez.
  if (all.size < PICK_COUNT) for (const book of await loadPool({})) all.set(book.id, book);
  const pool = [...all.values()];
  return blend(trail.map((intent) => rank(pool, intent, (book) => themesOf(intent).find((theme) => tags.get(book.id)?.has(theme)) ?? null)), PICK_COUNT);
}
export const getPicks = cachedCatalog("tower-picks", loadPicks);

/** Katın kendi kategorilerinden paketler; lobide bütün mağaza karışır. */
export async function loadParcels(level: number, turn: number): Promise<Parcel[]> {
  const ids = (await getTowerFloors()).find((floor) => floor.level === level)?.categoryIds ?? [];
  const pool = await loadPool(ids.length > 0 ? { categories: { some: { category: { OR: [{ id: { in: ids } }, { parentId: { in: ids } }] } } } } : {});
  return wrapParcels(pool, turn);
}
export const getParcels = cachedCatalog("tower-parcels", loadParcels);

const loadTowerBook = async (where: Prisma.BookWhereInput): Promise<(TowerBook & { level: number | null }) | null> => {
  const book = (await loadPool(where))[0];
  return book ? { ...book, level: (await loadBooks([book.id]))[0]?.level ?? null } : null;
};
export const getTowerBook = cachedCatalog("tower-book", (id: string) => loadTowerBook({ id }));
export const getTowerBookBySlug = cachedCatalog("tower-book-slug", (slug: string) => loadTowerBook({ slug }));
