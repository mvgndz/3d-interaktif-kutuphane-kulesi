import type { BookCard } from "@/modules/catalog/dto";
import { fold, type ThemeId } from "../themes/registry";

/** Okuma masasında gösterilen kitap; bütün alanlar veritabanındandır. */
export type TowerBook = BookCard & { publisher: string; description: string; categories: string[] };
/** Paket açılana dek yalnızca ipuçları gider; ad, yazar ve kapak sunucudan çıkmaz. */
export type Parcel = { id: string; genre: string; hours: readonly [number, number] | null; motifs: string[] };

export const INTENTS = ["stoaci", "rasyonalist", "varolus", "vaka", "yagmurlu", "solukta", "derin", "antik", "yollar", "bilim", "gelecek"] as const;
export type Intent = (typeof INTENTS)[number];

type Rule = {
  /** Kitabın aranacağı raflar; ilki önceliklidir. */
  themes: readonly ThemeId[];
  /** Açıklama, ad, yazar ve kategoride aranan sözcük başları (sadeleştirilmiş harflerle). */
  words: string;
  /** Sayfa sayısına göre ek puan. */
  length?: (pages: number) => number;
};

const RULES: Record<Intent, Rule> = {
  stoaci: { themes: ["philosophy"], words: "stoa|seneca|marcus|aurelius|epiktetos|sakin|erdem|ogut|sabir|merhamet|zor gun" },
  rasyonalist: { themes: ["philosophy", "history_science_art"], words: "akil|mantik|bilgi|bilim|soru|adalet|toplum|gozlem|platon|descartes|kant|spinoza|kanit" },
  varolus: { themes: ["philosophy", "literature"], words: "varolus|anlam|ozgur|degerleri|ust insan|yabancilas|olum|yasamak|kendini|insani anlatir|hikmet|nietzsche|camus|sartre|kafka" },
  vaka: { themes: ["mystery"], words: "polisiye|dedektif|cinayet|ceset|gizem|iz|ipuc|holmes" },
  yagmurlu: { themes: ["literature", "mystery"], words: "gece|sis|yagmur|karanlik|yalniz|ask|huzun|sonbahar|aksam|hayalperest|gizem" },
  solukta: { themes: ["literature", "mystery"], words: "kisa|surukleyici|soluk|macera", length: (pages) => (pages <= 130 ? 5 : pages <= 200 ? 3 : pages <= 260 ? 0 : -6) },
  derin: { themes: ["literature", "philosophy"], words: "vicdan|inanc|adalet|ozgurluk|buyuk roman|dev|kapsamli|genis soluklu|sorumluluk|sorgu", length: (pages) => (pages >= 600 ? 5 : pages >= 400 ? 3 : pages >= 300 ? 0 : -5) },
  antik: { themes: ["philosophy", "history_science_art"], words: "antik|roma|yunan|sokrates|platon|mitoloji|imparator|homeros|stoa" },
  yollar: { themes: ["history_science_art", "literature"], words: "yolculuk|osmanli|sehir|gezi|seyahat|yuzyil|kesif|kesfe|okyanus|alaska|carsi" },
  bilim: { themes: ["history_science_art", "literature"], words: "bilim|evrim|doga|gozlem|deney|mucit|dusuncesini|darwin|kuram" },
  gelecek: { themes: ["literature", "history_science_art"], words: "bilim kurgu|gelecek|uzay|makine|mars|teknoloji|mucit|yil sonra" },
};

export const themesOf = (intent: Intent) => RULES[intent].themes;

const hits = (text: string, words: string) => new Set(text.match(new RegExp(`\\b(?:${words})`, "g")) ?? []).size;

/** Havuzu niyete göre sıralar. Puan yalnızca veritabanındaki metin ve sayfa sayısından gelir; eşitlikte havuzun sırası korunur. */
export function rank(pool: readonly TowerBook[], intent: Intent, themeOf: (book: TowerBook) => ThemeId | null): TowerBook[] {
  const rule = RULES[intent];
  const score = (book: TowerBook) => {
    const theme = themeOf(book);
    const place = theme ? rule.themes.indexOf(theme) : -1;
    const text = fold([book.title, book.authors.map((author) => author.name).join(" "), book.categories.join(" "), book.description].join(" "));
    return (book.stock > 0 ? 0 : -100) + (place === 0 ? 2 : place > 0 ? 0.5 : -4) + hits(text, rule.words) * 2 + (book.pageCount && rule.length ? rule.length(book.pageCount) : 0);
  };
  return pool.map((book, index) => ({ book, index, value: score(book) })).toSorted((a, b) => b.value - a.value || a.index - b.index).map(({ book }) => book);
}

