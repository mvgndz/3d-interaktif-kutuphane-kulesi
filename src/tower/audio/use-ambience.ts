"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { EffectName } from "./config";
import { AmbienceEngine } from "./engine";

const STORAGE_KEY = "ms_kule_ses";

const wasMuted = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === "kapali";
  } catch {
    return false;
  }
};

const remember = (isOn: boolean) => {
  try {
    localStorage.setItem(STORAGE_KEY, isOn ? "acik" : "kapali");
  } catch {
    // Depolama kapalıysa tercih yalnızca bu ziyaret boyunca geçerlidir.
  }
};

export function useAmbience() {
  const engine = useRef<AmbienceEngine | null>(null);
  const [isOn, setOn] = useState(false);

  useEffect(
    () => () => {
      engine.current?.dispose();
      engine.current = null;
    },
    [],
  );

  const play = useCallback(async () => {
    engine.current ??= new AmbienceEngine();
    try {
      await engine.current.start();
      setOn(true);
    } catch {
      setOn(false);
    }
  }, []);

  /** Okurun kendi seçimi: hatırlanır. */
  const toggle = useCallback(() => {
    remember(!isOn);
    if (isOn) {
      engine.current?.stop();
      setOn(false);
    } else void play();
  }, [isOn, play]);

  /** "İçeri Gir" ilk izinli harekettir; daha önce sesi kapatan okura ses açılmaz. */
  const begin = useCallback(() => {
    if (!isOn && !wasMuted()) void play();
  }, [isOn, play]);

  /** Sahnenin her karede bildirdiği konum; ses kapalıyken de son değer motorda kalır. */
  const travel = useCallback((indoor: number, speed: number) => engine.current?.travel(indoor, speed), []);

  const effect = useCallback((name: EffectName) => engine.current?.effect(name), []);

  const setTime = useCallback((time: number) => engine.current?.setTime(time), []);
  const setIntimate = useCallback((isIntimate: boolean) => engine.current?.setIntimate(isIntimate), []);

  return { isOn, toggle, begin, travel, effect, setTime, setIntimate };
}
