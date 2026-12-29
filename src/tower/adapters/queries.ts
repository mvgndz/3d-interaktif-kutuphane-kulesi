import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { cachedCatalog } from "@/lib/cache";
import { db } from "@/lib/db";
import { bookCardInclude, toBookCard } from "@/modules/catalog/dto";
import { loadCategoryTree } from "@/modules/catalog/queries";
import { assignThemes } from "../themes/registry";
import { MIN_FLOORS, planCategoryFloors, type TowerFloor } from "./floors";

const BOOKS_PER_FLOOR = 6;
/** Lobi seçkisi bundan az kitapla açılmaz, sıradaki koleksiyona geçilir. */
const MIN_LOBBY_BOOKS = 4;

type Shelf = { where: Prisma.BookWhereInput; orderBy: Prisma.BookOrderByWithRelationInput[] };
type Collection = Shelf & { name: string; description: string; href: string };

const COLLECTIONS = {
  bestsellers: { name: "Çok Satanlar", description: "Okurlarımızın en çok aldığı kitaplar.", href: "/kitaplar?sirala=cok-satan", where: { soldCount: { gt: 0 } }, orderBy: [{ soldCount: "desc" }, { id: "asc" }] },
  featured: { name: "Öne Çıkanlar", description: "Bugünlerde rafın önüne koyduğumuz kitaplar.", href: "/kitaplar", where: { isFeatured: true }, orderBy: [{ updatedAt: "desc" }, { id: "asc" }] },
  arrivals: { name: "Yeni Gelenler", description: "Rafa en son giren kitaplar.", href: "/kitaplar?sirala=yeni-eklenen", where: {}, orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
  onSale: { name: "İndirimdekiler", description: "Fiyatı düşen kitaplar.", href: "/kitaplar?indirim=1", where: { listPrice: { not: null } }, orderBy: [{ updatedAt: "desc" }, { id: "asc" }] },
} satisfies Record<string, Collection>;

const loadShelf = async ({ where, orderBy }: Shelf) => {
  const active = { isActive: true, ...where };
  const [bookCount, books] = await Promise.all([
    db.book.count({ where: active }),
    db.book.findMany({ where: active, orderBy, take: BOOKS_PER_FLOOR, include: bookCardInclude }),
  ]);
  return { bookCount, books: books.map(toBookCard) };
};

type Draft = Omit<TowerFloor, "level" | "theme">;

const loadCollection = async (collection: Collection): Promise<Draft> => ({
  name: collection.name, description: collection.description, href: collection.href, sections: [], categoryIds: [], ...(await loadShelf(collection)),
});

async function loadLobby(): Promise<{ floor: Draft; source: Collection }> {
  for (const source of [COLLECTIONS.bestsellers, COLLECTIONS.featured]) {
    const floor = await loadCollection(source);
    if (floor.bookCount >= MIN_LOBBY_BOOKS) return { floor, source };
  }
  return { floor: await loadCollection(COLLECTIONS.arrivals), source: COLLECTIONS.arrivals };
}

/**
 * Kulenin katları: altta lobi, üstünde mağazanın gerçek kategorileri. Kategori sayısı yetmezse
 * boşluk uydurma kategoriyle değil, kitabı olan koleksiyonlarla dolar. Katalog boşsa kule açılmaz.
 */
export async function loadTowerFloors(): Promise<TowerFloor[]> {
  const [lobby, plans] = await Promise.all([loadLobby(), loadCategoryTree().then(planCategoryFloors)]);
  if (lobby.floor.bookCount === 0) return [];

  const drafts: Draft[] = [
    { ...lobby.floor, name: `Lobi & ${lobby.floor.name}` },
    ...(await Promise.all(
      plans.map(async ({ roots, sections, name, description }): Promise<Draft> => {
        const ids = roots.map((root) => root.id);
        const shelf = await loadShelf({
          where: { categories: { some: { category: { OR: [{ id: { in: ids } }, { parentId: { in: ids } }] } } } },
          orderBy: [{ isFeatured: "desc" }, { soldCount: "desc" }, { id: "asc" }],
        });
        return { name, description, categoryIds: ids, href: roots.length === 1 ? `/kategori/${roots[0]!.slug}` : null, sections: sections.map((section) => ({ name: section.name, href: `/kategori/${section.slug}` })), ...shelf };
      }),
    )),
  ];
  for (const collection of [COLLECTIONS.arrivals, COLLECTIONS.onSale, COLLECTIONS.featured]) {
    if (drafts.length >= MIN_FLOORS) break;
    if (collection === lobby.source) continue;
    const floor = await loadCollection(collection);
    if (floor.bookCount > 0) drafts.push(floor);
  }
  const themes = assignThemes(drafts);
  return drafts.map((draft, index) => ({ ...draft, level: index + 1, theme: themes[index]! }));
}

export const getTowerFloors = cachedCatalog("tower-floors", loadTowerFloors);