/** Birden çok izin her birinden sırayla kitap alır; aynı kitap iki kez önerilmez. */
export function blend(lists: readonly (readonly TowerBook[])[], count: number): TowerBook[] {
  const picked = new Map<string, TowerBook>();
  for (let depth = 0; picked.size < count && lists.some((list) => depth < list.length); depth += 1) {
    for (const list of lists) {
      const book = list[depth];
      if (book && picked.size < count) picked.set(book.id, book);
    }
  }
  return [...picked.values()];
}

/** Açıklamada gerçekten geçen motifler. Olay örgüsünü ele vermeyecek kadar genel sözcüklerdir. */
const MOTIFS: readonly (readonly [string, string])[] = [
  ["ask|sevgi|tutku", "aşk ve tutku"], ["yalniz", "yalnızlık"], ["vicdan|sucun|suclar", "vicdan"], ["adalet|mahkeme", "adalet arayışı"], ["ozgur", "özgürlük"], ["yoksul", "yoksulluk"],
  ["yolculuk|yola cik|gezi", "yolculuk"], ["aile|ailen|evlilik|kardes", "aile bağları"], ["hayal(?!et)", "hayal ile gerçek"], ["deniz|okyanus|vapur", "deniz"], ["gece", "gece"], ["yalan", "yalanın bedeli"],
  ["dostluk|dost", "dostluk"], ["gizem|gizli|sir", "gizem"], ["cinayet|ceset", "bir cinayet"], ["bilim(?! kurgu)|bilgi", "bilgi merakı"], ["gelecek", "gelecek"], ["mizah", "ince mizah"], ["doga|dogal", "doğa"],
  ["savas|istila", "savaş"], ["cocuk", "çocukluk"], ["masal", "masal havası"], ["tasra|kasaba", "taşra hayatı"], ["istanbul|bogaz", "İstanbul"], ["petersburg", "Petersburg"], ["inanc", "inanç"],
  ["olum", "ölüm"], ["anlam", "anlam arayışı"], ["toplum", "toplum ve birey"], ["pisman", "pişmanlık"], ["merhamet|iyilig", "merhamet"], ["guzellik", "güzellik"], ["dusunce", "düşünce"], ["korku", "korku"],
  ["hazine", "kayıp bir hazine"], ["siir|dizeler", "şiir"], ["uyku", "uyku öncesi"], ["sehir|carsi", "eski şehirler"], ["sakin", "sakin kalmak"], ["yarat", "yaratma tutkusu"], ["hirs|basari", "hırs"], ["mucadele", "mücadele"],
];

export function motifsOf(book: TowerBook): string[] {
  const text = fold(book.description);
  // Ada veya yazara götüren sözcük ipucu olmaz.
  const giveaway = fold(`${book.title} ${book.authors.map((author) => author.name).join(" ")}`);
  return MOTIFS.filter(([words]) => new RegExp(`\\b(?:${words})`).test(text) && !new RegExp(`\\b(?:${words})`).test(giveaway)).map(([, label]) => label).slice(0, 3);
}

/** Saatte 25-30 sayfa; aralık yarım saate yuvarlanır. */
export function readingHours(pages: number | null): [number, number] | null {
  if (!pages || pages < 1) return null;
  const half = (value: number) => Math.max(0.5, Math.round(value * 2) / 2);
  return [half(pages / 30), half(pages / 25)];
}
const number = (value: number) => value.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
export const formatHours = ([least, most]: readonly [number, number]) => (least === most ? `yaklaşık ${number(least)} saat` : `yaklaşık ${number(least)}–${number(most)} saat`);

/** Masadaki üç paket. `turn` arttıkça sıradaki üçlü gelir; motifi çok olan kitap önce paketlenir. */
export function wrapParcels(pool: readonly TowerBook[], turn: number): Parcel[] {
  const ready = pool.filter((book) => book.stock > 0).map((book) => ({ book, motifs: motifsOf(book) }));
  // Üç motifi olanlar öne geçer; eşitlikte rafın sırası korunur.
  const list = ready.toSorted((a, b) => b.motifs.length - a.motifs.length);
  const count = Math.min(3, list.length);
  return Array.from({ length: count }, (_, i) => {
    const { book, motifs } = list[(turn * count + i) % list.length]!;
    return { id: book.id, genre: book.categories[0] ?? "Türü belirtilmemiş", hours: readingHours(book.pageCount), motifs };
  });
}
