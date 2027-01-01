import type { BookCrowd } from "../scene/interior/build/shelving";
import { plaqueOfBay } from "../scene/interior/build/shelving";
import type { BookAnchor, FloorPlan } from "../scene/interior/plan";
import type { ShelfBook } from "../adapters/shelf-logic";

/** Ön kapağı okura dönük kitap. `book`: raf listesindeki sırası. */
export type Face = { anchor: BookAnchor; book: number };
/** Yan yana duran sırtlar: aynı kitabın kopyaları. `instances`: süs kitaplarının dizindeki yerleri. */
export type SpineRun = { book: number; bay: number; instances: number[] };
export type ShelfLayout = { faces: Face[]; spines: SpineRun[] };
type Crowd = Pick<BookCrowd, "count" | "matrices" | "slots" | "bays" | "rows">;

/**
 * Bir kitaptan katta en çok dizilen kopya ve ön kapak. Az kitaplı katta raflar boş durmasın diye sınır gevşer;
 * ama stoktan fazla kopya hiçbir zaman dizilmez.
 */
export const limitsFor = (bookCount: number) => (bookCount < 12 ? { copies: 24, faces: 6 } : { copies: 12, faces: 3 });
/** Göz hizasından başlayarak rafların dolma sırası. */
const ROW_ORDER = [3, 2, 4, 1, 5, 0, 6];
/** Bir gözde gerçek kitapların kaplayabileceği en büyük pay; kalanı başlıksız süs cildidir. */
const BAY_SHARE = 0.5;

/** Aynı kitap her açılışta aynı yerde durur. */
export function hashOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0) / 4294967296;
}
/** Sayfa sayısından sırt kalınlığı (m). */
export const spineWidth = (pages: number | null) => Math.min(0.052, Math.max(0.021, 0.014 + (pages ?? 220) * 0.000062));

/** Rafta duracak kopya sayısı: tükenen kitabın yalnızca sergi kopyası durur. */
export const copiesOf = ({ stock }: Pick<ShelfBook, "stock">, most: number) => Math.max(1, Math.min(most, stock));

/**
 * Gerçek kitapları kata yerleştirir. Liste önem sırasındadır: ilk kitaplar kaideye, sehpaya ve nişlere; sonra her
 * gözün vitrinine ve sırtlara. Her kitap kendi bölümünün plakası altında durur. Süs ciltlerinin yeri değişmez;
 * gerçek kitap, kalınlığı en yakın ciltlerin yerine geçer.
 */
