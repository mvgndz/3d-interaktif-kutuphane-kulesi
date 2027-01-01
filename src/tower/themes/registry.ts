/** Kat köşelerinin temaları. Kategori adına değil anlamına bağlıdır; katalog değişince eşleşme yeniden hesaplanır. */
export const THEME_IDS = ["philosophy", "mystery", "literature", "history_science_art"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

type ThemeText = { /** Köşenin adı. */ nook: string; /** Nesnenin üzerindeki etiket. */ hotspot: string; /** Alt şeritteki düğme. */ action: string; title: string; /** Oda görünümündeki kısa açıklama. */ text: string };

export const THEMES: Record<ThemeId, ThemeText> = {
  philosophy: { nook: "Filozoflar Köşesi", hotspot: "Filozof Büstleri · İkilemi Başlat", action: "Düşünce ikilemi", title: "Hangi Düşünce Çizgisine Yakınsın?", text: "Üç filozof büstü ve yarım daire traverten bank." },
  mystery: { nook: "Dedektif Masası", hotspot: "Kanıt Panosu · Dosyayı Aç", action: "Mini vaka", title: "Kütüphane Dosyası: 2 Dakikalık Mini Vaka", text: "Kırmızı ipli kanıt panosu, dosyalar ve banker lambası." },
  literature: { nook: "Okuma Köşesi", hotspot: "Okuma Koltuğu · Ruh Hâlini Seç", action: "Ruh hâline göre", title: "Ruh Hâline Göre Seç & Tadımla", text: "Kanatlı okuma koltuğu, banker lambası ve kayar merdiven." },
  history_science_art: { nook: "Keşif Köşesi", hotspot: "Antika Küre · Zaman Şeridini Aç", action: "Zaman şeridi", title: "Zaman Şeridinden Seç", text: "Pirinç çerçeveli antika küre ve dönen orrery." },
};

const LETTERS: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };
export const fold = (text: string) => text.toLocaleLowerCase("tr-TR").replace(/[çğıöşüâîû]/g, (letter) => LETTERS[letter]!).replace(/[^a-z0-9]+/g, " ").trim();

/** İlk tutan kural geçerlidir: "Bilim Kurgu" bilim, "Tarihî Roman" tarih, "Deneme Sınavı" deneme sayılmaz. `=` tam sözcük arar. */
const RULES: readonly (readonly [ThemeId, string])[] = [
  ["literature", "bilim kurgu|bilimkurgu|fantas|cocuk|genclik|masal|macera|cizgi roman|manga"],
  ["mystery", "polisiye|gerilim|gizem|korku|suc=|suclar|dedektif|casus"],
  ["history_science_art", "sinav|sanat tarihi|bilim tarihi|bilim felsefesi"],
  ["philosophy", "felsef|dusunce|sosyoloji|psikoloji|inanc|din=|dini=|tasavvuf|deneme|kisisel gelisim|ahlak|hikmet|toplum"],
  ["literature", "edebiyat|roman|klasik|siir|oyku|hikaye|tiyatro|novella|mektup"],
  ["history_science_art", "tarih|bilim|sanat|tasarim|biyografi|otobiyografi|ani=|anilar|kesif|gezi|seyahat|ekonomi|is dunyasi|isletme|finans|siyaset|politika|egitim|ders=|mimari|muzik|sinema|fotograf|doga=|matematik|fizik|teknoloji|bilgisayar|saglik|mitoloji|hukuk|yemek"],
];
const PATTERNS = RULES.map(([theme, words]) => [theme, new RegExp(`\\b(?:${words.replaceAll("=", "\\b")})`)] as const);

/** Kategori veya alt kategori adından (ya da kısa adından) tema; tanınmıyorsa null. */
export function resolveThemeForSection(name: string): ThemeId | null {
  const text = fold(name);
  return PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

/** Çatı katındaki seçki locasının metinleri; deneyimi ruh hâli seçkisidir. */
export const ROOF_THEME = { nook: "Özel Seçki Locası", hotspot: "Özel Seçki Locası · Ruh Hâlini Seç" };

/** Kendi kategorisi olmayan temanın sığınacağı en yakın raf. */
const KIN: Partial<Record<ThemeId, readonly [ThemeId, number]>> = { mystery: ["literature", 0.35], history_science_art: ["philosophy", 0.3], philosophy: ["history_science_art", 0.3] };
const DEFAULT_THEME: ThemeId = "literature";

/**
 * Her kata bir tema verir. En güçlü eşleşmeden başlar; dört temanın her biri mutlaka bir katta bulunur
 * (kule en az dört katlıdır), böylece hiçbir deneyim erişilemez kalmaz.
 */
export function assignThemes(floors: readonly { name: string; sections: readonly { name: string }[] }[]): ThemeId[] {
  const own = floors.map(({ name, sections }, index) => {
    const score = Object.fromEntries(THEME_IDS.map((theme) => [theme, 0])) as Record<ThemeId, number>;
    if (index === 0) return score;
    const title = resolveThemeForSection(name);
    if (title) score[title] += 2;
    for (const section of sections) {
      const theme = resolveThemeForSection(section.name);
      if (theme) score[theme] += 1;
    }
    return score;
  });
  const result: (ThemeId | null)[] = floors.map(() => null);
  const waiting = new Set<ThemeId>(THEME_IDS);
  const fit = (floor: number, theme: ThemeId) => {
    if (floor === 0) return 0.25;
    const kin = KIN[theme];
    return own[floor]![theme] + (kin ? own[floor]![kin[0]] * kin[1] : 0);
  };
  while (waiting.size > 0 && result.includes(null)) {
    let best: { floor: number; theme: ThemeId; score: number } | null = null;
    for (const theme of waiting) for (const [floor, taken] of result.entries()) {
      const score = fit(floor, theme);
      if (taken === null && (!best || score > best.score)) best = { floor, theme, score };
    }
    result[best!.floor] = best!.theme;
    waiting.delete(best!.theme);
  }
  return result.map((theme, floor) => theme ?? THEME_IDS.toSorted((a, b) => own[floor]![b] - own[floor]![a]).find((id) => own[floor]![id] > 0) ?? DEFAULT_THEME);
}
