import type { BookCard } from "@/modules/catalog/dto";

/** Rafta duran gerçek kitap. `section`: kattaki hangi raf plakasının altında durduğu. */
export type ShelfBook = BookCard & { categories: string[]; section: string | null };
/** Aramada veya favorilerde çıkan kitap; `level` kendi kategorisinin katıdır. */
export type FoundBook = BookCard & { categories: string[]; level: number | null; floor: string | null };
/** Okuma masasındaki kitap. Ayrıntı yoksa masa onu kendisi getirir. */
export type DeskBook = BookCard & { categories?: string[]; publisher?: string; description?: string; level?: number | null };

type Category = { id: string; name: string; parent: { id: string; name: string } | null };
type Floor = { level: number; name: string; isRoof?: boolean; categoryIds: string[]; sections: { name: string }[] };

/** Kitabın kendi kategorisinin katı. Koleksiyon katları (lobi, çatı) adres sayılmaz: kitap oradan her an çıkabilir. */
export const floorOf = <T extends Floor>(floors: readonly T[], categories: readonly Category[]): T | null =>
  floors.find((floor) => categories.some(({ id, parent }) => floor.categoryIds.includes(id) || (parent !== null && floor.categoryIds.includes(parent.id)))) ?? null;

/** Kattaki plakalardan kitabın altında duracağı. Bölümsüz katta null döner. */
export const sectionOf = ({ sections }: Pick<Floor, "sections">, categories: readonly Category[]): string | null =>
  sections.find(({ name }) => categories.some((category) => category.name === name || category.parent?.name === name))?.name ?? null;
