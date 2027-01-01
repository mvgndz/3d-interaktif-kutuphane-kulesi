"use client";

import { ArrowRight, ChevronDown, ChevronUp, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Price } from "@/components/book/price";
import { authorNames, type BookCard } from "@/modules/catalog/dto";
import { SafeCover } from "../books/safe-cover";
import type { TowerFloor } from "../adapters/floors";

type Props = {
  floor: TowerFloor;
  floorCount: number;
  /** Katın bütün kitapları; gelene dek yalnızca ilk seçki listelenir. */
  shelf: readonly BookCard[] | null;
  /** Komşu kata geçer; meydanda verilmez. */
  onSelect?: (level: number) => void;
  onClose: () => void;
};

/** Seçilen katın gerçek kitapları ve bölümleri. */
export function FloorPanel({ floor, floorCount, shelf, onSelect, onClose }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { level, name, description, bookCount, href, sections } = floor;
  /** Hangi katın tamamı açıldı; kat değişince liste yeniden kısalır. */
  const [openLevel, setOpenLevel] = useState<number | null>(null);
  const isWhole = openLevel === level && shelf !== null;
  const books = isWhole ? shelf : floor.books;

  // Kat değişince ekran okuyucu ve klavye yeni katın başlığından devam eder.
  useEffect(() => heading.current?.focus({ preventScroll: true }), [level]);

  return (
    <section
      aria-labelledby="kat-baslik"
      className="kule-cam kule-panel kule-yan flex flex-col overflow-hidden max-md:h-[56dvh]"
    >
      <header className="flex items-start gap-3 px-6 pt-5 pb-4">
        <div className="min-w-0 grow">
          <p className="text-sm text-(--kule-altin)">{floor.isRoof ? "" : `Kat ${level}, `}{bookCount} kitap</p>
          <h2 ref={heading} id="kat-baslik" tabIndex={-1} className="mt-1 text-[2rem] leading-[1.02] outline-none">{name}</h2>
        </div>
        <div className="-mr-2 flex shrink-0">
          {onSelect && <button type="button" aria-label="Üst kat" disabled={level === floorCount} onClick={() => onSelect(level + 1)} className="kule-simge disabled:opacity-30"><ChevronUp aria-hidden className="size-5" /></button>}
          {onSelect && <button type="button" aria-label="Alt kat" disabled={level === 1} onClick={() => onSelect(level - 1)} className="kule-simge disabled:opacity-30"><ChevronDown aria-hidden className="size-5" /></button>}
          <button type="button" aria-label="Kat panelini kapat" onClick={onClose} className="kule-simge"><X aria-hidden className="size-5" /></button>
        </div>
      </header>

      <div key={level} className="kule-kaydir kule-belir grow overflow-y-auto px-6 pb-5">
        {description && <p className="leading-relaxed text-[#cfd0d4]">{description}</p>}
        {sections.length > 0 && (
          <ul aria-label="Bölümler" className="mt-4 flex flex-wrap gap-2">
            {sections.map((section) => (
              <li key={section.href}><Link href={section.href} className="inline-flex min-h-9 items-center rounded-full border border-(--kule-cizgi) px-3.5 text-sm hover:border-(--kule-altin) hover:text-(--kule-altin)">{section.name}</Link></li>
            ))}
          </ul>
        )}
        <ul aria-label="Bu kattan kitaplar" className="mt-5">
          {books.map((book) => (
            <li key={book.id} className="border-t border-white/10">
              <Link href={`/kitap/${book.slug}`} className="group flex items-center gap-4 py-3.5">
                <SafeCover book={book} decorative sizes="64px" className="w-13 shrink-0" />
                <span className="min-w-0 grow">
                  <span className="block font-serif text-[1.3rem] leading-tight font-semibold group-hover:text-(--kule-altin)">{book.title}</span>
                  <span className="mt-0.5 block truncate text-sm text-muted">{authorNames(book)}</span>
                  <Price price={book.price} listPrice={book.listPrice} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {!isWhole && shelf !== null && shelf.length > floor.books.length && <button type="button" onClick={() => setOpenLevel(level)} className="mt-2 min-h-11 w-full rounded-full border border-(--kule-cizgi) font-semibold hover:border-(--kule-altin) hover:text-(--kule-altin)">Raftaki {shelf.length} kitabın tamamını listele</button>}
      </div>

      {href && (
        <footer className="border-t border-white/10 px-6 py-4">
          <Link href={href} className="kule-eylem w-full justify-center">Kattaki tüm kitaplar<ArrowRight aria-hidden className="size-4.5" /></Link>
        </footer>
      )}
    </section>
  );
}
