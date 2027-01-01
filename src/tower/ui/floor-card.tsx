import type { RefObject } from "react";
import { formatPrice } from "@/lib/money";
import type { TowerFloor } from "../adapters/floors";

export const priceSpan = (range: TowerFloor["priceRange"]) => (!range ? null : range.min === range.max ? formatPrice(range.min) : `${formatPrice(range.min)} – ${formatPrice(range.max)}`);
export const floorFacts = ({ sections, bookCount }: TowerFloor) => [sections.length > 1 ? `${sections.length} bölüm` : null, `${bookCount} kitap`].filter(Boolean).join(" · ");

/** Üzerine gelinen katın kartı. Konumunu sahne her karede yazar; React yalnızca metni ve görünürlüğü değiştirir. */
export function FloorCard({ ref, floor }: { ref: RefObject<HTMLDivElement | null>; floor: TowerFloor | null }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-2 overflow-hidden">
      <div ref={ref} data-acik={floor !== null} className="kule-etiket">
        <i />
        <div className="kule-kart">
          {floor && (
            <>
              <small>Kat seç</small>
              <p><b>{floor.isRoof ? "Ç" : floor.level}</b><span>{floor.name}</span></p>
              <em>{floorFacts(floor)}</em>
              {floor.priceRange && <em className="tabular-nums">{priceSpan(floor.priceRange)}</em>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
