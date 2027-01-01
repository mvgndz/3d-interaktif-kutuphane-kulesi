"use client";

import { Footprints, LibraryBig, X } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import type { TowerFloor } from "../adapters/floors";
import type { Room } from "../scene/interior/plan";
import type { TowerControls } from "../scene/stage";
import type { SnapshotStudio } from "../snapshots/studio";
import { floorCode } from "./top-bar";
import { pinNumber, useSnapshot } from "./room-pins";

type Props = { floor: TowerFloor; rooms: readonly Room[]; index: number; studio: SnapshotStudio; controlsRef: RefObject<TowerControls | null>; onRoom: (index: number) => void; onWalk: () => void; onBooks: () => void; onClose: () => void };
const NUDGE: Record<string, readonly [number, number]> = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, 9], ArrowDown: [0, -9] };

/**
 * 360° oda penceresi. Görüntüyü aynı tuval çizer: pencere açılınca tuval bu çerçeveye taşınır, arkadaki sahnenin
 * yerine son karesinin bulanık hâli konur. Böylece ikinci bir sahne çizilmez.
 */
export function RoomModal360({ floor, rooms, index, studio, controlsRef, onRoom, onWalk, onBooks, onClose }: Props) {
  const room = rooms[index]!;
  const backdrop = useSnapshot(studio, "arka");
  const dialog = useRef<HTMLDivElement>(null);
  const compass = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const controls = controlsRef.current;
    controls?.setCompass(compass.current);
    return () => controls?.setCompass(null);
  }, [controlsRef]);

  const onKeyDown = (event: KeyboardEvent) => {
    const turn = NUDGE[event.key];
    if (turn) {
      event.preventDefault();
      controlsRef.current?.turn(...turn);
      return;
    }
    if (event.key !== "Tab") return;
    // Odak pencerenin içinde döner.
    const items = [...dialog.current!.querySelectorAll<HTMLElement>("button")];
    const [first, last] = [items[0], items.at(-1)];
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  };
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div aria-hidden onClick={onClose} className="kule-oda-arka">{backdrop && <img src={backdrop} alt="" />}</div>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="oda-baslik" aria-describedby="oda-metin" onKeyDown={onKeyDown} className="kule-oda">
        <div ref={compass} className="kule-pusula">
          <svg viewBox="-50 -50 100 100" aria-hidden>
            <circle r="46" className="kule-pusula-kadran" />
            {Array.from({ length: 24 }, (_, i) => <line key={i} y1={i % 6 === 0 ? -37 : -41} y2="-45" transform={`rotate(${i * 15})`} />)}
            <text y="-27" className="kule-pusula-kuzey">K</text>
            <g className="kule-pusula-koni"><path d="M0 0L-17.5 -33A37.4 37.4 0 0 1 17.5 -33Z" /><circle r="3.4" /></g>
          </svg>
          <p><b data-pusula className="tabular-nums">0°</b> <span data-pusula>K</span><small>{room.panoramaUrl ? "Panorama" : "Canlı görünüm"}</small></p>
        </div>
        <button ref={close} type="button" aria-label="Oda görünümünü kapat" onClick={onClose} className="kule-oda-kapat"><X aria-hidden className="size-5" /></button>
        <div className="kule-oda-serit">
          <div className="min-w-0">
            <p className="text-[0.78rem] font-semibold tracking-[0.05em] text-(--kule-altin) uppercase">{floorCode(floor)} · Bölüm {pinNumber(index)}</p>
            <h2 id="oda-baslik" className="mt-1 text-[clamp(1.5rem,2.6vw,2.2rem)] leading-none font-medium">{room.title}</h2>
            <p id="oda-metin" className="mt-1.5 text-[0.95rem] leading-snug text-[#d3d2cd]">{room.text}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div role="group" aria-label="Odalar" className="kule-oda-sira">{rooms.map((item, i) => <button key={item.id} type="button" aria-label={`${pinNumber(i)} · ${item.title}`} aria-pressed={i === index} onClick={() => onRoom(i)}>{pinNumber(i)}</button>)}</div>
            <button type="button" onClick={onBooks} className="kule-oda-ikincil"><LibraryBig aria-hidden className="size-4.5" />Kategori Kitapları</button>
            <button type="button" onClick={onWalk} className="kule-eylem min-h-11! px-5! text-[0.95rem]"><Footprints aria-hidden className="size-4.5" />Bu Bölümde Gez</button>
          </div>
        </div>
      </div>
    </>
  );
}
