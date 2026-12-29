import { describe, expect, it } from "vitest";
import { formatHours, motifsOf, rank, readingHours, wrapParcels, type TowerBook } from "@/tower/adapters/picks-logic";
import { AUDIO } from "@/tower/audio/config";
import { CASE, DILEMMAS, lineOf, LINES } from "@/tower/experiences/content";
import { parsePassport, profileOf } from "@/tower/experiences/passport-store";
import { createFloorPlan } from "@/tower/scene/interior/plan";
import { createProfile } from "@/tower/scene/tower/profile";
import { assignThemes, resolveThemeForSection, THEME_IDS } from "@/tower/themes/registry";

const floor = (name: string, ...sections: string[]) => ({ name, sections: sections.map((section) => ({ name: section })) });
const store = [
  floor("Lobi & Öne Çıkanlar"), floor("Edebiyat", "Türk Edebiyatı", "Dünya Klasikleri", "Öykü", "Şiir"), floor("Polisiye ve Bilim Kurgu", "Polisiye", "Bilim Kurgu"),
  floor("Düşünce", "Felsefe", "Deneme", "Tarih ve Gezi", "Popüler Bilim"), floor("Çocuk ve Gençlik", "Masal", "Macera"),
];

describe("tema eşleştirme", () => {
  it.each([
    ["Felsefe", "philosophy"], ["DÜŞÜNCE", "philosophy"], ["Psikoloji", "philosophy"], ["Kişisel Gelişim", "philosophy"], ["Din ve İnanç", "philosophy"], ["Deneme", "philosophy"],
    ["Polisiye", "mystery"], ["Gerilim & Korku", "mystery"], ["suc-ve-gizem", "mystery"],
    ["Türk Edebiyatı", "literature"], ["ŞİİR", "literature"], ["Tarihî Roman", "literature"], ["Bilim Kurgu", "literature"], ["Fantastik", "literature"], ["Çocuk ve Gençlik", "literature"],
    ["Tarih ve Gezi", "history_science_art"], ["Popüler Bilim", "history_science_art"], ["Sanat ve Tasarım", "history_science_art"], ["Ekonomi", "history_science_art"], ["Sınavlara Hazırlık", "history_science_art"], ["Deneme Sınavı", "history_science_art"],
  ])("%s → %s", (name, theme) => expect(resolveThemeForSection(name)).toBe(theme));

  it("tanımadığı adı uydurmaz", () => expect(resolveThemeForSection("Kırtasiye")).toBeNull());

  it("mağazanın bugünkü katlarında her tema bir kez, lobide keşif köşesi olur", () => {
    expect(assignThemes(store)).toEqual(["history_science_art", "literature", "mystery", "philosophy", "literature"]);
  });

  it("polisiye kategorisi yoksa vaka en uygun kurgu katına yerleşir; dört deneyim hep erişilebilirdir", () => {
    const themes = assignThemes([floor("Lobi"), floor("Felsefe", "Antik"), floor("Tarih", "Osmanlı"), floor("Edebiyat", "Roman", "Şiir"), floor("Çocuk", "Masal")]);
    for (const floors of [store, store.slice(0, 4), [floor("Lobi"), floor("A"), floor("B"), floor("C")]]) expect(new Set(assignThemes(floors))).toEqual(new Set(THEME_IDS));
    expect(themes.indexOf("mystery")).toBe(4);
  });
});

const book = (title: string, data: Partial<TowerBook> = {}): TowerBook => ({
  id: title, slug: title, title, authors: [{ name: "Yazar", slug: "yazar" }], price: 100, listPrice: null, coverImage: null, coverColor: "#000000", pageCount: 200, ratingAverage: 0, ratingCount: 0, stock: 3, isNew: false,
  publisher: "Yayınevi", description: "", categories: ["Roman"], ...data,
});

