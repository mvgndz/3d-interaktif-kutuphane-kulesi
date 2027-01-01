import { useSyncExternalStore } from "react";

/** 0 sabah, 0.5 altın saat, 0.72 alacakaranlık, 1 gece. */
export const DEFAULT_TIME = 0.5;
export const DAY = 0;
export const NIGHT = 1;

/** Kaydırıcının yeri → günün dakikası. Arası doğrusaldır. */
const STOPS = [[0, 630], [0.5, 1065], [0.72, 1135], [1, 1290]] as const;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function minutesAt(time: number): number {
  const t = clamp01(time);
  const index = Math.max(1, STOPS.findIndex(([at]) => at >= t));
  const [[a, from], [b, to]] = [STOPS[index - 1]!, STOPS[index]!];
  return Math.round(from + ((to - from) * (t - a)) / (b - a));
}

/** "17:45" biçimindeki saatin kaydırıcıdaki yeri. */
export function timeAtMinutes(minutes: number): number {
  const index = Math.max(1, STOPS.findIndex(([, value]) => value >= minutes));
  const [[a, from], [b, to]] = [STOPS[index - 1] ?? STOPS[0], STOPS[index] ?? STOPS[3]];
  return clamp01(a + ((b - a) * (minutes - from)) / (to - from));
}

export function clockLabel(time: number): string {
  const minutes = minutesAt(time);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export type DayPart = "gunduz" | "altin" | "alaca" | "gece";
/** Mini görseller yalnızca bu dilim değişince tazelenir. */
export const dayPartOf = (time: number): DayPart => (time < 0.3 ? "gunduz" : time < 0.63 ? "altin" : time < 0.86 ? "alaca" : "gece");
export const DAY_PART_LABELS: Record<DayPart, string> = { gunduz: "Gün ışığı", altin: "Altın saat", alaca: "Alacakaranlık", gece: "Gece" };

/** Simgeye basınca geçişin süresi (sn). */
const GLIDE_SECONDS = 1.8;

type Glide = { from: number; clock: number };

/**
 * Kulenin saati. Kaydırıcı yazar, sahne her karede okur; React yalnızca görünen dakika değişince çizer.
 * Zamanın değişmesi yalnızca uniform yazar: gölgelendirici derlenmez, yansıma yeniden çekilmez.
 */
export class TowerClock {
  value = DEFAULT_TIME;
  goal = DEFAULT_TIME;
  private glide: Glide | null = null;
  private readonly listeners = new Set<() => void>();
  private shown = this.snapshot();

  /** Sürüklerken anında, simgeyle yumuşakça. */
  set(time: number, isSmooth = false) {
    this.goal = clamp01(time);
    this.glide = isSmooth && Math.abs(this.goal - this.value) > 0.004 ? { from: this.value, clock: 0 } : null;
    if (!this.glide) this.value = this.goal;
    this.notify();
  }

  update(delta: number) {
    if (!this.glide) return;
    this.glide.clock = Math.min(1, this.glide.clock + delta / GLIDE_SECONDS);
    const t = this.glide.clock;
    this.value = this.glide.from + (this.goal - this.glide.from) * (t * t * (3 - 2 * t));
    if (t >= 1) {
      this.value = this.goal;
      this.glide = null;
    }
    this.notify();
  }

  reset() {
    this.set(DEFAULT_TIME);
  }

  /** Ekranda görünen kadar ayrıntı: dakika. */
  private snapshot() {
    return Math.round(this.value * 1000) / 1000;
  }

  private notify() {
    const next = this.snapshot();
    if (next === this.shown) return;
    this.shown = next;
    this.listeners.forEach((listener) => listener());
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  readonly read = () => this.shown;
}

/** Sahne ve arayüz aynı saate bakar. */
export const towerClock = new TowerClock();
export const useTimeOfDay = () => useSyncExternalStore(towerClock.subscribe, towerClock.read, () => DEFAULT_TIME);
export const useDayPart = () => useSyncExternalStore(towerClock.subscribe, () => dayPartOf(towerClock.value), () => dayPartOf(DEFAULT_TIME));
