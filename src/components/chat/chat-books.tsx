import Link from "next/link";
import { BookCover } from "@/components/book/cover";
import { formatPrice } from "@/lib/money";
import type { ChatReply } from "@/modules/chatbot/schemas";

/** Fiyat ve stok modelden değil, yanıtla birlikte veritabanından gelir. */
export function ChatBookList({ reply, onNavigate }: { reply: ChatReply; onNavigate: () => void }) {
  return (
    <>
      {reply.books.length > 0 && (
        <ul className="mt-2 space-y-2">
          {reply.books.map((book) => (
            <li key={book.slug}>
              <Link href={`/kitap/${book.slug}`} onClick={onNavigate} className="flex items-center gap-3 rounded-md border border-line bg-white p-2.5 hover:border-brand">
                <BookCover book={book} decorative sizes="48px" className="w-12 shrink-0" />
                <span className="min-w-0">
                  <span className="block font-serif leading-snug font-semibold">{book.title}</span>
                  <span className="block truncate text-sm text-muted">{book.author}</span>
                  <span className="block text-sm font-semibold tabular-nums">{formatPrice(book.price)}{!book.inStock && <span className="font-normal text-wine"> (tükendi)</span>}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {reply.links.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 px-1">
          {reply.links.map((link) => <Link key={link.href} href={link.href} onClick={onNavigate} className="link">{link.label}</Link>)}
        </p>
      )}
    </>
  );
}
