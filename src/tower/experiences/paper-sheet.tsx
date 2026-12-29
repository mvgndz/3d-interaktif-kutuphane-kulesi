"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { BookCover } from "@/components/book/cover";
import { Price } from "@/components/book/price";
import { authorNames } from "@/modules/catalog/dto";
import type { TowerBook } from "../adapters/picks-logic";
import { useTowerQuery } from "./use-books";

type SheetProps = { id: string; kicker: string; title: string; closeLabel: string; onClose: () => void; children: ReactNode; footer?: ReactNode; className?: string };

/** Sıcak kâğıt yüzeyli yan panel; bütün deneyimler ve okuma masası bunu kullanır. */
export function PaperSheet({ id, kicker, title, closeLabel, onClose, children, footer, className = "" }: SheetProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    heading.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <section aria-labelledby={id} className={`kule-kagit kule-panel kule-yan flex flex-col overflow-hidden max-md:h-[68dvh] ${className}`}>
      <header className="flex items-start gap-3 px-6 pt-5 pb-3">
        <div className="min-w-0 grow">
          <p className="text-sm font-medium text-brand">{kicker}</p>
          <h2 ref={heading} id={id} tabIndex={-1} className="mt-0.5 text-[1.85rem] leading-[1.05] outline-none">{title}</h2>
        </div>
        <button type="button" aria-label={closeLabel} onClick={onClose} className="-mt-1 -mr-3 grid size-11 shrink-0 place-items-center rounded-full hover:bg-black/6"><X aria-hidden className="size-5" /></button>
      </header>
      {/* Düğmesi olmayan uzun içerik de klavyeyle kaydırılabilsin. */}
      <div tabIndex={0} className="kule-kaydir grow overflow-y-auto px-6 pb-6">{children}</div>
      {footer && <footer className="border-t border-line px-6 py-4">{footer}</footer>}
    </section>
  );
}

/** Seçim düğmesi: ikilem yanıtı, ruh hâli, dönem. */
export function Choice({ label, hint, isActive, onClick }: { label: string; hint?: string; isActive?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={isActive} onClick={onClick} className="block w-full rounded-xl border border-line-strong/45 bg-white/45 px-4 py-3 text-left leading-snug transition-colors hover:border-brand hover:bg-white/80 aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-white">
      <span className="font-semibold">{label}</span>
      {hint && <span className="mt-0.5 block text-sm opacity-85">{hint}</span>}
    </button>
  );
}

type PicksProps = { title: string; note?: string; /** Aranan izler; ör. "stoaci". */ trail: string; /** Açıklamadan kısa bir tadımlık da gösterir. */ hasTaste?: boolean; onOpen: (book: TowerBook) => void };

/** Veritabanından gelen üç kitap. Tıklanan kitap okuma masasında açılır. */
export function Picks({ title, note, trail, hasTaste, onOpen }: PicksProps) {
  const { data, isLoading, hasFailed, retry } = useTowerQuery<{ books: TowerBook[] }>(`tur=oneri&iz=${encodeURIComponent(trail)}`);
  return (
    <section aria-label={title} aria-busy={isLoading} className="mt-6">
      <h3 className="text-[1.45rem] leading-tight">{title}</h3>
      {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      {hasFailed && <p role="alert" className="mt-3">Kitaplar yüklenemedi. <button type="button" onClick={retry} className="font-semibold text-brand underline underline-offset-4">Yeniden dene</button></p>}
      {isLoading && <div className="mt-3 h-64 animate-pulse rounded-xl bg-black/5" />}
      {data?.books.length === 0 && <p className="mt-3 text-muted">Şu anda bu rafta kitap yok.</p>}
      <ul className="mt-2">
        {data?.books.map((book) => (
          <li key={book.id} className="border-t border-line first:border-0">
            <button type="button" onClick={() => onOpen(book)} className="group flex w-full items-start gap-4 py-3.5 text-left">
              <BookCover book={book} decorative sizes="64px" className="w-14 shrink-0" />
              <span className="min-w-0 grow">
                <span className="block font-serif text-[1.3rem] leading-tight font-semibold group-hover:text-brand">{book.title}</span>
                <span className="mt-0.5 block text-sm text-muted">{authorNames(book)}{book.pageCount ? `, ${book.pageCount} sayfa` : ""}</span>
                {hasTaste && <span className="mt-1.5 line-clamp-3 block text-[0.95rem] leading-snug">{book.description}</span>}
                <Price price={book.price} listPrice={book.listPrice} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
