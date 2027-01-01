"use client";

import { BookOpen, LibraryBig, Search, X } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Price } from "@/components/book/price";
import { authorNames } from "@/modules/catalog/dto";
import { SafeCover } from "../books/safe-cover";
import type { FoundBook } from "../adapters/shelf-logic";
import { useTowerQuery } from "../experiences/use-books";

type Props = { onShow: (book: FoundBook) => void; onInspect: (book: FoundBook) => void; onClose: () => void };
const WAIT = 220;

/**
 * Hızlı arama. Sonuçlar mağazanın kendi aramasından gelir. Kitaba tıklamak onu kulede rafında gösterir;
 * Enter, seçili sonuç yokken bütün sonuçların sayfasına gider.
 */
export function QuickSearch({ onShow, onInspect, onClose }: Props) {
  const dialog = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const wanted = query.length >= 2 ? `tur=ara&q=${encodeURIComponent(query)}` : null;
  const { data, isLoading, hasFailed, retry } = useTowerQuery<{ books: FoundBook[]; total: number }>(wanted);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), WAIT);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => {
    const opener = document.activeElement;
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    const root = dialog.current!;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      // Oklar arama kutusu ile sonuçlar arasında dolaşır.
      const stops = [root.querySelector<HTMLElement>("input")!, ...root.querySelectorAll<HTMLElement>("[data-sonuc]")];
      const at = Math.max(0, stops.findIndex((stop) => stop === document.activeElement || stop.closest("li")?.contains(document.activeElement)));
      event.preventDefault();
      stops[Math.min(stops.length - 1, Math.max(0, at + (event.key === "ArrowDown" ? 1 : -1)))]!.focus();
      return;
    }
    if (event.key !== "Tab") return;
    const items = [...root.querySelectorAll<HTMLElement>("input, button, a[href]")];
    const [first, last] = [items[0], items.at(-1)];
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  };
  const books = data?.books ?? [];
  return (
    <div className="kule-arama" onKeyDown={onKeyDown}>
      <div aria-hidden onClick={onClose} className="absolute inset-0" />
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Kitap ara" className="kule-arama-kutu kule-belir">
        <Form action="/kitaplar" role="search" className="flex items-center gap-3 border-b border-white/12 py-2 pr-2 pl-5">
          <Search aria-hidden className="size-5 shrink-0 text-(--kule-altin)" />
          <label htmlFor="kule-arama-q" className="sr-only">Kitap, yazar veya ISBN ara</label>
          <input id="kule-arama-q" name="q" type="search" required maxLength={100} autoFocus autoComplete="off" value={text} onChange={(event) => setText(event.target.value)} placeholder="Kitap, yazar veya ISBN" className="h-12 min-w-0 grow bg-transparent text-[1.1rem] placeholder:text-muted focus:outline-none [&::-webkit-search-cancel-button]:hidden" />
          <kbd aria-hidden className="kule-tus max-md:hidden">Esc</kbd>
          <button type="button" aria-label="Aramayı kapat" onClick={onClose} className="kule-simge shrink-0"><X aria-hidden className="size-5" /></button>
        </Form>
        <div className="kule-kaydir min-h-0 overflow-y-auto" aria-busy={isLoading}>
          <p role="status" className={books.length > 0 ? "sr-only" : "px-6 py-7 text-muted"}>
            {!wanted ? "En az iki harf yazın. Kitabı seçince kule sizi rafına götürür."
              : hasFailed ? "Arama yapılamadı." : isLoading ? "Aranıyor…" : books.length === 0 ? `“${query}” için kitap bulunamadı.` : `${data!.total} kitap bulundu.`}
          </p>
          {hasFailed && <button type="button" onClick={retry} className="mx-6 mb-6 font-semibold text-(--kule-altin) underline underline-offset-4">Yeniden dene</button>}
          <ul aria-label="Arama sonuçları">
            {books.map((book) => (
              <li key={book.id} className="kule-sonuc">
                <button type="button" data-sonuc onClick={() => (book.level === null ? onInspect(book) : onShow(book))} className="group flex min-w-0 grow items-center gap-4 text-left">
                  <SafeCover book={book} decorative sizes="64px" className="w-12 shrink-0" />
                  <span className="min-w-0 grow">
                    <span className="block font-serif text-[1.25rem] leading-tight font-semibold group-hover:text-(--kule-altin)">{book.title}</span>
                    <span className="mt-0.5 block text-sm text-muted">{authorNames(book)}</span>
                    <span className="flex flex-wrap items-baseline gap-x-3">
                      <Price price={book.price} listPrice={book.listPrice} />
                      <span className={`text-sm font-medium ${book.stock > 0 ? "text-[#a9c9a0]" : "text-wine"}`}>{book.stock > 0 ? "Stokta" : "Tükendi"}</span>
                    </span>
                  </span>
                  {book.level !== null && <span className="kule-kat-rozeti max-sm:hidden">Kat {book.level} · {book.categories[0] ?? book.floor}</span>}
                </button>
                <span className="flex shrink-0 gap-1.5 max-sm:flex-col">
                  {book.level !== null && <button type="button" onClick={() => onShow(book)} className="kule-dugme kule-dugme-dolu"><LibraryBig aria-hidden className="size-4" />Rafta Göster<span className="sr-only">{book.title}</span></button>}
                  <button type="button" onClick={() => onInspect(book)} className="kule-dugme"><BookOpen aria-hidden className="size-4" />Hızlı İncele<span className="sr-only">{book.title}</span></button>
                </span>
              </li>
            ))}
          </ul>
        </div>
        {data && data.total > books.length && <Link href={`/kitaplar?q=${encodeURIComponent(query)}`} className="border-t border-white/12 px-6 py-3.5 font-semibold text-(--kule-altin) hover:bg-white/5">Bütün sonuçlar ({data.total})</Link>}
      </div>
    </div>
  );
}
