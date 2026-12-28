import Link from "next/link";
import type { CSSProperties } from "react";
import { BookCover } from "@/components/book/cover";
import { readableOn } from "@/lib/color";
import { authorNames, type BookCard } from "@/modules/catalog/dto";

/** Sayfa sayısına göre sırt kalınlığı (px). */
const spineWidth = (pages: number | null) => Math.round(Math.min(64, Math.max(34, 22 + (pages ?? 240) / 14)));

/** Aynı kitap her çizimde aynı boyda durur. */
const heightRatio = (id: string) => 0.8 + ([...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 5) * 0.045;

function Spine({ book }: { book: BookCard }) {
  const style: CSSProperties = {
    width: spineWidth(book.pageCount),
    height: `calc(var(--shelf-height) * ${heightRatio(book.id)})`,
    backgroundColor: book.coverColor,
    color: readableOn(book.coverColor),
    backgroundImage: "linear-gradient(90deg, rgb(0 0 0 / .28), rgb(255 255 255 / .14) 18%, transparent 45%, rgb(0 0 0 / .22))",
  };
  return (
    <span style={style} className="flex flex-col items-center justify-between overflow-hidden rounded-[3px_3px_1px_1px] py-4">
      <span aria-hidden className="h-1.5 w-full border-y border-current opacity-50" />
      <span className="min-h-0 grow rotate-180 truncate py-3 text-center font-serif text-[1.02rem] font-semibold [writing-mode:vertical-rl]">{book.title}</span>
      <span aria-hidden className="h-1.5 w-full border-y border-current opacity-50" />
    </span>
  );
}

/** Her kitap katalogdan gelir: bir kısmı kapağıyla, kalanı sırtıyla durur. */
export function BookShelf({ books }: { books: BookCard[] }) {
  return (
    <div className="relative [--shelf-height:15rem] sm:[--shelf-height:19rem]">
      <ul aria-label="Raftaki kitaplar" className="flex items-end gap-1 overflow-x-auto px-5 pt-8 [justify-content:safe_center] [scrollbar-width:none] sm:px-8">
        {books.map((book, index) => {
          const isFaceOut = index % 4 === 0;
          return (
            <li key={book.id} className={isFaceOut ? "mx-2.5 shrink-0" : "shrink-0"}>
              <Link href={`/kitap/${book.slug}`} aria-label={`${book.title}, ${authorNames(book)}`} title={`${book.title}, ${authorNames(book)}`} className="block transition-transform duration-300 ease-out hover:-translate-y-4 focus-visible:-translate-y-4">
                {isFaceOut ? (
                  <span style={{ height: "calc(var(--shelf-height) * .96)" }} className="block aspect-2/3"><BookCover book={book} decorative priority={index < 9} sizes="(min-width: 640px) 200px, 160px" className="h-full" /></span>
                ) : (
                  <Spine book={book} />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <div aria-hidden className="shelf-board" />
    </div>
  );
}
