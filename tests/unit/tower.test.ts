import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { CategoryNode } from "@/modules/catalog/queries";
import { MAX_FLOORS, MIN_FLOORS, planCategoryFloors } from "@/tower/adapters/floors";
import { parseMode } from "@/tower/adapters/storefront-mode";
import { Damped } from "@/tower/controls/smooth-damp";
import { FrameMonitor } from "@/tower/scene/quality";
import { createRandom } from "@/tower/scene/random";
import { BRIDGE, layoutCity, PLAZA_RADIUS } from "@/tower/scene/skyline/layout";
import { createProfile } from "@/tower/scene/tower/profile";
import { buildGlassGeometry, buildMetalGeometry } from "@/tower/scene/tower/shell-geometry";

const child = (name: string, bookCount: number) => ({ id: name, name, slug: name.toLowerCase(), description: null, bookCount });
const parent = (name: string, bookCount: number, children: [string, number][] = []): CategoryNode => ({ ...child(name, bookCount), children: children.map(([title, count]) => child(title, count)) });
const names = (tree: CategoryNode[]) => planCategoryFloors(tree).map((floor) => floor.name);

describe("kategori → kat dağılımı", () => {
  it("sığan kategorileri vitrindeki sırayla birebir kullanır", () => {
    expect(names([parent("Edebiyat", 25), parent("Polisiye", 7), parent("Düşünce", 6), parent("Çocuk", 5)])).toEqual(["Edebiyat", "Polisiye", "Düşünce", "Çocuk"]);
  });

  it("kitabı olmayan kategoriye kat açmaz", () => {
    expect(names([parent("Edebiyat", 25), parent("Boş", 0), parent("Tarih", 3), parent("Sanat", 2)])).toEqual(["Edebiyat", "Tarih", "Sanat"]);
    expect(planCategoryFloors([parent("Boş", 0)])).toEqual([]);
  });

  it("fazla kategoride komşu en küçükleri birleştirir; hiçbir kategori kaybolmaz", () => {
    const tree = [["A", 40], ["B", 3], ["C", 2], ["D", 30], ["E", 20], ["F", 9], ["G", 8], ["H", 50]].map(([name, count]) => parent(name as string, count as number));
    const floors = planCategoryFloors(tree);
    expect(floors).toHaveLength(MAX_FLOORS - 1);
    expect(floors.flatMap((floor) => floor.roots.map((root) => root.name))).toEqual(["A", "B", "C", "D", "E", "F", "G", "H"]);
    // Sırasıyla B+C, F+G ve (B+C)+D birleşir: her adımda toplamı en küçük komşular.
    expect(floors.map((floor) => floor.name)).toEqual(["A", "B & C & D", "E", "F & G", "H"]);
    expect(floors[1]?.sections.map((section) => section.name)).toEqual(["B", "C", "D"]);
  });

  it("az kategoride en kalabalığı alt kategorilerine ayırır", () => {
    const floors = names([parent("Edebiyat", 25, [["Roman", 12], ["Öykü", 8], ["Şiir", 5]]), parent("Çocuk", 4)]);
    expect(floors).toEqual(["Roman", "Öykü", "Şiir", "Çocuk"]);
    expect(floors.length).toBeGreaterThanOrEqual(MIN_FLOORS - 1);
  });

  it("alt kategoriye girmemiş kitabı olan kategoriyi bölmez", () => {
    expect(names([parent("Edebiyat", 25, [["Roman", 12], ["Öykü", 8]])])).toEqual(["Edebiyat"]);
  });
});

it("görünüm tercihi yalnızca bilinen değerleri kabul eder", () => {
  expect([undefined, "klasik", "kule", "<script>"].map(parseMode)).toEqual(["kule", "klasik", "kule", "kule"]);
});

describe("kule geometrisi", () => {
  it.each([MIN_FLOORS, 5, MAX_FLOORS])("%i katta kitaplık duvarı camın içinde kalır ve bütün köşeler geçerlidir", (floorCount) => {
    const profile = createProfile(floorCount);
    for (let level = 1; level <= floorCount; level += 1) {
      for (let i = 0; i < 48; i += 1) expect(profile.radius((i / 48) * Math.PI * 2, profile.floorY(level) + 3)).toBeGreaterThan(profile.coreRadius(level) + 2);
    }
    for (const geometry of [buildMetalGeometry(profile, 11).geometry, buildGlassGeometry(profile, 11)]) {
      for (const name of ["position", "normal"]) expect([...geometry.getAttribute(name).array].every(Number.isFinite)).toBe(true);
    }
  });

  it("cam levhaların normali dışarı bakar", () => {
    const geometry = buildGlassGeometry(createProfile(5), 11);
    const [position, normal] = [geometry.getAttribute("position"), geometry.getAttribute("normal")];
    for (let i = 0; i < position.count; i += 1) {
      const outward = new Vector3(position.getX(i), 0, position.getZ(i)).normalize();
      expect(new Vector3().fromBufferAttribute(normal, i).dot(outward)).toBeGreaterThan(0);
    }
  });
});

describe("şehir", () => {
  const city = layoutCity(createRandom(1923));

  it("her açılışta aynıdır, meydan ve köprünün altı boştur", () => {
    expect(layoutCity(createRandom(1923))).toEqual(city);
    expect(city.length).toBeGreaterThan(1500);
    const [middleX, middleZ] = [(BRIDGE.from.x + BRIDGE.to.x) / 2, (BRIDGE.from.z + BRIDGE.to.z) / 2];
    for (const { x, z } of city) {
      expect(Math.hypot(x, z)).toBeGreaterThan(PLAZA_RADIUS);
      expect(Math.hypot(x - middleX, z - middleZ)).toBeGreaterThan(20);
    }
  });

  it("kameranın dolaştığı halkada çatılar bakışın altında kalır", () => {
    for (const { x, z, height } of city) if (Math.hypot(x, z) < 160) expect(height).toBeLessThan(13);
  });
});

it("sönümlü değer kare hızından bağımsız olarak hedefe varır, taşmaz", () => {
  const run = (fps: number) => {
    const damped = new Damped(0);
    damped.goal = 10;
    const values = Array.from({ length: fps }, () => damped.update(0.6, 1 / fps));
    expect(Math.max(...values)).toBeLessThanOrEqual(10.0001);
    return values.at(-1)!;
  };
  expect(run(30)).toBeCloseTo(run(120), 0);
  expect(run(60)).toBeGreaterThan(8);
});

it("kalite yalnızca süregelen yavaşlıkta iner", () => {
  const feed = (monitor: FrameMonitor, fps: number, seconds: number) => Array.from({ length: Math.round(fps * seconds) }, () => monitor.sample(1 / fps)).filter(Boolean).length;
  expect(feed(new FrameMonitor(), 60, 20)).toBe(0);
  // Pil tasarrufunda 30 kareye kilitli telefon: bir kademe denenir, işe yaramayınca durulur.
  expect(feed(new FrameMonitor(), 30, 60)).toBe(1);
  // İndikçe hızlanan cihazda inmeye devam edilir.
  const loaded = new FrameMonitor();
  expect([15, 22, 34, 58].map((fps) => feed(loaded, fps, 5))).toEqual([1, 1, 1, 0]);
  const hiccup = new FrameMonitor();
  expect(feed(hiccup, 60, 5) + feed(hiccup, 20, 0.5) + feed(hiccup, 60, 5)).toBe(0);
});