describe("öneri ve paket", () => {
  it("niyete uyan kitabı öne alır, tükeneni sona atar", () => {
    const pool = [book("Uzun", { pageCount: 900 }), book("Kısa", { pageCount: 100 }), book("Kısa ama tükendi", { pageCount: 90, stock: 0 })];
    expect(rank(pool, "solukta", () => "literature").map(({ title }) => title)).toEqual(["Kısa", "Uzun", "Kısa ama tükendi"]);
    expect(rank(pool, "derin", () => "literature")[0]!.title).toBe("Uzun");
  });

  it("motifler açıklamada geçer, adı ve yazarı ele vermez", () => {
    expect(motifsOf(book("Beyaz Geceler", { description: "Kararmayan gecelerde yalnız bir hayalperest; kısa bir aşk." }))).toEqual(["aşk ve tutku", "yalnızlık", "hayal ile gerçek"]);
    expect(motifsOf(book("Köpek", { description: "Hayalet bir tazı." }))).toEqual([]);
  });

  it("paket kitabın adını, yazarını veya kapağını taşımaz; sayfa yoksa süre atlanır", () => {
    const parcels = wrapParcels([book("Bir", { pageCount: null }), book("İki"), book("Üç"), book("Dört"), book("Yok", { stock: 0 })], 0);
    expect(parcels).toHaveLength(3);
    for (const parcel of parcels) expect(Object.keys(parcel).toSorted()).toEqual(["genre", "hours", "id", "motifs"]);
    expect(parcels[0]!.hours).toBeNull();
    expect(new Set([0, 1].flatMap((turn) => wrapParcels([book("a"), book("b"), book("c"), book("d")], turn).map(({ id }) => id))).size).toBe(4);
  });

  it("okuma süresi saatte 25-30 sayfadan hesaplanır", () => {
    expect(readingHours(300)).toEqual([10, 12]);
    expect(formatHours([10, 12])).toBe("yaklaşık 10–12 saat");
    expect(readingHours(null)).toBeNull();
  });
});

describe("deneyim metinleri", () => {
  it("her ikilemde üç çizgi de seçilebilir; sonuç çoğunluğa göredir", () => {
    for (const { answers } of DILEMMAS) expect(new Set(answers.map(({ line }) => line))).toEqual(new Set(Object.keys(LINES)));
    expect(lineOf(["stoaci", "varolus", "stoaci"])).toBe("stoaci");
    expect(lineOf(["stoaci", "rasyonalist", "varolus"])).toBe("varolus");
  });
  it("vakanın tek çözümü vardır; öteki iki şüphelinin elenme gerekçesi yazılıdır", () => {
    expect(CASE.clues).toHaveLength(4);
    expect(CASE.suspects.filter(({ verdict }) => verdict === "").map(({ id }) => id)).toEqual([CASE.culprit]);
  });
});

describe("pasaport", () => {
  it("bozuk veya yabancı veriyi yok sayar", () => {
    for (const text of [null, "", "{", "[]", "null", '{"stamps":"x","floors":{}}']) expect(parsePassport(text)).toMatchObject({ floors: [], stamps: [] });
    expect(parsePassport('{"floors":[1,1,"2",99],"stamps":["vaka","sahte"],"line":"toString","mood":"derin"}')).toMatchObject({ floors: [1], stamps: ["vaka"], line: undefined, mood: "derin" });
  });
  it("profil yalnızca yapılan seçimlerden kurulur", () => {
    const { text, trail } = profileOf({ floors: [1, 2, 3], stamps: ["kesif", "ikilem", "vaka"], line: "stoaci", era: "antik" });
    expect(text).toBe("Olanı sakinlikle karşılayan, köklere inmeyi seven bir okursunuz. İpuçlarını birleştirmeyi de seviyorsunuz.");
    expect(trail).toEqual(["stoaci", "antik", "vaka"]);
  });
});

it("Faz 3B için köşelerin oda bilgisi eksiksizdir", () => {
  const plan = createFloorPlan(createProfile(5), 4, "philosophy");
  expect(plan.nooks.map(({ id, theme }) => [id, theme])).toEqual([["kose", "philosophy"], ["surpriz", "universal_blind_date"]]);
  for (const { bounds, cameraPose360, defaultHeadingDeg } of plan.nooks) {
    expect(bounds.outer).toBeGreaterThan(bounds.inner);
    expect(bounds.to).toBeGreaterThan(bounds.from);
    expect(cameraPose360.y).toBeCloseTo(plan.frame.y + 1.62);
    expect(Number.isFinite(defaultHeadingDeg)).toBe(true);
  }
});

it("kısa seslerin tepe toplamı kırpılmaya uzaktır", () => {
  for (const [name, { hits }] of Object.entries(AUDIO.effects)) expect(hits.reduce((sum, hit) => sum + hit.level, 0) * AUDIO.master.level, name).toBeLessThan(0.75);
});
