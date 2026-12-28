/** Ana sayfanın iki görünümü: 3D kule ve klasik vitrin. */
export type StorefrontMode = "kule" | "klasik";

export const MODE_COOKIE = "ms_vitrin";
const DAY_SECONDS = 86_400;

const isMode = (value: string | undefined): value is StorefrontMode => value === "kule" || value === "klasik";

/** Seçim yoksa vitrin kuledir. */
export const parseMode = (value: string | undefined): StorefrontMode => (isMode(value) ? value : "kule");

const listeners = new Set<() => void>();

export function subscribeMode(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readCookie = () => document.cookie.split("; ").find((item) => item.startsWith(`${MODE_COOKIE}=`))?.slice(MODE_COOKIE.length + 1);

export const currentMode = () => parseMode(readCookie());
/** Okur görünümü kendisi mi seçti? Seçtiyse yavaş çizici denetimi atlanır. */
export const hasChosenTower = () => readCookie() === "kule";

/**
 * Tercih çerezde durur; sunucu bir sonraki açılışta doğru görünümü çizer, sayfa zıplamaz.
 * Cihaz yetersizliği nedeniyle yapılan geçiş yalnızca bir gün hatırlanır.
 */
export function saveMode(mode: StorefrontMode, reason: "choice" | "device" = "choice") {
  const maxAge = reason === "choice" ? 365 * DAY_SECONDS : DAY_SECONDS;
  document.cookie = `${MODE_COOKIE}=${mode}; path=/; max-age=${maxAge}; samesite=lax`;
  listeners.forEach((listener) => listener());
}
