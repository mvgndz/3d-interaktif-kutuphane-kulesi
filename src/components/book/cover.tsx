import Image from "next/image";
import { cn } from "@/lib/cn";

type CoverProps = {
  book: { title: string; coverImage: string | null; coverColor: string };
  sizes: string;
  className?: string;
  priority?: boolean;
  /** Başlık yanında zaten yazılıysa görsel süs sayılır. */
  decorative?: boolean;
  /** Görsel açılamayınca; yalnızca istemci bileşenlerinden verilir. */
  onError?: () => void;
};

export function BookCover({ book, sizes, className, priority, decorative, onError }: CoverProps) {
  return (
    <div className={cn("book-cover @container aspect-2/3", className)} style={{ backgroundColor: book.coverColor }}>
      {book.coverImage ? (
        <Image src={book.coverImage} alt={decorative ? "" : `${book.title} kitabının kapağı`} fill sizes={sizes} preload={priority} onError={onError} className="object-cover" />
      ) : (
        <span aria-hidden={decorative} className="hidden h-full place-items-center p-3 @min-[5rem]:grid text-center font-serif text-sm leading-snug font-semibold text-white">{book.title}</span>
      )}
    </div>
  );
}
