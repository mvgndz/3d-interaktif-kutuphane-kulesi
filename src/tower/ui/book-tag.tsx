import type { RefObject } from "react";
import { formatPrice } from "@/lib/money";
import { authorNames } from "@/modules/catalog/dto";
import type { ShelfBook } from "../adapters/shelf-logic";

/** Öne çekilen kitabın etiketi: ad, yazar, güncel fiyat ve tükendiyse uyarı. Konumunu sahne her karede yazar. */
export function BookTag({ ref, book }: { ref: RefObject<HTMLDivElement | null>; book: ShelfBook | null }) {
  return (
    <div ref={ref} aria-hidden data-acik={book !== null} className="kule-kitap-etiketi">
      {book && (
        <span>
          <b>{book.title}</b>
          <em>{authorNames(book)}</em>
          <i>
            {formatPrice(book.price)}
            {book.listPrice !== null && book.listPrice > book.price && <s>{formatPrice(book.listPrice)}</s>}
            {book.stock <= 0 && <strong>Tükendi</strong>}
          </i>
        </span>
      )}
    </div>
  );
}
