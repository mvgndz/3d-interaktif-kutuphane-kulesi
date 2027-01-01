import { DataArrayTexture, Vector3, type WebGLRenderer } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { floorOf, sectionOf, type ShelfBook } from "@/tower/adapters/shelf-logic";
import { AUDIO } from "@/tower/audio/config";
import { coverMatrix } from "@/tower/books/book-display";
import { clothTone, paintClothCover, wrapText } from "@/tower/books/cover-art";
import { COVER_CAPACITY, CoverManager, coverUrl, type CoverBook } from "@/tower/books/cover-manager";
import { createLocalFavorites, FAVORITES_KEY, MAX_FAVORITES, parseFavorites } from "@/tower/books/favorites";
import { LruSlots } from "@/tower/books/lru-slots";
import { arrangeShelf, limitsFor, spineWidth } from "@/tower/books/shelf-layout";
import { createRandom } from "@/tower/scene/random";
import { finish } from "@/tower/scene/tasks";
import { layoutBooks, plaqueOfBay } from "@/tower/scene/interior/build/shelving";
import { createFloorPlan } from "@/tower/scene/interior/plan";
import { createRoofPlan } from "@/tower/scene/interior/roof-plan";
import { createProfile, SHELF_BAYS } from "@/tower/scene/tower/profile";
import { addressOf, parseBook } from "@/tower/ui/use-tower-address";

describe("yer sınırı (LRU)", () => {
  it("dolunca en uzun süredir kullanılmayanı çıkarır; yeniden kullanılan öne geçer", () => {
    const gone: string[] = [];
    const slots = new LruSlots<string>(3, (key) => gone.push(key));
    for (const key of ["a", "b", "c", "a", "d"]) slots.acquire(key);
    expect(gone).toEqual(["b"]);
    expect(slots.size).toBe(3);
    expect(slots.acquire("a")?.isNew).toBe(false);
  });
  it("ekrandaki katın kayıtlarını bırakmaz; hepsi sabitse yer vermez", () => {
    const slots = new LruSlots<string>(2);
    slots.acquire("a");
    slots.acquire("b");
    slots.pin(["a"]);
    slots.acquire("c");
    expect(slots.get("a")).not.toBeNull();
    expect(slots.get("b")).toBeNull();
    slots.pin(["a", "c"]);
    expect(slots.acquire("d")).toBeNull();
  });
});

