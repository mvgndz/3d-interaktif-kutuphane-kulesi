"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

const [FLOOR, VIEW, BOOK] = ["kat", "gorunum", "kitap"];
/** Bu geçmiş kaydını kule mi ekledi? Eklediyse çıkarken geri gidilir, geçmişte fazladan adım kalmaz. */
const MARK = "kuleGirisi";
/** Okuma masası kendi geçmiş kaydını açtıysa: geri tuşu yalnızca masayı kapatır. */
const DESK = "kuleMasasi";

/** Adreste duran görünüm: dışarıda, bir katın içinde, kat kesitinde ya da meydanda. */
export type TowerView = { scene: "hero" } | { scene: "inside" | "model"; level: number } | { scene: "street" };
const HERO: TowerView = { scene: "hero" };

/** Geçersiz veya olmayan kat yok sayılır. */
export function parseFloor(value: string | null, floorCount: number): number | null {
  if (!value || !/^[1-9]$/.test(value)) return null;
  const level = Number(value);
  return level <= floorCount ? level : null;
}

/** `?kat=2` içerisi, `?kat=2&gorunum=kesit` kesiti, `?gorunum=cati` çatı katı kesiti, `?gorunum=giris` meydan. */
export function parseView(params: Pick<URLSearchParams, "get">, floorCount: number, roofLevel: number | null): TowerView {
  const level = parseFloor(params.get(FLOOR), floorCount);
  const view = params.get(VIEW);
  if (view === "giris") return { scene: "street" };
  if (view === "cati" && roofLevel !== null) return { scene: "model", level: roofLevel };
  if (level === null) return HERO;
  return { scene: view === "kesit" ? "model" : "inside", level };
}

/** `?kitap=dava`: okuma masasında açık kitabın kısa adı. */
export const parseBook = (params: Pick<URLSearchParams, "get">): string | null => {
  const slug = params.get(BOOK);
  return slug && /^[a-z0-9-]{1,200}$/.test(slug) ? slug : null;
};

export function addressOf(view: TowerView, roofLevel: number | null, current = ""): string {
  const params = new URLSearchParams(current);
  params.delete(FLOOR);
  params.delete(VIEW);
  params.delete(BOOK);
  if (view.scene === "street") params.set(VIEW, "giris");
  else if (view.scene === "model" && view.level === roofLevel) params.set(VIEW, "cati");
  else if (view.scene !== "hero") {
    params.set(FLOOR, String(view.level));
    if (view.scene === "model") params.set(VIEW, "kesit");
  }
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

const marked = (key: string = MARK) => Boolean((window.history.state as Record<string, unknown> | null)?.[key]);

/** Masanın geçmiş kaydı varsa önce ondan çıkar, sonra işi yapar. Böylece geçmişte fazladan adım birikmez. */
function afterDesk(then: () => void) {
  if (!marked(DESK)) return then();
  window.addEventListener("popstate", () => then(), { once: true });
  window.history.back();
}

/**
 * Bulunulan yer adreste durur: bağlantısı paylaşılabilir, tarayıcının geri tuşu kuleye döndürür. Kuleden ilk
 * ayrılış tek kayıt ekler; sonraki bütün geçişler aynı kaydı değiştirir, bir geri basış her yerden dışarı çıkarır.
 * Kanonik adres "/" olarak kalır, sunucu aynı sayfayı çizer.
 */
export function useTowerAddress(floorCount: number, roofLevel: number | null) {
  const params = useSearchParams();
  const view = useMemo(() => parseView(params, floorCount, roofLevel), [params, floorCount, roofLevel]);
  const isHero = view.scene === "hero";

  const book = useMemo(() => parseBook(params), [params]);

  const go = useCallback((next: TowerView) => afterDesk(() => {
    const url = addressOf(next, roofLevel, window.location.search);
    if (isHero) window.history.pushState({ [MARK]: true }, "", url);
    else window.history.replaceState({ [MARK]: marked() }, "", url);
  }), [isHero, roofLevel]);

  const leave = useCallback(() => afterDesk(() => {
    if (marked()) window.history.back();
    else window.history.replaceState(null, "", addressOf(HERO, roofLevel, window.location.search));
  }), [roofLevel]);

  /** Kitabı okuma masasına koyar. Masadan kitaba geçiş aynı kaydı değiştirir. */
  const openBook = useCallback((slug: string) => {
    const query = new URLSearchParams(window.location.search);
    const isOpen = parseBook(query) !== null;
    query.set(BOOK, slug);
    const state = { [MARK]: marked(), [DESK]: !isOpen || marked(DESK) };
    if (isOpen) window.history.replaceState(state, "", `/?${query}`);
    else window.history.pushState(state, "", `/?${query}`);
  }, []);

  const closeBook = useCallback(() => {
    const query = new URLSearchParams(window.location.search);
    if (parseBook(query) === null) return;
    if (marked(DESK)) return window.history.back();
    // Doğrudan bağlantıyla açılmış masa: geri gidilecek kayıt yoktur, adres sadeleşir.
    query.delete(BOOK);
    const text = query.toString();
    window.history.replaceState({ [MARK]: marked() }, "", text ? `/?${text}` : "/");
  }, []);

  /** Klasik görünüme geçerken: kule bilgisi adreste kalmaz. */
  const clear = useCallback(() => {
    if (!isHero || parseBook(new URLSearchParams(window.location.search))) window.history.replaceState(null, "", addressOf(HERO, roofLevel, window.location.search));
  }, [isHero, roofLevel]);

  return { view, book, go, leave, clear, openBook, closeBook };
}
