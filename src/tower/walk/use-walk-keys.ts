"use client";

import { useEffect, type RefObject } from "react";
import type { TowerControls } from "../scene/stage";

const FORWARD: Record<string, number> = { KeyW: 1, ArrowUp: 1, KeyS: -1, ArrowDown: -1 };
const SIDE: Record<string, number> = { KeyD: 1, ArrowRight: 1, KeyA: -1, ArrowLeft: -1 };
/** Bu alanlarda tuşlar yazıya veya panelin kaydırılmasına aittir. */
const BUSY = "input, textarea, select, [role=dialog], .kule-yan";

/** WASD ve ok tuşları (fiziksel yerine göre; Türkçe F klavyede de aynı yerdedir), Shift ve E. */
export function useWalkKeys(controlsRef: RefObject<TowerControls | null>, isActive: boolean) {
  useEffect(() => {
    if (!isActive) return;
    const held = new Set<string>();
    const sum = (map: Record<string, number>) => Math.sign([...held].reduce((total, code) => total + (map[code] ?? 0), 0));
    const send = () => controlsRef.current?.steer(sum(FORWARD), sum(SIDE), held.has("ShiftLeft") || held.has("ShiftRight"));
    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || (event.target instanceof Element && event.target.closest(BUSY))) return;
      if (event.code === "KeyE" && !event.repeat) controlsRef.current?.interact();
      if (!(event.code in FORWARD) && !(event.code in SIDE) && !event.code.startsWith("Shift")) return;
      if (event.code.startsWith("Arrow")) event.preventDefault();
      held.add(event.code);
      send();
    };
    const up = (event: KeyboardEvent) => {
      if (held.delete(event.code)) send();
    };
    const release = () => {
      held.clear();
      send();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => {
      release();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }, [controlsRef, isActive]);
}
