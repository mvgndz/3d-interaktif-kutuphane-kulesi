"use client";

import { useCallback, useEffect, useState } from "react";

type State<T> = { key: string; data: T | null; hasFailed: boolean };

/** `/api/kule` okuması. `query` null iken istek atılmaz; sorgu değişince eski yanıt gösterilmez. */
export function useTowerQuery<T>(query: string | null): { data: T | null; isLoading: boolean; hasFailed: boolean; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State<T>>({ key: "", data: null, hasFailed: false });
  const key = `${query}#${attempt}`;
  useEffect(() => {
    if (query === null) return;
    const controller = new AbortController();
    fetch(`/api/kule?${query}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        setState({ key, data: (await response.json()) as T, hasFailed: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, data: null, hasFailed: true });
      });
    return () => controller.abort();
  }, [query, key]);
  const isCurrent = state.key === key;
  return {
    data: isCurrent ? state.data : null, hasFailed: isCurrent && state.hasFailed, isLoading: query !== null && !isCurrent,
    retry: useCallback(() => setAttempt((value) => value + 1), []),
  };
}
