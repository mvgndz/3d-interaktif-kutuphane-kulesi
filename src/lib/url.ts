import { getEnv } from "./env";

export const absoluteUrl = (path = "/") => new URL(path, getEnv().APP_URL).toString();

/** Yalnızca site içi yönlendirmeye izin verir (açık yönlendirme koruması). */
export function safeRedirectPath(input: unknown, fallback = "/hesabim"): string {
  if (typeof input !== "string" || !input.startsWith("/") || input.startsWith("//") || /[\\\u0000-\u001f]/.test(input)) return fallback;
  try {
    const url = new URL(input, "http://site.local");
    return url.origin === "http://site.local" ? `${url.pathname}${url.search}` : fallback;
  } catch {
    return fallback;
  }
}
