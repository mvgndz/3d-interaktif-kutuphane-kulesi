"use client";

import { ArrowRight, Undo2 } from "lucide-react";
import { useEffect, useRef, type RefObject } from "react";
import type { TowerFloor } from "../adapters/floors";
import type { TowerControls } from "../scene/stage";
import { STOPS, type StopId } from "../scene/street";
import type { SnapshotStudio } from "../snapshots/studio";
import { useDayPart } from "../time/clock";
import { pinNumber, useSnapshot } from "./room-pins";
import { TimeSlider } from "./time-slider";

type Props = {
  stop: StopId;
  /** Lobideki gerçek seçki; kartın alt yazısı ve kitap listesi buradan gelir. */
  lobby: TowerFloor;
  isStill: boolean;
  isShown: boolean;
  studio: SnapshotStudio;
  controlsRef: RefObject<TowerControls | null>;
  enterRef: RefObject<HTMLButtonElement | null> | null;
  onStop: (stop: StopId) => void;
  onBooks: () => void;
  onEnter: () => void;
  onLeave: () => void;
};

function StopCard({ stop, text, isActive, studio, onHover, onClick }: { stop: (typeof STOPS)[number]; text: string; isActive: boolean; studio: SnapshotStudio; onHover: (isOver: boolean) => void; onClick: () => void }) {
  const shot = useSnapshot(studio, `durus-${stop.id}`);
  return (
    <li>
      <button type="button" aria-pressed={isActive} onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)} onFocus={() => onHover(true)} onBlur={() => onHover(false)} onClick={onClick} className="kule-durak">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {shot ? <img src={shot} alt="" width={160} height={90} /> : <span className="kule-onizleme-bos" />}
        <span className="min-w-0"><b>{stop.title}</b><small>{text}</small></span>
      </button>
    </li>
  );
}

/** Sokak kotu: meydandaki üç duruşun gerçek görselli kartları. */
export function ArrivalDock({ stop, lobby, isStill, isShown, studio, controlsRef, enterRef, onStop, onBooks, onEnter, onLeave }: Props) {
  const pins = useRef<(HTMLSpanElement | null)[]>([]);
  const part = useDayPart();
  useEffect(() => {
    const controls = controlsRef.current;
    controls?.setPins(pins.current);
    return () => { controls?.setPins([]); controls?.lightStop(null); };
  }, [controlsRef, isShown]);
  useEffect(() => {
    if (isShown) controlsRef.current?.requestStopShots();
  }, [controlsRef, part, isShown]);
  const collection = lobby.name.replace(/^Lobi & /, "");
  return (
    <>
      <div aria-hidden className="kule-pinler">{STOPS.map(({ id }, index) => <span key={id} ref={(element) => { pins.current[index] = element; }} data-secili={stop === id} className="kule-pin kule-pin-kucuk"><i>{pinNumber(index)}</i></span>)}</div>
      <div className="kule-alt kule-giris pointer-events-none! *:pointer-events-auto">
        <div className="flex flex-wrap items-center gap-3 max-md:w-full max-md:justify-between">
          <button type="button" onClick={onLeave} className="kule-cam flex min-h-11 items-center gap-2.5 rounded-full px-5 font-medium hover:border-(--kule-altin)/60"><Undo2 aria-hidden className="size-4.5 text-(--kule-altin)" />Kuleye Dön</button>
          {enterRef && <button ref={enterRef} type="button" onClick={onEnter} className="kule-eylem min-h-11! px-5! md:hidden">İçeri Gir<ArrowRight aria-hidden className="size-4.5" /></button>}
        </div>
        <ul aria-label="Giriş noktaları" className="kule-duraklar">
          {STOPS.map((item) => (
            <StopCard
              key={item.id} stop={item} text={item.id === "secki" ? `${collection}, ${lobby.bookCount} kitap` : item.text} isActive={stop === item.id} studio={studio}
              onHover={(isOver) => controlsRef.current?.lightStop(isOver ? item.id : null)}
              onClick={() => { onStop(item.id); if (item.id === "secki") onBooks(); }}
            />
          ))}
        </ul>
        <TimeSlider isStill={isStill} />
      </div>
    </>
  );
}
