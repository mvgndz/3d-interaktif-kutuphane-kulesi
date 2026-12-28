const TIME_ZONE = "Europe/Istanbul";
const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: TIME_ZONE });
const shortFormat = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: TIME_ZONE });
const dateTimeFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE });

export const formatDate = (date: Date) => dateFormat.format(date);
export const formatShortDate = (date: Date) => shortFormat.format(date);
export const formatDateTime = (date: Date) => dateTimeFormat.format(date);

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
export const fromNow = (ms: number) => new Date(Date.now() + ms);

/** Türkiye kalıcı olarak UTC+3 kullanır; "2026-01-31" → o günün İstanbul gece yarısı. */
export const istanbulDayStart = (isoDay: string) => new Date(`${isoDay}T00:00:00+03:00`);
export const toIstanbulDay = (date: Date) => new Date(date.getTime() + 3 * HOUR).toISOString().slice(0, 10);