describe("kapak dokuları", () => {
  const context = { measureText: (text: string) => ({ width: text.length * 8 }), drawImage: vi.fn(), fillText: vi.fn(), fillRect: vi.fn(), strokeRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn() };
  beforeEach(() => {
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => context }), fonts: { load: () => Promise.resolve([]) } });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });
  const book = (i: number, coverImage: string | null = `/covers/${i}.webp`): CoverBook => ({ id: `kitap${i}`, title: `Kitap ${i}`, authors: [{ name: "Gerçek Yazar" }], coverColor: "#7a5230", coverImage });
  const gpu = () => ({ copyTextureToTexture: vi.fn() });
  const settle = async (covers: CoverManager) => {
    for (let i = 0; i < 400 && !covers.isIdle; i += 1) { await Promise.resolve(); await new Promise((done) => setTimeout(done, 0)); covers.run(); }
    expect(covers.isIdle).toBe(true);
  };

  it("yalnızca istenen katın kapaklarını yükler; karede en çok iki kapak gönderir, küçük katmanları bir kez üretir", async () => {
    const load = vi.fn(async () => ({ width: 200, height: 300, close: vi.fn() }) as unknown as ImageBitmap);
    const covers = new CoverManager(192, 8, load);
    const renderer = gpu();
    covers.connect(renderer as unknown as WebGLRenderer);
    expect(load).not.toHaveBeenCalled();
    covers.show([1, 2, 3, 4, 5].map((i) => book(i)));
    await settle(covers);
    expect(load).toHaveBeenCalledTimes(5);
    expect(covers.readyCount).toBe(5);
    expect(renderer.copyTextureToTexture).toHaveBeenCalledTimes(5);
    expect(new Set([1, 2, 3, 4, 5].map((i) => covers.layerOf(`kitap${i}`))).size).toBe(5);
    covers.show([1, 2].map((i) => book(i)));
    await settle(covers);
    expect(load).toHaveBeenCalledTimes(5);
  });

  it("kat değiştikçe bellek büyümez: eskiler çıkar, tek doku kalır ve kapanışta bırakılır", async () => {
    const bitmaps: { close: ReturnType<typeof vi.fn> }[] = [];
    const load = async () => { const bitmap = { width: 200, height: 300, close: vi.fn() }; bitmaps.push(bitmap); return bitmap as unknown as ImageBitmap; };
    const covers = new CoverManager(192, 6, load);
    const dispose = vi.spyOn(covers.texture, "dispose");
    const release = covers.connect(gpu() as unknown as WebGLRenderer);
    const bytes = covers.bytes;
    for (let floor = 0; floor < 5; floor += 1) {
      covers.show([0, 1, 2, 3].map((i) => book(floor * 10 + i)));
      await settle(covers);
      expect(covers.readyCount).toBeLessThanOrEqual(6);
      expect([0, 1, 2, 3].every((i) => covers.layerOf(`kitap${floor * 10 + i}`) !== null)).toBe(true);
    }
    expect(covers.layerOf("kitap0")).toBeNull();
    expect(covers.bytes).toBe(bytes);
    expect(covers.texture).toBeInstanceOf(DataArrayTexture);
    expect(bitmaps.every(({ close }) => close.mock.calls.length === 1)).toBe(true);
    release();
    expect(dispose).toHaveBeenCalledOnce();
    expect(covers.readyCount).toBe(0);
  });

  it("görseli eksik veya bozuk kitap gerçek adı ve yazarıyla bez cilt alır", async () => {
    const covers = new CoverManager(192, 4, async () => { throw new Error("404"); });
    covers.connect(gpu() as unknown as WebGLRenderer);
    covers.show([book(1), book(2, null)]);
    await settle(covers);
    expect(covers.readyCount).toBe(2);
    const written = context.fillText.mock.calls.map(([text]) => text as string).join(" ");
    for (const text of ["Kitap 1", "Kitap 2", "Gerçek Yazar"]) expect(written).toContain(text);
  });

  it("bellek tavanı ve adres: kapaklar aynı sunucudan, küçük boyda gelir", () => {
    expect(new CoverManager(256).bytes / 1024 ** 2).toBeLessThan(34);
    expect(COVER_CAPACITY).toBeLessThanOrEqual(64);
    expect(coverUrl("/covers/dava.webp", 256)).toBe("/_next/image?url=%2Fcovers%2Fdava.webp&w=256&q=75");
  });

  it("uzun ad satırlara bölünür, hiçbir sözcük kaybolmaz; bez tonu aşırı uçlara gitmez", () => {
    const title = "Alice Harikalar Diyarında ve Aynanın İçinden";
    const lines = wrapText(title, 120, (text) => text.length * 8);
    expect(lines.join(" ")).toBe(title);
    expect(lines.length).toBeGreaterThan(2);
    for (const color of ["#ffffff", "#000000", "#ff0000"]) { const { r, g, b } = clothTone(color); expect(Math.max(r, g, b)).toBeGreaterThan(0.005); expect(Math.min(r, g, b)).toBeLessThan(0.6); }
    const canvas = document.createElement("canvas") as HTMLCanvasElement;
    Object.assign(canvas, { width: 192, height: 288 });
    expect(() => paintClothCover(canvas, { title: "", authors: [], coverColor: "#123456" })).not.toThrow();
  });
});

const sections = ["Türk Edebiyatı", "Dünya Klasikleri", "Öykü", "Şiir"];
const makeBooks = (count: number, stock: (i: number) => number = (i) => 5 + (i % 20)): ShelfBook[] => Array.from({ length: count }, (_, i) => ({
  id: `kitap${String(i).padStart(5, "0")}`, slug: `kitap-${i}`, title: `Kitap ${i}`, authors: [{ name: "Yazar", slug: "yazar" }], price: 10_000 + i, listPrice: null, coverImage: null, coverColor: "#7a5230",
  pageCount: 90 + i * 31, ratingAverage: 0, ratingCount: 0, stock: stock(i), isNew: false, categories: [sections[i % 4]!], section: sections[i % 4]!,
}));

