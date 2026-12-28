import type { RefObject } from "react";
import type { TowerFloor } from "../adapters/floors";

/** Konumunu sahne her karede yazar; React yalnızca metni ve görünürlüğü değiştirir. */
export function FloorTag({ ref, floor }: { ref: RefObject<HTMLDivElement | null>; floor: TowerFloor | null }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-2 overflow-hidden">
      <div ref={ref} data-acik={floor !== null} className="kule-etiket">
        <i />
        <span className="kule-cam">{floor && <><b className="font-semibold text-(--kule-altin)">Kat {floor.level}</b> · {floor.name} · {floor.bookCount} Kitap</>}</span>
      </div>
    </div>
  );
}
