import "server-only";
import { GoogleGenAI } from "@google/genai";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { RESPONSE_SCHEMA, SYSTEM_INSTRUCTION } from "./prompt";
import type { ChatTurn } from "./schemas";

export type ModelReply = { text: string; inputTokens: number; outputTokens: number; cachedTokens: number };

export class GeminiError extends AppError {
  constructor(readonly reason: "QUOTA" | "TIMEOUT" | "AUTH" | "INCOMPLETE" | "UNAVAILABLE", cause?: unknown) {
    super("EXTERNAL", "Danışman şu anda yanıt veremiyor.", { cause });
    this.name = "GeminiError";
  }
}

const TIMEOUT_MS = 15_000;
let client: { key: string; ai: GoogleGenAI } | undefined;

function getClient(): GoogleGenAI {
  const { GEMINI_API_KEY: apiKey, GEMINI_BASE_URL: baseUrl } = getEnv();
  if (!apiKey) throw new AppError("NOT_CONFIGURED", "Danışman yapılandırılmamış.");
  if (client?.key !== apiKey + baseUrl) client = { key: apiKey + baseUrl, ai: new GoogleGenAI({ apiKey, httpOptions: baseUrl ? { baseUrl } : undefined }) };
  return client.ai;
}

const step = (turn: ChatTurn) => ({
  type: turn.role === "user" ? ("user_input" as const) : ("model_output" as const),
  content: [{ type: "text" as const, text: turn.text }],
});

function classify(error: unknown): GeminiError {
  const status = (error as { status?: unknown }).status;
  if (status === 429) return new GeminiError("QUOTA", error);
  if (status === 401 || status === 403) return new GeminiError("AUTH", error);
  if (error instanceof Error && /timeout|abort/i.test(`${error.name} ${error.message}`)) return new GeminiError("TIMEOUT", error);
  return new GeminiError("UNAVAILABLE", error);
}

/**
 * Interactions API çağrısı. `store: false` ile konuşma Google tarafında saklanmaz; bu yüzden kısa
 * geçmiş her istekte gönderilir. Otomatik yeniden deneme kapalıdır: kota hatasında token harcanmaz.
 */
export async function askGemini(context: string, history: ChatTurn[], message: string): Promise<ModelReply> {
  const ai = getClient();
  let interaction;
  try {
    interaction = await ai.interactions.create(
      {
        model: getEnv().GEMINI_MODEL,
        store: false,
        system_instruction: SYSTEM_INSTRUCTION,
        input: [...history.map(step), step({ role: "user", text: `${context}\n\nOKURUN MESAJI:\n${message}` })],
        generation_config: { max_output_tokens: 700, thinking_level: "low" },
        response_format: { type: "text", mime_type: "application/json", schema: RESPONSE_SCHEMA },
      },
      { timeout: TIMEOUT_MS, maxRetries: 0 },
    );
  } catch (error) {
    throw classify(error);
  }
  if (interaction.status !== "completed" || !interaction.output_text) throw new GeminiError("INCOMPLETE", `durum: ${interaction.status}`);
  const usage = interaction.usage;
  return {
    text: interaction.output_text,
    inputTokens: usage?.total_input_tokens ?? 0,
    outputTokens: (usage?.total_output_tokens ?? 0) + (usage?.total_thought_tokens ?? 0),
    cachedTokens: usage?.total_cached_tokens ?? 0,
  };
}
