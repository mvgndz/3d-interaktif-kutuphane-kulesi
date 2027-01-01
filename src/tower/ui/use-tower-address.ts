"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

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

type Marks = { [MARK]?: boolean; [DESK]?: boolean };
/**
 * Kulenin yazdığı adresler ve işaretleri. Next.js, sunucu eylemi (sepete ekleme) sonrasında `history.state` içeriğini
 * baştan yazar; işaretin aslı bu yüzden burada, yedeği sayfa yenilense de kalsın diye geçmiş kaydındadır.
 */
const notes = new Map<string, Marks>();
const marked = (key: keyof Marks = MARK) => Boolean(notes.get(window.location.search)?.[key] ?? (window.history.state as Marks | null)?.[key]);

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
/** Adres doğrudan tarayıcıdan okunur: geri tuşu, sunucudan gelecek yanıtı beklemeden görünümü değiştirir. */
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
};
function write(how: "pushState" | "replaceState", url: string, marks: Marks) {
  window.history[how](marks, "", url);
  notes.set(window.location.search, marks);
  notify();
}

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
  // Sunucuda ve hidrasyonda Next.js'in bildiği adres; sonra tarayıcının adresi.
  const initial = useSearchParams().toString();
  const query = useSyncExternalStore(subscribe, () => window.location.search.slice(1), () => initial);
  // Logo gibi bir bağlantıyla aynı sayfaya gidilirse `popstate` gelmez.
  useEffect(notify, [initial]);
  const params = useMemo(() => new URLSearchParams(query), [query]);
  const view = useMemo(() => parseView(params, floorCount, roofLevel), [params, floorCount, roofLevel]);
  const isHero = view.scene === "hero";

  const book = useMemo(() => parseBook(params), [params]);

  const go = useCallback((next: TowerView) => afterDesk(() => {
    const url = addressOf(next, roofLevel, window.location.search);
    if (isHero) write("pushState", url, { [MARK]: true });
    else write("replaceState", url, { [MARK]: marked() });
  }), [isHero, roofLevel]);

  const leave = useCallback(() => afterDesk(() => {
    if (marked()) window.history.back();
    else write("replaceState", addressOf(HERO, roofLevel, window.location.search), {});
  }), [roofLevel]);

  /** Kitabı okuma masasına koyar. Masadan kitaba geçiş aynı kaydı değiştirir. */
  const openBook = useCallback((slug: string) => {
    const query = new URLSearchParams(window.location.search);
    const isOpen = parseBook(query) !== null;
    query.set(BOOK, slug);
    const state = { [MARK]: marked(), [DESK]: !isOpen || marked(DESK) };
    write(isOpen ? "replaceState" : "pushState", `/?${query}`, state);
  }, []);

  const closeBook = useCallback(() => {
    const query = new URLSearchParams(window.location.search);
    if (parseBook(query) === null) return;
    if (marked(DESK)) return window.history.back();
    // Doğrudan bağlantıyla açılmış masa: geri gidilecek kayıt yoktur, adres sadeleşir.
    query.delete(BOOK);
    const text = query.toString();
    write("replaceState", text ? `/?${text}` : "/", { [MARK]: marked() });
  }, []);

  /** Klasik görünüme geçerken: kule bilgisi adreste kalmaz. */
  const clear = useCallback(() => {
    if (!isHero || parseBook(new URLSearchParams(window.location.search))) write("replaceState", addressOf(HERO, roofLevel, window.location.search), {});
  }, [isHero, roofLevel]);

  return { view, book, go, leave, clear, openBook, closeBook };
}
