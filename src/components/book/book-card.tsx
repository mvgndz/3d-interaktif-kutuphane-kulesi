import Link from "next/link";
import { Stars } from "@/components/ui/stars";
import { formatPrice } from "@/lib/money";
import { authorNames, type BookCard as BookCardData } from "@/modules/catalog/dto";
import { AddToCart } from "./add-to-cart";
import { BookCover } from "./cover";
import { Price } from "./price";

export function BookCard({ book, priority, headingLevel: Heading = "h3" }: { book: BookCardData; priority?: boolean; headingLevel?: "h2" | "h3" }) {
  return (
    <article className="group flex h-full flex-col">
      <Link href={`/kitap/${book.slug}`} tabIndex={-1} aria-hidden className="relative block">
        <BookCover book={book} priority={priority} decorative sizes="(min-width: 1024px) 220px, (min-width: 640px) 30vw, 45vw" className="transition-transform duration-300 ease-out group-hover:-translate-y-1.5" />
        {book.isNew && <span className="absolute -top-2 left-3 rounded-xs bg-night px-2 py-1 text-xs font-semibold text-paper">Yeni</span>}
      </Link>
      <div className="mt-4 flex grow flex-col">
        <Heading className="text-[1.05rem] leading-snug">
          <Link href={`/kitap/${book.slug}`} className="hover:text-brand">{book.title}</Link>
        </Heading>
        <p className="mt-1 text-sm text-muted">{authorNames(book)}</p>
        {book.ratingCount > 0 && <Stars value={book.ratingAverage} count={book.ratingCount} className="mt-1.5" />}
        <div className="mt-auto pt-3">
          <Price price={book.price} listPrice={book.listPrice} />
          {book.stock > 0 ? (
            <AddToCart bookId={book.id} title={book.title} variant="outline" size="sm" className="mt-3 [&_button]:w-full" />
          ) : (
            <p className="mt-3 flex min-h-9 items-center text-sm font-semibold text-muted">Tükendi</p>
          )}
        </div>
      </div>
    </article>
  );
}

export function BookGrid({ books, priorityCount = 0, headingLevel }: { books: BookCardData[]; priorityCount?: number; headingLevel?: "h2" | "h3" }) {
  return (
    <ul className="grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 sm:gap-x-7 lg:grid-cols-4">
      {books.map((book, index) => <li key={book.id}><BookCard book={book} priority={index < priorityCount} headingLevel={headingLevel} /></li>)}
    </ul>
  );
}

/** Sık dizilmiş, düğmesiz satır: yeni gelenler ve benzer kitaplar. */
export function BookRow({ books }: { books: BookCardData[] }) {
  return (
    <ul className="grid grid-cols-3 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-6">
      {books.map((book) => (
        <li key={book.id}>
          <Link href={`/kitap/${book.slug}`} className="group block">
            <BookCover book={book} decorative sizes="(min-width: 1024px) 180px, 30vw" className="transition-transform duration-300 ease-out group-hover:-translate-y-1.5" />
            <h3 className="mt-3 text-[0.95rem] leading-snug group-hover:text-brand">{book.title}</h3>
            <p className="mt-0.5 text-sm text-muted">{authorNames(book)}</p>
            <p className="mt-1.5 text-[0.95rem] font-semibold tabular-nums">{formatPrice(book.price)}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