export function arrangeShelf(plan: Pick<FloorPlan, "anchors" | "shelfBays">, crowd: Crowd, plaques: readonly string[], books: readonly ShelfBook[]): ShelfLayout {
  if (books.length === 0) return { faces: [], spines: [] };
  const limit = limitsFor(books.length);
  const left = books.map((book) => copiesOf(book, limit.copies));
  const shown = books.map(() => 0);
  const faces: Face[] = [];
  const place = (anchor: BookAnchor, pool: readonly number[]) => {
    const book = pool.filter((i) => left[i]! > 0 && shown[i]! < limit.faces).toSorted((a, b) => shown[a]! - shown[b]! || a - b)[0];
    if (book === undefined) return;
    faces.push({ anchor, book });
    left[book]! -= 1;
    shown[book]! += 1;
  };
  const everyone = books.map((_, i) => i);
  const rank: Record<BookAnchor["kind"], number> = { pedestal: 0, table: 1, niche: 2, shelf: 3 };
  for (const anchor of plan.anchors.filter(({ kind }) => kind !== "shelf").toSorted((a, b) => rank[a.kind] - rank[b.kind])) place(anchor, everyone);

  /** Plakanın altında durabilecek kitaplar; bölümü plakada yazmayan kitap her gözde durabilir. */
  const poolOf = (bay: number) => {
    const plaque = plaqueOfBay(bay, plaques);
    return everyone.filter((i) => books[i]!.section === null || books[i]!.section === plaque);
  };
  const pools = plan.shelfBays.map((_, bay) => poolOf(bay));
  for (const [bay, pool] of pools.entries()) {
    // Göz hizasındaki vitrin her gözde, altındaki bir atlayarak: raf cetvelle dizilmiş gibi durmaz.
    for (const row of bay % 2 === 0 ? [3, 2] : [3]) {
      const anchor = plan.anchors.find(({ id }) => id === `raf-${bay + 1}-${row + 1}`);
      if (anchor) place(anchor, pool);
    }
  }

  const taken = new Set(faces.flatMap(({ anchor }) => crowd.slots[anchor.id] ?? []));
  const lines = new Map<string, number[]>();
  for (let i = 0; i < crowd.count; i += 1) {
    const key = `${crowd.bays[i]}-${crowd.rows[i]}`;
    (lines.get(key) ?? lines.set(key, []).get(key)!).push(i);
  }
  const used = plan.shelfBays.map(() => 0);
  const room = plan.shelfBays.map((_, bay) => ROW_ORDER.reduce((sum, row) => sum + (lines.get(`${bay}-${row}`)?.length ?? 0), 0) * BAY_SHARE);
  const widthOf = (instance: number) => Math.hypot(crowd.matrices[instance * 16]!, crowd.matrices[instance * 16 + 1]!, crowd.matrices[instance * 16 + 2]!);
  const spines: SpineRun[] = [];

  /** Gözde kalınlığı en uygun boş yeri bulur ve kopyaları yan yana dizer. */
  const shelve = (book: number, bay: number, copies: number): boolean => {
    const { id, pageCount } = books[book]!;
    const width = spineWidth(pageCount);
    const start = Math.floor(hashOf(`${id}:${bay}`) * 2);
    const rows = [...ROW_ORDER.slice(start, 2), ...ROW_ORDER.slice(0, start), ...ROW_ORDER.slice(2)];
    for (const row of rows) {
      const line = lines.get(`${bay}-${row}`) ?? [];
      let best: { at: number; cost: number } | null = null;
      for (let at = 0; at + copies <= line.length; at += 1) {
        const run = line.slice(at, at + copies);
        if (run.some((instance) => taken.has(instance))) continue;
        const cost = run.reduce((sum, instance) => sum + Math.abs(widthOf(instance) - width), 0) / copies + hashOf(`${id}:${bay}:${row}:${at}`) * 0.006;
        if (!best || cost < best.cost) best = { at, cost };
      }
      if (!best) continue;
      const instances = line.slice(best.at, best.at + copies);
      instances.forEach((instance) => taken.add(instance));
      spines.push({ book, bay, instances });
      used[bay]! += copies;
      left[book]! -= copies;
      return true;
    }
    return false;
  };
  const baysOf = (book: number) => pools.flatMap((pool, bay) => (pool.includes(book) ? [bay] : []));

  // Önce her kitap bir yer bulur; rafta hiç görünmeyen gerçek kitap kalmasın.
  for (const book of everyone) {
    const bays = baysOf(book).toSorted((a, b) => used[a]! - used[b]! || a - b);
    const copies = Math.min(Math.max(left[book]!, shown[book]! > 0 ? 0 : 1), 1 + Math.floor(hashOf(books[book]!.id) * 3));
    if (copies === 0) continue;
    // Çok kitaplı katta süs payı daralır; yer kalmadıkça hiçbir kitap dışarıda bırakılmaz.
    if (!bays.some((bay) => used[bay]! < room[bay]! && (shelve(book, bay, copies) || shelve(book, bay, 1)))) bays.some((bay) => shelve(book, bay, 1));
  }
  // Kalan kopyalar aynı bölümün öteki gözlerine dağılır.
  for (let turn = 0; turn < limit.copies; turn += 1) {
    for (const [bay, pool] of pools.entries()) {
      const book = pool.filter((i) => left[i]! > 0 && !spines.some((run) => run.book === i && run.bay === bay)).toSorted((a, b) => left[b]! - left[a]! || a - b)[0];
      if (book === undefined || used[bay]! >= room[bay]!) continue;
      const copies = Math.min(left[book]!, 1 + Math.floor(hashOf(`${books[book]!.id}:${turn}`) * 3));
      if (!shelve(book, bay, copies)) shelve(book, bay, 1);
    }
  }
  return { faces, spines };
}
