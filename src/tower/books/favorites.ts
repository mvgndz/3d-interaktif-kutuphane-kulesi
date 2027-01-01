"use client";

import { useSyncExternalStore } from "react";

export const FAVORITES_KEY = "ms_favoriler";
/** Sunucu tek istekte en çok bu kadar kitap okur. */
export const MAX_FAVORITES = 100;
const BOOK_ID = /^[a-z0-9]{8,40}$/;

/**
 * Favorilerin durduğu yer. Arayüz yalnızca bu sözleşmeyi bilir: ileride hesaba bağlı bir tabloya geçilirse
 * yalnızca `favoritesAdapter` değişir. Liste yeniden eskiye sıralı kitap kimlikleridir; fiyat ve stok saklanmaz.
 */
export type FavoritesAdapter = {
  read: () => readonly string[];
  subscribe: (listener: () => void) => () => void;
  /** Ekler veya çıkarır; son durumu döner. */
  toggle: (id: string) => boolean;
  remove: (ids: readonly string[]) => void;
};

const EMPTY: readonly string[] = [];

/** Depodaki bilgi elle değiştirilmiş olabilir; kimliğe benzemeyen her şey atılır. */
export function parseFavorites(text: string | null): readonly string[] {
  if (!text) return EMPTY;
  try {
    const data: unknown = JSON.parse(text);
    if (!Array.isArray(data)) return EMPTY;
    const ids = [...new Set(data.filter((id): id is string => typeof id === "string" && BOOK_ID.test(id)))].slice(0, MAX_FAVORITES);
    return ids.length > 0 ? ids : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** Favoriler bu tarayıcıda durur, sunucuya gönderilmez. Depolama kapalıysa yalnızca bu ziyaret boyunca yaşar. */
export function createLocalFavorites(storage: () => Storage): FavoritesAdapter {
  let memory: { text: string | null; ids: readonly string[] } = { text: null, ids: EMPTY };
  const listeners = new Set<() => void>();
  const read = () => {
    let text = memory.text;
    try {
      text = storage().getItem(FAVORITES_KEY);
    } catch {
      // Bellekteki kopya yeter.
    }
    if (text !== memory.text) memory = { text, ids: parseFavorites(text) };
    return memory.ids;
  };
  const write = (ids: readonly string[]) => {
    const text = ids.length > 0 ? JSON.stringify(ids) : null;
    memory = { text, ids: ids.length > 0 ? ids : EMPTY };
    try {
      if (text) storage().setItem(FAVORITES_KEY, text);
      else storage().removeItem(FAVORITES_KEY);
    } catch {
      // Yukarıdaki gibi.
    }
    listeners.forEach((listener) => listener());
  };
  return {
    read,
    subscribe: (listener) => {
      listeners.add(listener);
      window.addEventListener("storage", listener);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", listener);
      };
    },
    toggle: (id) => {
      const ids = read();
      const isNew = !ids.includes(id);
      write(isNew ? [id, ...ids].slice(0, MAX_FAVORITES) : ids.filter((other) => other !== id));
      return isNew;
    },
    remove: (gone) => write(read().filter((id) => !gone.includes(id))),
  };
}

export const favoritesAdapter: FavoritesAdapter = createLocalFavorites(() => window.localStorage);

/** Sunucuda ve ilk boyamada boştur; tarayıcıdaki liste hidrasyondan sonra gelir. */
export const useFavorites = () => useSyncExternalStore(favoritesAdapter.subscribe, favoritesAdapter.read, () => EMPTY);
