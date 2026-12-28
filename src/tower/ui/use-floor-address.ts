"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

const PARAM = "kat";
/** Bu geçmiş kaydını kule mi ekledi? Eklediyse çıkarken geri gidilir, geçmişte fazladan adım kalmaz. */
const MARK = "kuleGirisi";

const addressFor = (level: number | null) => {
  const params = new URLSearchParams(window.location.search);
  if (level === null) params.delete(PARAM);
  else params.set(PARAM, String(level));
  const query = params.toString();
  return query ? `/?${query}` : "/";
};

/** Geçersiz veya olmayan kat yok sayılır. */
export function parseFloor(value: string | null, floorCount: number): number | null {
  if (!value || !/^[1-9]$/.test(value)) return null;
  const level = Number(value);
  return level <= floorCount ? level : null;
}

/**
 * Bulunulan kat adreste durur (`/?kat=3`): bağlantısı paylaşılabilir, tarayıcının geri tuşu kuleye döndürür.
 * Kattan kata geçiş aynı kaydı değiştirir; kaç kat gezilirse gezilsin bir geri basış dışarı çıkarır.
 * Kanonik adres "/" olarak kalır, sunucu aynı sayfayı çizer.
 */
export function useFloorAddress(floorCount: number) {
  const level = parseFloor(useSearchParams().get(PARAM), floorCount);

  const enter = useCallback((next: number) => {
    if (level === null) window.history.pushState({ [MARK]: true }, "", addressFor(next));
    else window.history.replaceState({ [MARK]: Boolean((window.history.state as Record<string, unknown> | null)?.[MARK]) }, "", addressFor(next));
  }, [level]);

  const leave = useCallback(() => {
    if ((window.history.state as Record<string, unknown> | null)?.[MARK]) window.history.back();
    else window.history.replaceState(null, "", addressFor(null));
  }, []);

  /** Klasik görünüme geçerken: kat bilgisi adreste kalmaz. */
  const clear = useCallback(() => {
    if (parseFloor(new URLSearchParams(window.location.search).get(PARAM), 9) !== null) window.history.replaceState(null, "", addressFor(null));
  }, []);

  return { level, enter, leave, clear };
}
