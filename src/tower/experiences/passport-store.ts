"use client";

import { useSyncExternalStore } from "react";
import { ERAS, LINES, MOODS, type Era, type Line, type Mood } from "./content";

export const PASSPORT_KEY = "ms_pasaport";
/** Bu kadar farklı kata girilince keşif mührü basılır. */
export const FLOORS_TO_EXPLORE = 3;

export const STAMPS = [
  { id: "kesif", label: "Kat keşfi", hint: `${FLOORS_TO_EXPLORE} farklı kata girin` },
  { id: "ikilem", label: "Düşünce ikilemi", hint: "Filozofların üç sorusunu yanıtlayın" },
  { id: "vaka", label: "Mini vaka", hint: "Kayıp Sayfa dosyasını çözün" },
  { id: "surpriz", label: "Sürpriz kitap", hint: "Bir paketi açın" },
  { id: "secki", label: "Seçki", hint: "Ruh hâline veya döneme göre seçin" },
] as const;
export type StampId = (typeof STAMPS)[number]["id"];

export type Passport = { floors: number[]; stamps: StampId[]; line?: Line; mood?: Mood; era?: Era };
const EMPTY: Passport = { floors: [], stamps: [] };

/** Depodaki bilgi elle değiştirilmiş olabilir; tanınmayan her şey atılır. */
export function parsePassport(text: string | null): Passport {
  if (!text) return EMPTY;
  try {
    const data = JSON.parse(text) as Record<string, unknown> | null;
    if (!data || typeof data !== "object") return EMPTY;
    const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
    const key = <T extends object>(source: T, value: unknown) => (typeof value === "string" && Object.hasOwn(source, value) ? (value as keyof T) : undefined);
    return {
      floors: [...new Set(list(data.floors).filter((level): level is number => Number.isInteger(level) && (level as number) > 0 && (level as number) < 10))],
      stamps: STAMPS.map(({ id }) => id).filter((id) => list(data.stamps).includes(id)),
      line: key(LINES, data.line), mood: key(MOODS, data.mood), era: key(ERAS, data.era),
    };
  } catch {
    return EMPTY;
  }
}

let memory: { text: string | null; passport: Passport } = { text: null, passport: EMPTY };
const listeners = new Set<() => void>();

function read(): Passport {
  let text = memory.text;
  try {
    text = localStorage.getItem(PASSPORT_KEY);
  } catch {
    // Depolama kapalıysa pasaport yalnızca bu ziyaret boyunca yaşar.
  }
  if (text !== memory.text) memory = { text, passport: parsePassport(text) };
  return memory.passport;
}

function write(passport: Passport | null) {
  const text = passport ? JSON.stringify(passport) : null;
  memory = { text, passport: passport ?? EMPTY };
  try {
    if (text) localStorage.setItem(PASSPORT_KEY, text);
    else localStorage.removeItem(PASSPORT_KEY);
  } catch {
    // Yukarıdaki gibi: bellekteki kopya yeter.
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};

/** Sunucuda ve ilk boyamada boştur; tarayıcı bilgisi hidrasyondan sonra gelir. */
export const usePassport = () => useSyncExternalStore(subscribe, read, () => EMPTY);

/** Mührü ve varsa seçimi işler; mühür ilk kez basıldıysa true döner. */
export function earnStamp(id: StampId, choice: Pick<Passport, "line" | "mood" | "era"> = {}): boolean {
  const passport = read();
  const isNew = !passport.stamps.includes(id);
  write({ ...passport, ...choice, stamps: isNew ? [...passport.stamps, id] : passport.stamps });
  return isNew;
}

export function visitFloor(level: number): boolean {
  const passport = read();
  if (passport.floors.includes(level)) return false;
  const floors = [...passport.floors, level];
  write({ ...passport, floors });
  return floors.length >= FLOORS_TO_EXPLORE && earnStamp("kesif");
}

export const resetPassport = () => write(null);

/** Yalnızca yapılan seçimlerden kurulan okuma profili. */
export function profileOf({ line, mood, era, stamps }: Passport): { text: string; trail: string[] } {
  const traits = [line && LINES[line].profile, era && ERAS[era].profile, mood && MOODS[mood].profile].filter((trait) => trait !== undefined);
  const trail = [line, era, mood, stamps.includes("vaka") ? "vaka" : undefined].filter((item) => item !== undefined);
  const nature = traits.length > 0 ? `${traits.join(", ")} bir okursunuz` : "her rafa eşit merakla bakan bir okursunuz";
  return {
    text: `${nature.charAt(0).toLocaleUpperCase("tr-TR")}${nature.slice(1)}.${stamps.includes("vaka") ? " İpuçlarını birleştirmeyi de seviyorsunuz." : ""}`,
    trail: trail.length > 0 ? trail : ["yagmurlu", "bilim"],
  };
}