describe.each([1, 2, 3, 4, 5])("%i. katın gerçek rafı", (level) => {
  const plan = createFloorPlan(createProfile(5), level);
  const crowd = finish(layoutBooks(plan, createRandom(9000 + level * 37)));

  it.each([5, 25, 150, 400])("%i kitap: herkes yer bulur, kopya stoğu aşmaz, hiçbir yer iki kez dolmaz", (count) => {
    const books = makeBooks(count);
    const { faces, spines } = arrangeShelf(plan, crowd, sections, books);
    const copies = new Map<number, number>();
    for (const { book } of faces) copies.set(book, (copies.get(book) ?? 0) + 1);
    for (const { book, instances } of spines) copies.set(book, (copies.get(book) ?? 0) + instances.length);
    expect(copies.size).toBe(count);
    for (const [book, total] of copies) expect(total).toBeLessThanOrEqual(Math.max(1, Math.min(limitsFor(count).copies, books[book]!.stock)));
    const instances = spines.flatMap((run) => run.instances);
    expect(new Set(instances).size).toBe(instances.length);
    expect(new Set(faces.map(({ anchor }) => anchor.id)).size).toBe(faces.length);
    // Ön kapağın arkasında kalan süs cildi sırt olarak kullanılmaz.
    const hidden = new Set(faces.flatMap(({ anchor }) => crowd.slots[anchor.id] ?? []));
    expect(instances.some((instance) => hidden.has(instance))).toBe(false);
  });

  it("her kitap kendi bölümünün plakası altındadır; her gözde gerçek kitap vardır", () => {
    const books = makeBooks(25, () => 30);
    const { faces, spines } = arrangeShelf(plan, crowd, sections, books);
    const bayOf = (id: string) => Number(id.split("-")[1]) - 1;
    for (const { book, bay } of spines) expect(books[book]!.section).toBe(plaqueOfBay(bay, sections));
    for (const { anchor, book } of faces.filter(({ anchor: { kind } }) => kind === "shelf")) expect(books[book]!.section).toBe(plaqueOfBay(bayOf(anchor.id), sections));
    const filled = new Set([...spines.map(({ bay }) => bay), ...faces.filter(({ anchor }) => anchor.kind === "shelf").map(({ anchor }) => bayOf(anchor.id))]);
    expect(filled.size).toBe(plan.shelfBays.length);
  });

  it("öne çıkanlar kaidededir; tükenen kitabın yalnızca tek kopyası durur; dizilim her açılışta aynıdır", () => {
    const books = makeBooks(30, (i) => (i < 20 ? 15 : 0));
    const layout = arrangeShelf(plan, crowd, sections, books);
    expect(layout).toEqual(arrangeShelf(plan, crowd, sections, books));
    const pedestals = layout.faces.filter(({ anchor }) => anchor.kind === "pedestal");
    expect(pedestals.map(({ book }) => book)).toEqual(plan.furniture.pedestals.map((_, i) => i));
    for (let book = 20; book < 30; book += 1) expect(layout.faces.filter((face) => face.book === book).length + layout.spines.filter((run) => run.book === book).flatMap((run) => run.instances).length).toBe(1);
  });

  it("oniks duvarın önüne raf, kapak veya sırt girmez", () => {
    const { faces } = arrangeShelf(plan, crowd, sections, makeBooks(60));
    const { from, to } = plan.wall.onyx;
    const isOnyx = (theta: number) => { const turn = (((theta - from) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); return turn < to - from; };
    expect(to - from).toBeGreaterThan((Math.PI * 2 * 2) / SHELF_BAYS);
    for (const { theta } of plan.shelfBays) expect(isOnyx(theta)).toBe(false);
    for (const { anchor } of faces) if (anchor.kind === "shelf" || anchor.kind === "niche") expect(isOnyx(Math.atan2(anchor.position.z, anchor.position.x))).toBe(false);
    for (let i = 0; i < crowd.count; i += 1) expect(isOnyx(Math.atan2(crowd.matrices[i * 16 + 14]!, crowd.matrices[i * 16 + 12]!))).toBe(false);
  });

  it("ön kapaklar rafın içinde, tahtaların arasında ve okura dönüktür", () => {
    for (const anchor of plan.anchors) {
      const matrix = coverMatrix(anchor);
      const [low, high, back] = [new Vector3(0, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 1, -1)].map((point) => point.applyMatrix4(matrix));
      const normal = new Vector3().setFromMatrixColumn(matrix, 2).normalize();
      if (anchor.kind === "table") { expect(normal.y).toBeGreaterThan(0.99); continue; }
      expect(high!.y - low!.y).toBeLessThan(0.47);
      expect(high!.y).toBeGreaterThan(low!.y + 0.3);
      if (anchor.kind !== "shelf") continue;
      expect(Math.hypot(low!.x, low!.z)).toBeLessThan(plan.frame.inner);
      expect(Math.hypot(back!.x, back!.z)).toBeGreaterThan(plan.frame.core + 0.02);
      expect(normal.x * low!.x + normal.z * low!.z).toBeGreaterThan(0);
    }
  });
});

it("çatı katında raf yoktur; kaideler ve sehpa gerçek kitap taşır", () => {
  const plan = createRoofPlan(createProfile(5));
  const crowd = finish(layoutBooks(plan, createRandom(1)));
  const { faces, spines } = arrangeShelf(plan, crowd, ["Çatı"], makeBooks(40).map((book) => ({ ...book, section: null })));
  expect(faces).toHaveLength(plan.anchors.length);
  expect(spines).toEqual([]);
  expect(new Set(faces.map(({ book }) => book)).size).toBe(faces.length);
});

it("sırt kalınlığı sayfa sayısıyla artar ve rafa sığar", () => {
  expect(spineWidth(80)).toBeLessThan(spineWidth(600));
  for (const pages of [null, 1, 300, 5000]) { expect(spineWidth(pages)).toBeGreaterThanOrEqual(0.021); expect(spineWidth(pages)).toBeLessThanOrEqual(0.052); }
});

describe("favoriler", () => {
  const createStorage = () => { const data = new Map<string, string>(); return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } }; };
  beforeEach(() => { vi.stubGlobal("window", { addEventListener: vi.fn(), removeEventListener: vi.fn() }); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("ekler, çıkarır, yeniden açılışta hatırlar ve dinleyiciyi uyarır", () => {
    const storage = createStorage();
    const favorites = createLocalFavorites(() => storage as unknown as Storage);
    const listener = vi.fn();
    const stop = favorites.subscribe(listener);
    expect(favorites.toggle("kitap00001")).toBe(true);
    expect(favorites.toggle("kitap00002")).toBe(true);
    expect(favorites.read()).toEqual(["kitap00002", "kitap00001"]);
    expect(createLocalFavorites(() => storage as unknown as Storage).read()).toEqual(["kitap00002", "kitap00001"]);
    expect(favorites.toggle("kitap00002")).toBe(false);
    favorites.remove(["kitap00001"]);
    expect(storage.data.has(FAVORITES_KEY)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(4);
    stop();
  });
  it("değişmeyen liste aynı nesnedir; yoksa React sonsuz döngüye girer", () => {
    const favorites = createLocalFavorites(() => createStorage() as unknown as Storage);
    expect(favorites.read()).toBe(favorites.read());
  });
  it("depolama kapalıyken ziyaret boyunca yaşar", () => {
    const favorites = createLocalFavorites(() => { throw new Error("kapalı"); });
    favorites.toggle("kitap00001");
    expect(favorites.read()).toEqual(["kitap00001"]);
  });
  it("elle bozulmuş kayıt atılır, sayı sınırlıdır", () => {
    for (const text of [null, "", "{", "{}", "[1,null]", '["<script>","a b"]']) expect(parseFavorites(text)).toEqual([]);
    expect(parseFavorites(JSON.stringify(Array.from({ length: 300 }, (_, i) => `kitap${10000 + i}`)))).toHaveLength(MAX_FAVORITES);
  });
});

it("kitabın katı kendi kategorisinden bulunur; koleksiyon katı adres sayılmaz", () => {
  const floors = [{ level: 1, name: "Lobi", categoryIds: [], sections: [] }, { level: 2, name: "Edebiyat", categoryIds: ["e"], sections: [{ name: "Roman" }, { name: "Şiir" }] }];
  const roman = { id: "r", name: "Roman", parent: { id: "e", name: "Edebiyat" } };
  expect(floorOf(floors, [roman])?.level).toBe(2);
  expect(floorOf(floors, [{ id: "x", name: "Başka", parent: null }])).toBeNull();
  expect(sectionOf(floors[1]!, [roman])).toBe("Roman");
  expect(sectionOf(floors[0]!, [roman])).toBeNull();
});

it("adreste açık kitap: geçerli kısa ad okunur, kat değişince silinir", () => {
  expect(parseBook(new URLSearchParams("kat=2&kitap=dava"))).toBe("dava");
  for (const query of ["", "kitap=", "kitap=%3Cb%3E", "kitap=A B"]) expect(parseBook(new URLSearchParams(query))).toBeNull();
  expect(addressOf({ scene: "model", level: 3 }, 6, "?kat=2&kitap=dava&perf=1")).toBe("/?perf=1&kat=3&gorunum=kesit");
});

it("kitap ve favori sesleri yumuşaktır", () => {
  for (const name of ["bookPull", "bookBack", "favorite"] as const) for (const { level, attack } of AUDIO.effects[name].hits) { expect(level).toBeLessThan(0.5); expect(attack).toBeGreaterThan(0.002); }
});
