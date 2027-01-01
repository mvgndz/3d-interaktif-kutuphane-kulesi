"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { TowerFloor } from "../adapters/floors";

type Props = {
  floors: readonly TowerFloor[];
  /** Bulunulan kat; meydanda "giris". */
  current: number | "giris" | null;
  disabled?: boolean;
  /** Üzerine gelinen kat tıklanmadan hazırlanır. */
  onHover: (level: number | null) => void;
  onSelect: (target: number | "giris") => void;
};

/** Kulenin düşey kesiti gibi: en üstte çatı katı, en altta giriş. */
export function FloorDropdown({ floors, current, disabled, onHover, onSelect }: Props) {
  const [isOpen, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const close = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false); };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [isOpen]);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !isOpen) return;
    event.stopPropagation();
    setOpen(false);
    button.current?.focus();
  };
  const choose = (target: number | "giris") => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
    onSelect(target);
  };
  const row = "flex min-h-11 w-full items-center gap-3.5 rounded-xl px-3.5 text-left transition-colors not-disabled:hover:bg-white/9 aria-[current]:bg-(--kule-altin)/16";
  return (
    <div ref={root} onKeyDown={onKeyDown} className="relative">
      <button ref={button} type="button" aria-expanded={isOpen} disabled={disabled} onClick={() => setOpen(!isOpen)} className="kule-cam flex min-h-11 items-center gap-2 rounded-full px-5 text-[0.95rem] font-medium hover:border-(--kule-altin)/60 disabled:opacity-60 max-md:px-4">
        Kat seç<ChevronDown aria-hidden className={`size-4 text-(--kule-altin) transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>
      {isOpen && (
        <ul aria-label="Katlar" className="kule-menu kule-belir">
          {floors.toReversed().map(({ level, name, bookCount, isRoof }) => (
            <li key={level}>
              <button type="button" aria-current={current === level ? "true" : undefined} onMouseEnter={() => onHover(level)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(level)} onBlur={() => onHover(null)} onClick={() => choose(level)} className={row}>
                <span aria-hidden className="w-5 text-center font-semibold text-(--kule-altin) tabular-nums">{isRoof ? "Ç" : level}</span>
                <span className="grow leading-snug">{!isRoof && <span className="sr-only">Kat {level}: </span>}{name}</span>
                <span className="text-sm text-muted tabular-nums">{bookCount}<span className="sr-only"> kitap</span></span>
              </button>
            </li>
          ))}
          <li className="mt-1 border-t border-white/12 pt-1">
            <button type="button" aria-current={current === "giris" ? "true" : undefined} onClick={() => choose("giris")} className={row}><span aria-hidden className="w-5 text-center font-semibold text-(--kule-altin)">G</span><span className="grow">Giriş</span></button>
          </li>
        </ul>
      )}
    </div>
  );
}
