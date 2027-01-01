"use client";

import { LibraryBig } from "lucide-react";
import { AddToCart } from "@/components/book/add-to-cart";
import { Price } from "@/components/book/price";
import { authorNames } from "@/modules/catalog/dto";
import { SafeCover } from "../books/safe-cover";
import type { FoundBook } from "../adapters/shelf-logic";
import { favoritesAdapter, useFavorites } from "../books/favorites";
import { HeartButton } from "../books/heart-button";
import { PaperSheet } from "../experiences/paper-sheet";
import { useTowerQuery } from "../experiences/use-books";
import { LibraryTabs } from "./library-tabs";

type Props = { onPassport: () => void; onShow: (book: FoundBook) => void; onOpen: (book: FoundBook) => void; onToggle: () => void; onClose: () => void };

/** Favorilerim: kimlikler tarayıcıda, fiyat ve stok her açılışta veritabanından. */
export function FavoritesPanel({ onPassport, onShow, onOpen, onToggle, onClose }: Props) {
  const ids = useFavorites();
  // Sıra değişse de istek değişmesin: küme aynıysa yanıt da aynıdır.
  const key = ids.toSorted().join(",");
  const { data, isLoading, hasFailed, retry } = useTowerQuery<{ books: FoundBook[] }>(key ? `tur=liste&kitaplar=${key}` : null);
  const byId = new Map(data?.books.map((book) => [book.id, book]));
  const books = ids.flatMap((id) => byId.get(id) ?? []);
  const gone = data ? ids.filter((id) => !byId.has(id)) : [];
  return (
    <PaperSheet id="favori-baslik" kicker={`${ids.length} kitap`} title="Favorilerim" closeLabel="Favorileri kapat" onClose={onClose}>
      <LibraryTabs current="favoriler" onChange={(next) => next === "pasaport" && onPassport()} />
      {ids.length === 0 && <p className="leading-relaxed">Henüz favori kitabınız yok. Raftan bir kitap açıp kalbe dokunun; burada sizi bekler.</p>}
      {hasFailed && <p role="alert">Favoriler yüklenemedi. <button type="button" onClick={retry} className="font-semibold text-brand underline underline-offset-4">Yeniden dene</button></p>}
      {isLoading && <div className="h-48 animate-pulse rounded-xl bg-black/5" />}
      <ul aria-label="Favori kitaplar">
        {books.map((book) => (
          <li key={book.id} className="border-t border-line py-4 first:border-0 first:pt-0">
            <div className="flex items-start gap-4">
              <button type="button" onClick={() => onOpen(book)} className="group flex min-w-0 grow items-start gap-4 text-left">
                <SafeCover book={book} decorative sizes="64px" className="w-15 shrink-0" />
                <span className="min-w-0 grow">
                  <span className="block font-serif text-[1.3rem] leading-tight font-semibold group-hover:text-brand">{book.title}</span>
                  <span className="mt-0.5 block text-sm text-muted">{authorNames(book)}</span>
                  <Price price={book.price} listPrice={book.listPrice} />
                  {book.stock <= 0 && <span className="text-sm font-semibold text-wine">Tükendi</span>}
                </span>
              </button>
              <HeartButton id={book.id} title={book.title} onToggle={onToggle} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {book.level !== null && <button type="button" onClick={() => onShow(book)} className="kule-kagit-dugme"><LibraryBig aria-hidden className="size-4" />Rafta Göster<span className="sr-only">{book.title}</span></button>}
              {book.stock > 0 && <AddToCart bookId={book.id} title={book.title} size="sm" />}
            </div>
          </li>
        ))}
      </ul>
      {gone.length > 0 && <p className="mt-4 border-t border-line pt-4 text-sm text-muted">{gone.length} favori kitap artık satışta değil. <button type="button" onClick={() => favoritesAdapter.remove(gone)} className="min-h-9 font-semibold text-brand underline underline-offset-4">Listeden çıkar</button></p>}
      <p className="mt-5 text-sm text-muted">Favoriler yalnızca bu tarayıcıda saklanır.</p>
    </PaperSheet>
  );
}
