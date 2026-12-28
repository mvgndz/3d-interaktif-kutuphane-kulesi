import { foldTurkish } from "@/lib/text";
import type { ChatTurn } from "./schemas";

/** Arama değeri taşımayan sık kelimeler (sadeleştirilmiş). */
const STOP_WORDS = new Set(
  "acaba ama ancak artik az bana bazi belki ben benim beni bes bir biraz biri birsey bu buna bunu bunun butun cok cunku da daha de degil diye en eger fazla gibi guzel hangi hem hep her hic icin ile ilgili istiyorum isterim istedigim iyi kadar kac kim ki kitap kitaplar kitabi kitaplari kitabin kitaplarin lazim lira liralik liradan liranin lutfen merhaba mi mu mudur midir nasil ne neden nedir neler o okumak okuyabilecegim okuyacak okusam okuyayim olan olarak olsun olur onerin onerir onerirsin onerirmisin oneri oner onerebilir misin musun misiniz musunuz ona onu sana selam sen siz size sey seyler simdi su tavsiye tavsiyesi eder tl tum uzeri alti altinda ustu ustunde arasi arasinda var varmi ve veya ya yada yazar yazarin yeni yok yuz butce butcem butcemle ucuz uygun fiyatli pahali kisa uzun kalin ince".split(" "),
);

/** Okurun kelimesi → katalogda geçen kelime. */
const SYNONYMS: Record<string, string[]> = {
  cinayet: ["polisiye"], dedektif: ["polisiye"], gizem: ["polisiye"], gizemli: ["polisiye"], gerilim: ["polisiye"], katil: ["polisiye"], suruk: ["polisiye"],
  uzay: ["bilim kurgu"], gelecek: ["bilim kurgu"], robot: ["bilim kurgu"], bilimkurgu: ["bilim kurgu"], fantastik: ["bilim kurgu"],
  hikaye: ["oyku"], masal: ["cocuk"], ogl: ["cocuk"], kizim: ["cocuk"], cocug: ["cocuk"],
  dusunce: ["felsefe"], filozof: ["felsefe"], stoac: ["felsefe"], hayat: ["felsefe"],
  osmanli: ["tarih"], seyahat: ["gezi", "tarih"], macera: ["macera"], evrim: ["bilim"], siirl: ["siir"], sair: ["siir"],
};

const SUFFIXES = /(lerinden|larindan|lerinin|larinin|lerden|lardan|lerine|larina|lerin|larin|leri|lari|ler|lar|dan|den|tan|ten|nin|nun|da|de|ta|te|in|un|yi|yu|ya|ye|si|su|i|u|a|e)$/;

/** Türkçe çekim eklerini kabaca kırpar; kök en az 4 harf kalır. */
export function stem(token: string): string {
  if (token.length < 6) return token;
  const stripped = token.replace(SUFFIXES, "");
  return stripped.length >= 4 ? stripped : token;
}

export type ChatIntent = { terms: string[]; contextTerms: string[]; minPrice?: number; maxPrice?: number; maxPages?: number };

function extractTerms(folded: string): string[] {
  const terms = new Set<string>();
  for (const token of folded.split(" ")) {
    if (token.length < 3 || /^\d+$/.test(token) || STOP_WORDS.has(token)) continue;
    terms.add(stem(token));
    for (const [prefix, targets] of Object.entries(SYNONYMS)) if (token.startsWith(prefix)) targets.forEach((target) => terms.add(target));
  }
  return [...terms].slice(0, 10);
}

/** "200 TL altı", "100-250 lira arası", "en fazla 150 tl", "300 liralık" kalıplarını okur (kuruş döner). */
export function extractBudget(message: string): { minPrice?: number; maxPrice?: number } {
  const text = message.toLocaleLowerCase("tr-TR").replace(/(\d)\.(\d{3})\b/g, "$1$2").replace(/₺\s*(\d+)/g, "$1 tl");
  const range = text.match(/(\d{2,5})\s*(?:tl|lira)?\s*(?:-|–|ile|ila)\s*(\d{2,5})\s*(?:tl|lira|arası)/);
  if (range) {
    const [low, high] = [Number(range[1]), Number(range[2])].sort((a, b) => a - b) as [number, number];
    return { minPrice: low * 100, maxPrice: high * 100 };
  }
  const single = text.match(/(\d{2,5})\s*(?:tl|lira)/);
  if (!single) return {};
  const amount = Number(single[1]) * 100;
  const isMinimum = /(?:tl|lira)\S*\s*(?:üstü|üzeri|ve üstü|dan fazla|den fazla|dan pahalı)|en az\s*\d/.test(text);
  return isMinimum ? { minPrice: amount } : { maxPrice: amount };
}

export function parseIntent(message: string, history: ChatTurn[]): ChatIntent {
  const folded = foldTurkish(message);
  const previous = history.filter((turn) => turn.role === "user").map((turn) => turn.text);
  const terms = extractTerms(folded);
  const contextTerms = extractTerms(foldTurkish(previous.join(" "))).filter((term) => !terms.includes(term));
  const budget = extractBudget(message);
  // "daha ucuzu var mı?" gibi devam sorularında önceki bütçe korunur.
  const inherited = budget.minPrice === undefined && budget.maxPrice === undefined ? extractBudget(previous.at(-1) ?? "") : budget;
  return { terms, contextTerms, ...inherited, ...(/\b(kisa|ince)\b/.test(folded) ? { maxPages: 220 } : {}) };
}
