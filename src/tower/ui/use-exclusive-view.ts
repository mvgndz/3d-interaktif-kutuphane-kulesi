"use client";

import { useEffect, type RefObject } from "react";

/** Bildirimler, danışman paneli ve sayfa duyurusu kulenin üstünde de çalışır. */
const KEEP = "[aria-live], [role=dialog], next-route-announcer, script, style, link";

/** Kule ekranı kaplarken altındaki sayfa klavye ve ekran okuyucu için de kapanır; HTML yerinde kalır. */
export function useExclusiveView(ref: RefObject<HTMLElement | null>, isActive: boolean) {
  useEffect(() => {
    if (!isActive) return;
    const closed: Element[] = [];
    for (let node: Element | null = ref.current; node && node !== document.body; node = node.parentElement) {
      for (const sibling of node.parentElement?.children ?? []) {
        if (sibling === node || sibling.matches(KEEP) || sibling.hasAttribute("inert")) continue;
        sibling.setAttribute("inert", "");
        closed.push(sibling);
      }
    }
    return () => closed.forEach((element) => element.removeAttribute("inert"));
  }, [ref, isActive]);
}
