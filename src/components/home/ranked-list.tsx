import Link from "next/link";
import { BookCover } from "@/components/book/cover";
import { Price } from "@/components/book/price";
import { authorNames, type BookCard } from "@/modules/catalog/dto";

/** Gerçek satış adedine göre sıralı liste; satış yokken bölüm hiç gösterilmez. */
export function RankedList({ books }: { books: BookCard[] }) {
  return (
    <ol className="grid gap-x-12 sm:grid-cols-2 lg:grid-cols-3">
      {books.map((book, index) => (
        <li key={book.id} className="flex items-center gap-4 border-t border-line py-5">
          <span aria-hidden className="w-9 shrink-0 font-serif text-4xl font-semibold text-brand tabular-nums">{index + 1}</span>
          <BookCover book={book} decorative sizes="72px" className="w-18 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-[1.05rem] leading-snug"><Link href={`/kitap/${book.slug}`} className="hover:text-brand">{book.title}</Link></h3>
            <p className="mt-0.5 mb-1.5 text-sm text-muted">{authorNames(book)}</p>
            <Price price={book.price} listPrice={book.listPrice} />
          </div>
        </li>
      ))}
    </ol>
  );
}
