import { DAY, istanbulDayStart, toIstanbulDay } from "@/lib/dates";
import type { DayRange } from "./stats";

export const PRESETS = [7, 30, 90, 365] as const;
const MAX_DAYS = 366;
const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && toIstanbulDay(istanbulDaySafe(value)) === value;
function istanbulDaySafe(value: string): Date {
  const date = istanbulDayStart(value);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

/** `gun` hazır aralığı, `bas` ve `bitis` özel aralığı seçer. Geçersiz değerlerde son 30 gün döner. */
export function parseRange(params: Record<string, string | string[] | undefined>, now = new Date()): DayRange & { preset?: number } {
  const today = toIstanbulDay(now);
  const { bas, bitis } = params;
  if (isDay(bas) && isDay(bitis) && bas <= bitis) {
    const length = (istanbulDayStart(bitis).getTime() - istanbulDayStart(bas).getTime()) / DAY + 1;
    if (length <= MAX_DAYS) return { from: bas, to: bitis };
  }
  const preset = PRESETS.find((days) => String(days) === params.gun) ?? 30;
  return { from: toIstanbulDay(new Date(now.getTime() - (preset - 1) * DAY)), to: today, preset };
}
