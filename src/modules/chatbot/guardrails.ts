import { z } from "zod";
import type { Candidate } from "./retrieval";

const modelReplySchema = z.object({ answer: z.string().trim().min(1).max(4000), books: z.array(z.number().int()).max(20) });

const PRICE = /(?:₺\s*(\d[\d.]*(?:,\d{1,2})?))|(?:(\d[\d.,]*)\s*(?:TL|₺|lira))/gi;

/**
 * Model kurala rağmen fiyat yazarsa ve bu fiyat ne listede ne de okurun mesajında varsa,
 * o cümle yanıttan çıkarılır. Gerçek fiyat zaten kitap kartında veritabanından gösterilir.
 */
export function removeUnknownPrices(answer: string, books: Pick<Candidate, "price">[], userMessage: string): string {
  const known = new Set<number>(books.map((book) => book.price));
  const toKurus = (raw: string) => Math.round(Number(raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw.replace(/\.$/, "")) * 100);
  for (const match of userMessage.matchAll(/\d[\d.,]*/g)) known.add(toKurus(match[0]));
  const sentences = answer.split(/(?<=[.!?…])\s+(?=\D)/);
  return sentences
    .filter((sentence) => [...sentence.matchAll(PRICE)].every((match) => known.has(toKurus(match[1] ?? match[2] ?? ""))))
    .join(" ")
    .trim();
}

/** Model çıktısını doğrular: bozuk JSON reddedilir, listede olmayan numaralar atılır. */
export function parseModelReply(raw: string, books: Candidate[], userMessage: string): { answer: string; books: Candidate[] } | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = modelReplySchema.safeParse(json);
  if (!parsed.success) return null;
  const selected = [...new Set(parsed.data.books)].flatMap((number) => books[number - 1] ?? []).slice(0, 4);
  const answer = removeUnknownPrices(parsed.data.answer.replace(/[*_#`]+/g, ""), books, userMessage).slice(0, 1200);
  if (!answer) return selected.length > 0 ? { answer: "Size şu kitapları önerebilirim:", books: selected } : null;
  return { answer, books: selected };
}
