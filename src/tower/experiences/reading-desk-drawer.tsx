"use client";

import { ArrowRight, Heart, LibraryBig, Library } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AddToCart } from "@/components/book/add-to-cart";
import { Price } from "@/components/book/price";
import { authorNames } from "@/modules/catalog/dto";
import { formatHours, readingHours } from "../adapters/picks-logic";
import { SafeCover } from "../books/safe-cover";
import type { DeskBook, FoundBook } from "../adapters/shelf-logic";
import { favoritesAdapter, useFavorites } from "../books/favorites";
import { PaperSheet } from "./paper-sheet";
import { useTowerQuery } from "./use-books";

type Props = {
  /** Adresteki kitap. */
  slug: string;
  /** Eldeki bilgi; eksiği (açıklama, yayınevi) veritabanından tamamlanır. */
  seed: DeskBook | null;
  onBook: (book: FoundBook) => void;
  onShow: (book: DeskBook & { level: number }) => void;
  onFavorite: (isFavorite: boolean, title: string) => void;
  onClose: () => void;
};

/** Aynı bölümden gerçek kitaplar, yatay şeritte. */
function ShelfMates({ id, onBook }: { id: string; onBook: (book: FoundBook) => void }) {
  const { data, isLoading, hasFailed, retry } = useTowerQuery<{ books: FoundBook[] }>(`tur=benzer&kitap=${id}`);
  const strip = useRef<HTMLElement>(null);
  // Şerit açılınca, kısa ekranda da görünür yere gelir.
  useEffect(() => { void strip.current?.scrollIntoView({ block: "center" }); }, [data]);
  return (
    <section ref={strip} aria-label="Aynı raftaki benzerleri" aria-busy={isLoading} className="mt-3">
      {hasFailed && <p role="alert">Kitaplar yüklenemedi. <button type="button" onClick={retry} className="font-semibold text-brand underline underline-offset-4">Yeniden dene</button></p>}
      {isLoading && <div className="h-44 animate-pulse rounded-xl bg-black/5" />}
      {data?.books.length === 0 && <p className="text-muted">Bu rafta başka kitap yok.</p>}
      <ul className="kule-kaydir -mx-6 flex gap-4 overflow-x-auto px-6 pb-3">
        {data?.books.map((book) => (
          <li key={book.id} className="w-24 shrink-0">
            <button type="button" onClick={() => onBook(book)} className="group block w-full text-left">
              <SafeCover book={book} decorative sizes="96px" className="w-24" />
              <span className="mt-2 line-clamp-2 block text-[0.92rem] leading-tight font-semibold group-hover:text-brand">{book.title}</span>
              <span className="block text-sm text-muted"><Price price={book.price} listPrice={null} /></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Okuma masasına konan kitap: gerçek ürün bilgisi, sepet, favori ve raf komşuları. */
export function ReadingDeskDrawer({ slug, seed, onBook, onShow, onFavorite, onClose }: Props) {
  const isWhole = seed?.description !== undefined && seed.publisher !== undefined;
  const { data, isLoading, hasFailed, retry } = useTowerQuery<{ book: DeskBook }>(isWhole ? null : `tur=kitap&ad=${slug}`);
  const book = data?.book ?? seed;
  const isFavorite = useFavorites().includes(book?.id ?? "");
  const [hasMates, setMates] = useState(false);
  if (!book) {
    return (
      <PaperSheet id="masa-baslik" kicker="Okuma masası" title={hasFailed ? "Kitap bulunamadı" : "Kitap getiriliyor"} closeLabel="Okuma masasını kapat" onClose={onClose} className="kule-masa">
        {hasFailed ? <p role="alert">Bu kitap artık rafta değil ya da bağlantı koptu. <button type="button" onClick={retry} className="font-semibold text-brand underline underline-offset-4">Yeniden dene</button></p> : <div className="h-64 animate-pulse rounded-xl bg-black/5" />}
      </PaperSheet>
    );
  }
  const hours = readingHours(book.pageCount);
  const facts = [["Yayınevi", book.publisher], ["Tür", book.categories?.join(", ")], ["Sayfa", book.pageCount], ["Okuma süresi", hours && formatHours(hours)]] as const;
  const { level } = book;
  return (
    <PaperSheet
      id="masa-baslik" kicker="Okuma masası" title={book.title} closeLabel="Okuma masasını kapat" onClose={onClose} className="kule-masa"
      footer={(
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {book.stock > 0
            ? <AddToCart bookId={book.id} title={book.title} className="grow [&_button]:w-full" />
            : <button type="button" disabled className="min-h-11 grow rounded-md bg-black/8 px-5 font-semibold text-muted">Tükendi</button>}
          <Link href={`/kitap/${book.slug}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand underline decoration-brand/40 underline-offset-4 hover:decoration-brand">Tam ürün sayfasına git<ArrowRight aria-hidden className="size-4" /></Link>
        </div>
      )}
    >
      <div className="flex items-start gap-5">
        <SafeCover book={book} sizes="128px" className="w-32 shrink-0" />
        <div className="min-w-0 pt-1">
          <p className="font-medium">{authorNames(book)}</p>
          <div className="mt-2"><Price price={book.price} listPrice={book.listPrice} size="lg" /></div>
          <p className={`mt-2 text-sm font-semibold ${book.stock > 0 ? "text-sage" : "text-wine"}`}>{book.stock > 0 ? `Stokta ${book.stock} adet` : "Tükendi"}</p>
          <button type="button" aria-pressed={isFavorite} onClick={() => onFavorite(favoritesAdapter.toggle(book.id), book.title)} className="kule-kagit-dugme mt-3"><Heart aria-hidden className="size-4" />{isFavorite ? "Favorilerden Çıkar" : "Favorilere Ekle"}</button>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" aria-expanded={hasMates} onClick={() => setMates(!hasMates)} className="kule-kagit-dugme"><Library aria-hidden className="size-4" />Aynı Raftaki Benzerleri Gör</button>
        {level != null && <button type="button" onClick={() => onShow({ ...book, level })} className="kule-kagit-dugme"><LibraryBig aria-hidden className="size-4" />Rafta Göster</button>}
      </div>
      {hasMates && <ShelfMates id={book.id} onBook={onBook} />}
      {book.description !== undefined ? <p className="mt-5 leading-relaxed">{book.description}</p> : isLoading && <div className="mt-5 h-24 animate-pulse rounded-xl bg-black/5" />}
      <dl className="mt-5 text-[0.95rem]">
        {facts.map(([label, value]) => value && (
          <div key={label} className="flex justify-between gap-4 border-t border-line py-2"><dt className="text-muted">{label}</dt><dd className="text-right font-medium">{value}</dd></div>
        ))}
      </dl>
      {hours && <p className="text-sm text-muted">Süre, saatte 25–30 sayfa okunduğu varsayılarak hesaplanır.</p>}
    </PaperSheet>
  );
}
