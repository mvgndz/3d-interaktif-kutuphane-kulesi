"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { TowerFloor } from "../adapters/floors";

type Props = { floors: TowerFloor[]; current: number; onGo: (level: number) => void; /** Üzerine gelinen kat tıklanmadan hazırlanır. */ onHover: (level: number | null) => void; onClose: () => void };

/** Asansördeki kat rehberinin arayüzdeki karşılığı. */
export function FloorGuide({ floors, current, onGo, onHover, onClose }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <section aria-labelledby="rehber-baslik" className="kule-cam kule-panel kule-yan flex flex-col overflow-hidden max-md:max-h-[62dvh] md:top-auto! md:w-[21rem]!">
      <header className="flex items-center gap-3 px-6 pt-5 pb-2">
        <h2 ref={heading} id="rehber-baslik" tabIndex={-1} className="grow text-[1.7rem] leading-tight outline-none">Kat rehberi</h2>
        <button type="button" aria-label="Kat rehberini kapat" onClick={onClose} className="kule-simge -mr-2"><X aria-hidden className="size-5" /></button>
      </header>
      <ol reversed className="kule-kaydir flex flex-col-reverse overflow-y-auto px-3 pb-4">
        {floors.map(({ level, name, bookCount }) => (
          <li key={level}>
            <button type="button" aria-current={level === current ? "true" : undefined} disabled={level === current} onMouseEnter={() => onHover(level)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(level)} onBlur={() => onHover(null)} onClick={() => onGo(level)} className="flex min-h-12 w-full items-center gap-4 rounded-2xl px-3 text-left transition-colors not-disabled:hover:bg-white/8 aria-[current]:bg-(--kule-altin)/14">
              <span className="w-5 text-center text-lg font-semibold text-(--kule-altin) tabular-nums"><span className="sr-only">Kat </span>{level}</span>
              <span className="grow leading-snug">{name}</span>
              <span className="text-sm text-muted tabular-nums">{level === current ? "Buradasınız" : <>{bookCount}<span className="sr-only"> kitap</span></>}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
