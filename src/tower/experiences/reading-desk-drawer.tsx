"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { AddToCart } from "@/components/book/add-to-cart";
import { BookCover } from "@/components/book/cover";
import { Price } from "@/components/book/price";
import { authorNames } from "@/modules/catalog/dto";
import { formatHours, readingHours, type TowerBook } from "../adapters/picks-logic";
import { PaperSheet } from "./paper-sheet";

/** Okuma masasına konan kitap: gerçek ürün bilgisi ve sepet. */
export function ReadingDeskDrawer({ book, onClose }: { book: TowerBook; onClose: () => void }) {
  const hours = readingHours(book.pageCount);
  const facts = [["Yayınevi", book.publisher], ["Tür", book.categories.join(", ")], ["Sayfa", book.pageCount], ["Okuma süresi", hours && formatHours(hours)]] as const;
  return (
    <PaperSheet
      id="masa-baslik" kicker="Okuma masası" title={book.title} closeLabel="Okuma masasını kapat" onClose={onClose} className="kule-masa"
      footer={(
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {book.stock > 0 && <AddToCart bookId={book.id} title={book.title} className="grow [&_button]:w-full" />}
          <Link href={`/kitap/${book.slug}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand underline decoration-brand/40 underline-offset-4 hover:decoration-brand">Tam ürün sayfasına git<ArrowRight aria-hidden className="size-4" /></Link>
        </div>
      )}
    >
      <div className="flex items-start gap-5">
        <BookCover book={book} sizes="128px" className="w-32 shrink-0" />
        <div className="min-w-0 pt-1">
          <p className="font-medium">{authorNames(book)}</p>
          <div className="mt-2"><Price price={book.price} listPrice={book.listPrice} size="lg" /></div>
          <p className={`mt-2 text-sm font-semibold ${book.stock > 0 ? "text-sage" : "text-wine"}`}>{book.stock > 0 ? `Stokta ${book.stock} adet` : "Tükendi"}</p>
        </div>
      </div>
      <p className="mt-5 leading-relaxed">{book.description}</p>
      <dl className="mt-5 text-[0.95rem]">
        {facts.map(([label, value]) => value && (
          <div key={label} className="flex justify-between gap-4 border-t border-line py-2"><dt className="text-muted">{label}</dt><dd className="text-right font-medium">{value}</dd></div>
        ))}
      </dl>
      {hours && <p className="text-sm text-muted">Süre, saatte 25–30 sayfa okunduğu varsayılarak hesaplanır.</p>}
    </PaperSheet>
  );
}
