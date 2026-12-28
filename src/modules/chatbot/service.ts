import "server-only";
import { z } from "zod";
import type { ChatOutcome } from "@/generated/prisma/enums";
import { sha256 } from "@/lib/crypto";
import { fromNow, MINUTE } from "@/lib/dates";
import { db } from "@/lib/db";
import { getEnv, isBankTransferConfigured, isGeminiConfigured, isIyzicoConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { consumeRateLimit, enforceRateLimit } from "@/lib/rate-limit";
import { foldTurkish } from "@/lib/text";
import { getShippingPolicy } from "@/modules/shipping/rates";
import { answerFromFaq } from "./faq";
import { askGemini, GeminiError } from "./gemini";
import { parseModelReply } from "./guardrails";
import { parseIntent } from "./intent";
import { renderCatalogContext } from "./prompt";
import { findBookBySlug, loadCandidates, MAX_CANDIDATES, retrieveCandidates, type Candidate } from "./retrieval";
import type { ChatBook, ChatReply, ChatRequest } from "./schemas";

const CACHE_TTL = 30 * MINUTE;
const cachedReplySchema = z.object({ answer: z.string(), bookIds: z.array(z.string()) });

type Usage = { model?: string; inputTokens?: number; outputTokens?: number; cachedTokens?: number; bookCount?: number; errorCode?: string };
type Identity = { ip: string; userId: string | null };

const toChatBook = (book: Candidate): ChatBook => ({
  slug: book.slug, title: book.title, author: book.author, price: book.price, listPrice: book.listPrice, coverImage: book.coverImage, coverColor: book.coverColor, inStock: book.inStock,
});

const catalogLink = { label: "Tüm kitapları görün", href: "/kitaplar" };

/** Kullanım kaydı: token sayıları tutulur, mesaj metni tutulmaz. */
async function recordUsage(identity: Identity, outcome: ChatOutcome, startedAt: number, usage: Usage = {}) {
  const latencyMs = Date.now() - startedAt;
  logger.info("Danışman yanıtı", { outcome, latencyMs, ...usage });
  try {
    await db.chatUsage.create({ data: { userId: identity.userId, outcome, latencyMs, ...usage } });
  } catch (error) {
    logger.error("Danışman kullanım kaydı yazılamadı", { error });
  }
}

async function enforceChatLimits(ip: string) {
  await enforceRateLimit({ name: "chat-minute", limit: getEnv().CHAT_REQUESTS_PER_MINUTE, windowSeconds: 60 }, sha256(ip));
}

/** Günlük sınırlar yalnızca model çağrısında harcanır; hazır yanıtlar ve önbellek ücretsizdir. */
async function withinModelBudget(ip: string): Promise<boolean> {
  const env = getEnv();
  const personal = await consumeRateLimit({ name: "chat-day", limit: env.CHAT_REQUESTS_PER_DAY, windowSeconds: 86_400 }, sha256(ip));
  if (!personal.allowed) return false;
  return (await consumeRateLimit({ name: "chat-global-day", limit: env.CHAT_GLOBAL_DAILY_LIMIT, windowSeconds: 86_400 }, "tumu")).allowed;
}

async function readCache(key: string): Promise<{ answer: string; books: Candidate[] } | null> {
  const entry = await db.cacheEntry.findUnique({ where: { key } });
  if (!entry || entry.expiresAt <= new Date()) return null;
  const parsed = cachedReplySchema.safeParse(entry.value);
  if (!parsed.success) return null;
  // Yanıt önbellekten, fiyat ve stok veritabanından gelir. Tükenen kitap varsa yeniden sorulur.
  const books = await loadCandidates(parsed.data.bookIds);
  if (books.length !== parsed.data.bookIds.length || books.some((book) => !book.inStock)) return null;
  return { answer: parsed.data.answer, books };
}

const writeCache = (key: string, reply: { answer: string; books: Candidate[] }) => {
  const data = { value: { answer: reply.answer, bookIds: reply.books.map((book) => book.id) }, expiresAt: fromNow(CACHE_TTL) };
  return db.cacheEntry.upsert({ where: { key }, create: { key, ...data }, update: data });
};

const FALLBACK_REASON: Record<string, string> = {
  LIMITED: "Bugünkü danışman hakkı doldu.",
  NOT_CONFIGURED: "Danışman şu anda çevrim dışı.",
  DEFAULT: "Danışman şu anda yanıt veremiyor.",
};

/** Model yokken de işe yarar yanıt: katalog aramasının sonucu, öyle olduğu belirtilerek. */
function fallbackReply(reason: string, books: Candidate[], matched: boolean): ChatReply {
  const lead = FALLBACK_REASON[reason] ?? FALLBACK_REASON.DEFAULT!;
  const found = matched && books.length > 0;
  return {
    answer: found ? `${lead} Yine de katalogda aramanıza en yakın kitapları buldum:` : `${lead} Kitapları katalogdan arayabilirsiniz.`,
    books: found ? books.slice(0, 3).map(toChatBook) : [],
    links: [catalogLink],
  };
}

export async function chat(request: ChatRequest, identity: Identity): Promise<ChatReply> {
  const startedAt = Date.now();
  await enforceChatLimits(identity.ip);

  const faq = answerFromFaq(request.message, { shipping: getShippingPolicy(), card: isIyzicoConfigured(), bankTransfer: isBankTransferConfigured() });
  if (faq) {
    await recordUsage(identity, "FAQ", startedAt);
    return faq;
  }

  const intent = parseIntent(request.message, request.history);
  const [focus, retrieved] = await Promise.all([request.bookSlug ? findBookBySlug(request.bookSlug) : null, retrieveCandidates(intent)]);
  const books = focus ? [focus, ...retrieved.books.filter((book) => book.id !== focus.id)].slice(0, MAX_CANDIDATES) : retrieved.books;
  if (books.length === 0) {
    await recordUsage(identity, "NO_MATCH", startedAt);
    return { answer: "Bu ölçütlere uyan, stokta bir kitap bulamadım. Bütçeyi biraz genişletir veya başka bir tür yazarsanız yeniden bakarım.", books: [], links: [catalogLink] };
  }

  const cacheKey = request.history.length === 0 ? `chat:${sha256([getEnv().GEMINI_MODEL, foldTurkish(request.message), request.bookSlug ?? ""].join("|"))}` : null;
  if (cacheKey) {
    const cached = await readCache(cacheKey);
    if (cached) {
      await recordUsage(identity, "CACHE", startedAt, { bookCount: cached.books.length });
      return { answer: cached.answer, books: cached.books.map(toChatBook), links: [] };
    }
  }

  if (!isGeminiConfigured()) {
    await recordUsage(identity, "ERROR", startedAt, { errorCode: "NOT_CONFIGURED" });
    return fallbackReply("NOT_CONFIGURED", books, retrieved.matched);
  }
  if (!(await withinModelBudget(identity.ip))) {
    await recordUsage(identity, "LIMITED", startedAt);
    return fallbackReply("LIMITED", books, retrieved.matched);
  }

  try {
    const context = renderCatalogContext(books, { matched: retrieved.matched || focus !== null, focusId: focus?.id });
    const model = await askGemini(context, request.history, request.message);
    const usage: Usage = { model: getEnv().GEMINI_MODEL, inputTokens: model.inputTokens, outputTokens: model.outputTokens, cachedTokens: model.cachedTokens };
    const reply = parseModelReply(model.text, books, request.message);
    if (!reply) {
      await recordUsage(identity, "ERROR", startedAt, { ...usage, errorCode: "INVALID_OUTPUT" });
      return fallbackReply("DEFAULT", books, retrieved.matched);
    }
    await recordUsage(identity, "MODEL", startedAt, { ...usage, bookCount: reply.books.length });
    if (cacheKey) await writeCache(cacheKey, reply);
    return { answer: reply.answer, books: reply.books.map(toChatBook), links: [] };
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    const errorCode = error instanceof GeminiError ? error.reason : error.code;
    logger.warn("Gemini çağrısı başarısız", { errorCode, cause: error.cause });
    await recordUsage(identity, "ERROR", startedAt, { model: getEnv().GEMINI_MODEL, errorCode });
    return fallbackReply("DEFAULT", books, retrieved.matched);
  }
}
