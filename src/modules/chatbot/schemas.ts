import { z } from "zod";

export const MAX_MESSAGE_LENGTH = 300;
export const HISTORY_LIMIT = 4;

/** Uzun geçmiş hata vermez: son 4 mesaj, her biri 300 karaktere kısaltılır. */
export const chatRequestSchema = z.object({
  message: z.string().trim().min(2, "Birkaç kelimeyle ne aradığınızı yazın.").max(MAX_MESSAGE_LENGTH, `Mesaj en fazla ${MAX_MESSAGE_LENGTH} karakter olabilir.`),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) }))
    .max(50)
    .default([])
    .transform((items) => items.slice(-HISTORY_LIMIT).map((item) => ({ ...item, text: item.text.slice(0, MAX_MESSAGE_LENGTH) }))),
  bookSlug: z.string().regex(/^[a-z0-9-]{1,100}$/).optional(),
});

export type ChatRequest = z.output<typeof chatRequestSchema>;
export type ChatTurn = ChatRequest["history"][number];

export type ChatBook = { slug: string; title: string; author: string; price: number; listPrice: number | null; coverImage: string | null; coverColor: string; inStock: boolean };
export type ChatReply = { answer: string; books: ChatBook[]; links: { label: string; href: string }[] };
