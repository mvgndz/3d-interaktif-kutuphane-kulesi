"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import type { TowerFloor } from "../adapters/floors";
import type { Room } from "../scene/interior/plan";
import type { TowerControls } from "../scene/stage";
import type { SnapshotStudio } from "../snapshots/studio";
import { useDayPart } from "../time/clock";

export const pinNumber = (index: number) => String(index + 1).padStart(2, "0");
export const useSnapshot = (studio: SnapshotStudio, key: string | null) => useSyncExternalStore(studio.subscribe, () => (key === null ? null : studio.get(key)), () => null);

type Props = { floor: TowerFloor; rooms: readonly Room[]; isShown: boolean; studio: SnapshotStudio; controlsRef: RefObject<TowerControls | null>; onHover: () => void; onOpen: (index: number, pin: HTMLButtonElement) => void };
type Side = { x: "orta" | "sol" | "sag"; y: "ust" | "alt" };

/** Kesitteki odaların numaraları. Üzerine gelince odanın sahneden çekilmiş mini görseli açılır. */
export function RoomPins({ floor, rooms, isShown, studio, controlsRef, onHover, onOpen }: Props) {
  const pins = useRef<(HTMLDivElement | null)[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [side, setSide] = useState<Side>({ x: "orta", y: "ust" });
  const part = useDayPart();
  const shot = useSnapshot(studio, active === null ? null : `oda-${floor.level}-${active}`);

  useEffect(() => {
    const controls = controlsRef.current;
    controls?.setPins(pins.current);
    return () => controls?.setPins([]);
    // Kesit açıldığında sahne kesinlikle kuruludur; doğrudan bağlantıda ilk boyamada henüz yoktur.
  }, [controlsRef, rooms, isShown]);
  // Kart açıkken gün dilimi değişirse görsel arkada tazelenir.
  useEffect(() => {
    if (active !== null && isShown) controlsRef.current?.requestRoomShot(floor.level, active);
  }, [controlsRef, floor.level, active, part, isShown]);

  const show = (index: number) => {
    const box = pins.current[index]?.getBoundingClientRect();
    if (box) setSide({ x: box.left < 170 ? "sol" : box.left > window.innerWidth - 170 ? "sag" : "orta", y: box.top < 330 ? "alt" : "ust" });
    if (active !== index) onHover();
    setActive(index);
  };
  return (
    <div role="group" aria-label="Odalar" hidden={!isShown} className="kule-pinler">
      {rooms.map((room, index) => (
        <div key={room.id} ref={(element) => { pins.current[index] = element; }} data-secili={active === index} className="kule-pin">
          <button type="button" aria-label={`${pinNumber(index)} · ${room.title}, 360° görünüm`} onMouseEnter={() => show(index)} onMouseLeave={() => setActive(null)} onFocus={() => show(index)} onBlur={() => setActive(null)} onClick={(event) => { setActive(null); onOpen(index, event.currentTarget); }}>{pinNumber(index)}</button>
          {active === index && (
            <div aria-hidden data-x={side.x} data-y={side.y} className="kule-onizleme">
              {/* Görsel sahneden çekilir ve blob adresiyle gelir; next/image burada iş görmez. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {shot ? <img src={shot} alt="" width={320} height={180} /> : <span className="kule-onizleme-bos" />}
              <b>{pinNumber(index)} · {room.title}</b>
              <p>{room.text}</p>
              <em>{floor.name} · {floor.bookCount}{"\u00a0"}kitap<span>360° görünüm</span></em>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
