"use client";

import { Moon, Sun } from "lucide-react";
import { clockLabel, DAY, DAY_PART_LABELS, dayPartOf, NIGHT, towerClock, useTimeOfDay } from "../time/clock";

/** Günün saati: sahnedeki bütün ışıklar bu tek değerden gelir. */
export function TimeSlider({ isStill }: { /** Hareket azaltma açıksa simgeler anında geçer. */ isStill: boolean }) {
  const time = useTimeOfDay();
  const label = clockLabel(time);
  return (
    <div role="group" aria-label="Günün saati" className="kule-saat kule-cam">
      <button type="button" aria-label="Gün ışığı" aria-pressed={time < 0.02} onClick={() => towerClock.set(DAY, !isStill)}><Sun aria-hidden className="size-4.5" /></button>
      <input
        type="range" min={0} max={1000} step={1} value={Math.round(time * 1000)} aria-label="Saat" aria-valuetext={`${label}, ${DAY_PART_LABELS[dayPartOf(time)]}`}
        onChange={(event) => towerClock.set(Number(event.currentTarget.value) / 1000)}
      />
      <button type="button" aria-label="Gece" aria-pressed={time > 0.98} onClick={() => towerClock.set(NIGHT, !isStill)}><Moon aria-hidden className="size-4.5" /></button>
      <output aria-hidden className="tabular-nums">{label}</output>
    </div>
  );
}
