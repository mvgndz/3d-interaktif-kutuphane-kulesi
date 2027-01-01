import type { BookCard } from "@/modules/catalog/dto";
import type { ThemeId } from "../themes/registry";
import type { CategoryNode } from "@/modules/catalog/queries";

/** Lobi dâhil kulenin kat sınırları. */
export const MIN_FLOORS = 4;
export const MAX_FLOORS = 6;

/** Kategori taşımayan katların gösterdiği koleksiyon. */
export type CollectionKey = "bestsellers" | "featured" | "arrivals" | "onSale";

type Section = { id: string; name: string; slug: string };

/** Bir kata düşen gerçek kategoriler. Lobi ve koleksiyon katları burada yer almaz. */
export type CategoryFloor = {
  name: string;
  description: string | null;
  /** Kitap sorgusunda kullanılacak kategoriler (alt kategorileri sorgu kendisi ekler). */
  roots: Section[];
  /** Kat panelinde bağlantı olarak görünen bölümler. */
  sections: Section[];
};

/** Tarayıcıya giden kat verisi. */
export type TowerFloor = {
  /** 1: lobi */
  level: number;
  name: string;
  description: string | null;
  bookCount: number;
  /** Katın tümünü listeleyen sayfa; birleşik katta tek sayfa yoktur, bölümler kendi bağlantısını taşır. */
  href: string | null;
  sections: { name: string; href: string }[];
  books: BookCard[];
  /** Kattaki üst kategoriler; lobide ve koleksiyon katlarında boştur. */
  categoryIds: string[];
  /** Kategori yerine koleksiyon taşıyan katlarda. */
  collection?: CollectionKey;
  /** Yayındaki kitapların en düşük ve en yüksek fiyatı (kuruş). */
  priceRange: { min: number; max: number } | null;
  /** Kulenin açık tacı; kategori değil, gerçek bir koleksiyon taşır. */
  isRoof?: boolean;
  /** Tematik köşe (bkz. themes/registry.ts). */
  theme: ThemeId;
};

type Group = { nodes: CategoryNode[]; weight: number };

const toSection = ({ id, name, slug }: Section): Section => ({ id, name, slug });

/** Az sayıda üst kategori varsa en kalabalığı alt kategorilerine ayırır. */
function splitLargest(groups: Group[]): boolean {
  const candidates = groups
    .map((group, index) => ({ index, node: group.nodes[0]! }))
    .map(({ index, node }) => ({ index, node, children: node.children.filter((child) => child.bookCount > 0) }))
    // Alt kategoriye girmemiş kitabı olan üst kategori bölünmez; o kitaplar kulede görünmez olurdu.
    .filter(({ node, children }) => children.length > 1 && children.reduce((sum, child) => sum + child.bookCount, 0) >= node.bookCount)
    .toSorted((a, b) => b.node.bookCount - a.node.bookCount);
  const target = candidates[0];
  if (!target) return false;
  groups.splice(target.index, 1, ...target.children.map((child) => ({ nodes: [{ ...child, children: [] }], weight: child.bookCount })));
  return true;
}

/** Fazla kategori varsa komşu iki en küçük grubu aynı katta buluşturur; vitrindeki sıra korunur. */
function mergeSmallest(groups: Group[]) {
  let best = 0;
  for (let i = 1; i < groups.length - 1; i += 1) {
    if (groups[i]!.weight + groups[i + 1]!.weight < groups[best]!.weight + groups[best + 1]!.weight) best = i;
  }
  const [left, right] = groups.slice(best, best + 2) as [Group, Group];
  groups.splice(best, 2, { nodes: [...left.nodes, ...right.nodes], weight: left.weight + right.weight });
}

/** Mağazanın gerçek kategori ağacını katlara dağıtır. Ad uydurulmaz; birleşen katın adı kategorilerinden oluşur. */
export function planCategoryFloors(tree: CategoryNode[]): CategoryFloor[] {
  const groups: Group[] = tree.filter((node) => node.bookCount > 0).map((node) => ({ nodes: [node], weight: node.bookCount }));
  while (groups.length > 0 && groups.length < MIN_FLOORS - 1 && splitLargest(groups));
  while (groups.length > MAX_FLOORS - 1) mergeSmallest(groups);
  return groups.map(({ nodes }) => ({
    name: nodes.map((node) => node.name).join(" & "),
    description: nodes.length === 1 ? nodes[0]!.description : null,
    roots: nodes.map(toSection),
    sections: nodes.flatMap((node) => (nodes.length > 1 ? [node] : node.children.filter((child) => child.bookCount > 0))).map(toSection),
  }));
}
