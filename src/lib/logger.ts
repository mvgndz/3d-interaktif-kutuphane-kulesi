type Level = "debug" | "info" | "warn" | "error";
type Fields = Record<string, unknown>;

const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const SENSITIVE = /pass(word)?|secret|token|authorization|cookie|api[-_]?key|card|iban/i;

function threshold(): number {
  return ORDER[(process.env.LOG_LEVEL as Level) || "info"] ?? ORDER.info;
}

function sanitize(value: unknown, depth = 0): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack, cause: value.cause ? sanitize(value.cause, depth + 1) : undefined };
  }
  if (depth > 4 || value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => sanitize(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      // Sayaçlar (inputTokens gibi) sayı oldukları için gizlenmez.
      SENSITIVE.test(key) && typeof item !== "number" ? "[gizli]" : sanitize(item, depth + 1),
    ]),
  );
}

function write(level: Level, message: string, fields: Fields = {}) {
  if (ORDER[level] < threshold()) return;
  const entry = { time: new Date().toISOString(), level, message, ...(sanitize(fields) as Fields) };
  const line = process.env.NODE_ENV === "production" ? JSON.stringify(entry) : `[${level}] ${message} ${Object.keys(fields).length ? JSON.stringify(sanitize(fields)) : ""}`;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

/** Yapılandırılmış günlük: üretimde satır başına bir JSON nesnesi, hassas alanlar gizlenir. */
export const logger = {
  debug: (message: string, fields?: Fields) => write("debug", message, fields),
  info: (message: string, fields?: Fields) => write("info", message, fields),
  warn: (message: string, fields?: Fields) => write("warn", message, fields),
  error: (message: string, fields?: Fields) => write("error", message, fields),
};
