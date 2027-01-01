"use client";

import { ArrowRight, BookOpen, Gift, Sparkles, Undo2 } from "lucide-react";
import type { RefObject } from "react";
import type { TowerFloor } from "../adapters/floors";
import { THEMES } from "../themes/registry";
import { floorFacts, priceSpan } from "./floor-card";
import { TimeSlider } from "./time-slider";

type Props = {
  floor: TowerFloor;
  isStill: boolean;
  /** Dar ekranda ana düğme burada durur. */
  enterRef: RefObject<HTMLButtonElement | null> | null;
  isQuiet: boolean;
  onEnter: () => void;
  onBooks: () => void;
  onExperience: (kind: "tema" | "surpriz") => void;
  onLeave: () => void;
};
const chip = "kule-cam flex min-h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[0.92rem] font-medium whitespace-nowrap transition-colors hover:border-(--kule-altin)/60";

/** Kat kesitinin altı: katın adı ve gerçek sayıları, deneyimler, saat. */
export function ModelHud({ floor, isStill, enterRef, isQuiet, onEnter, onBooks, onExperience, onLeave }: Props) {
  const price = priceSpan(floor.priceRange);
  return (
    <div className="kule-alt kule-maket pointer-events-none! *:pointer-events-auto">
      <div className="pointer-events-none! min-w-0 *:pointer-events-auto">
        <h2 className="kule-yazi text-[clamp(1.7rem,3vw,2.7rem)] leading-none font-medium tracking-[-0.015em] max-md:hidden">{floor.name}</h2>
        <p role="status" className="kule-yazi mt-2 text-[0.95rem] text-[#dcd8cf] max-md:mt-0"><span className="md:sr-only">{floor.name} · </span>{floorFacts(floor)}{price && <span className="tabular-nums max-md:hidden"> · {price}</span>}</p>
        <button type="button" onClick={onLeave} className="kule-cam mt-4 flex min-h-11 items-center gap-2.5 rounded-full px-5 font-medium hover:border-(--kule-altin)/60 max-md:hidden"><Undo2 aria-hidden className="size-4.5 text-(--kule-altin)" />Kuleye Dön</button>
      </div>
      <TimeSlider isStill={isStill} />
      <div hidden={isQuiet} className="kule-serit">
        <button type="button" onClick={() => onExperience("tema")} className={chip}><Sparkles aria-hidden className="size-4.5 text-(--kule-altin)" />{THEMES[floor.theme].action}</button>
        <button type="button" onClick={() => onExperience("surpriz")} className={chip}><Gift aria-hidden className="size-4.5 text-(--kule-altin)" />Sürpriz kitap</button>
        <button type="button" onClick={onBooks} className={chip}><BookOpen aria-hidden className="size-4.5 text-(--kule-altin)" />Kitaplar</button>
      </div>
      {enterRef && (
        <div className="flex gap-2 md:hidden">
          <button type="button" onClick={onLeave} className="kule-cam flex min-h-12 items-center gap-2 rounded-full px-5 font-medium"><Undo2 aria-hidden className="size-4.5 text-(--kule-altin)" />Kuleye Dön</button>
          <button ref={enterRef} type="button" onClick={onEnter} className="kule-eylem min-h-12! grow justify-center px-5!">İçeri Gir<ArrowRight aria-hidden className="size-4.5" /></button>
        </div>
      )}
    </div>
  );
}
