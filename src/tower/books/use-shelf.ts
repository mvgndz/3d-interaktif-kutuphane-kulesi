"use client";

import { useMemo } from "react";
import type { ShelfBook } from "../adapters/shelf-logic";
import { useTowerQuery } from "../experiences/use-books";
import type { Shelf } from "../scene/stage";

/** Bulunulan katın gerçek kitapları. Yalnızca kata gelince istenir; istek düşerse raf süs ciltleriyle kalır. */
export function useShelf(level: number | null, plaques: readonly string[] | null): Shelf | null {
  const { data } = useTowerQuery<{ books: ShelfBook[] }>(level === null ? null : `tur=raf&kat=${level}`);
  return useMemo(() => (level !== null && data && plaques ? { level, books: data.books, plaques } : null), [level, data, plaques]);
}
