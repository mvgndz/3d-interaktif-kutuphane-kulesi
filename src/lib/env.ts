import { z } from "zod";
import { resolveAppUrl } from "./app-url";

/** Boş bırakılan değişken tanımsız sayılır; `.env.example` olduğu gibi kopyalanabilir. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

const withDefault = <T extends z.ZodType>(schema: T, fallback: z.output<T>) =>
  z.preprocess((value) => (value === "" || value === undefined ? fallback : value), schema);

const schema = z
  .object({
    NODE_ENV: withDefault(z.enum(["development", "test", "production"]), "development"),
    APP_URL: z.preprocess(() => resolveAppUrl(), z.url({ protocol: /^https?$/ })),
    DATABASE_URL: z.string().startsWith("postgres", "PostgreSQL bağlantı adresi olmalı"),
    DATABASE_POOL_MAX: withDefault(z.coerce.number().int().min(1).max(100), 10),
    LOG_LEVEL: withDefault(z.enum(["debug", "info", "warn", "error"]), "info"),
    ERROR_WEBHOOK_URL: optional(z.url()),
    TRUSTED_PROXY_COUNT: withDefault(z.coerce.number().int().min(1).max(5), 1),
    CRON_SECRET: optional(z.string().min(24, "En az 24 karakter olmalı")),
    UPLOAD_DIR: withDefault(z.string(), "./storage/uploads"),
    BLOB_READ_WRITE_TOKEN: optional(z.string()),
    BLOB_STORE_ID: optional(z.string()),

    SHIPPING_FEE_KURUS: withDefault(z.coerce.number().int().min(0), 5990),
    FREE_SHIPPING_THRESHOLD_KURUS: withDefault(z.coerce.number().int().min(0), 75000),

    SMTP_HOST: optional(z.string()),
    SMTP_PORT: withDefault(z.coerce.number().int(), 587),
    SMTP_USER: optional(z.string()),
    SMTP_PASSWORD: optional(z.string()),
    MAIL_FROM: withDefault(z.string(), "MasterStore <siparis@masterstore.cc>"),

    IYZICO_API_KEY: optional(z.string()),
    IYZICO_SECRET_KEY: optional(z.string()),
    IYZICO_BASE_URL: withDefault(z.url(), "https://sandbox-api.iyzipay.com"),

    BANK_NAME: optional(z.string()),
    BANK_ACCOUNT_HOLDER: optional(z.string()),
    BANK_IBAN: optional(z.string().transform((v) => v.replace(/\s/g, "").toUpperCase()).pipe(z.string().regex(/^TR\d{24}$/, "TR ile başlayan 26 karakterlik IBAN olmalı"))),

    GEMINI_API_KEY: optional(z.string()),
    GEMINI_MODEL: withDefault(z.string(), "gemini-3.5-flash-lite"),
    GEMINI_BASE_URL: optional(z.url()),
    CHAT_REQUESTS_PER_MINUTE: withDefault(z.coerce.number().int().min(1), 6),
    CHAT_REQUESTS_PER_DAY: withDefault(z.coerce.number().int().min(1), 40),
    CHAT_GLOBAL_DAILY_LIMIT: withDefault(z.coerce.number().int().min(1), 1000),

    SELLER_NAME: optional(z.string()),
    SELLER_ADDRESS: optional(z.string()),
    SELLER_PHONE: optional(z.string()),
    SELLER_EMAIL: optional(z.string()),
    SELLER_TAX_INFO: optional(z.string()),
    SELLER_MERSIS: optional(z.string()),
  })
  .superRefine((env, ctx) => {
    const together = (a: keyof typeof env, b: keyof typeof env) => {
      if (Boolean(env[a]) !== Boolean(env[b])) {
        ctx.addIssue({ code: "custom", path: [env[a] ? b : a], message: `${a} ile ${b} birlikte tanımlanmalı` });
      }
    };
    together("IYZICO_API_KEY", "IYZICO_SECRET_KEY");
    together("BANK_IBAN", "BANK_ACCOUNT_HOLDER");
    together("SMTP_USER", "SMTP_PASSWORD");
  });

export type Env = z.output<typeof schema>;

let cached: Env | undefined;

/** Ortam değişkenlerini ilk kullanımda doğrular. Derleme sırasında sır gerekmez. */
export function getEnv(): Env {
  if (cached) return cached;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const lines = result.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Ortam değişkenleri geçersiz:\n${lines.join("\n")}`);
  }
  cached = result.data;
  return cached;
}

/** Yalnızca testler için. */
export function resetEnvCache() {
  cached = undefined;
}

/** Vercel, bağladığı depoyu yeni projelerde BLOB_STORE_ID, eskilerde BLOB_READ_WRITE_TOKEN ile bildirir. */
export const isBlobConfigured = () => Boolean(getEnv().BLOB_READ_WRITE_TOKEN ?? getEnv().BLOB_STORE_ID);
export const isIyzicoConfigured = () => Boolean(getEnv().IYZICO_API_KEY);
export const isIyzicoSandbox = () => getEnv().IYZICO_BASE_URL !== "https://api.iyzipay.com";
export const isBankTransferConfigured = () => Boolean(getEnv().BANK_IBAN);
export const isGeminiConfigured = () => Boolean(getEnv().GEMINI_API_KEY);
export const isMailConfigured = () => Boolean(getEnv().SMTP_HOST);
