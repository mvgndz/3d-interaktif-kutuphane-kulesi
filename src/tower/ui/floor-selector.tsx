import type { TowerFloor } from "../adapters/floors";

type Props = { floors: TowerFloor[]; hovered: number | null; onHover: (level: number | null) => void; onSelect: (level: number) => void };

export function FloorSelector({ floors, hovered, onHover, onSelect }: Props) {
  return (
    <nav aria-label="Kat seçimi">
      <ul className="flex gap-2 max-md:-mx-(--kule-kenar) max-md:overflow-x-auto max-md:px-(--kule-kenar) max-md:[scrollbar-width:none] md:flex-col-reverse md:items-end">
        {floors.map(({ level, name, bookCount, isRoof }) => (
          <li key={level} className="shrink-0">
            <button
              type="button"
              data-etkin={hovered === level}
              onMouseEnter={() => onHover(level)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(level)}
              onBlur={() => onHover(null)}
              onClick={() => onSelect(level)}
              className="kule-cam kule-kat"
            >
              {!isRoof && <span className="sr-only">Kat </span>}
              <span aria-hidden={isRoof} className="font-semibold text-(--kule-altin) tabular-nums">{isRoof ? "Ç" : level}</span>
              {name}
              <span className="text-muted tabular-nums">{bookCount}<span className="sr-only"> kitap</span></span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
