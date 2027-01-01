"use client";

import { useState, type ComponentProps } from "react";
import { BookCover } from "@/components/book/cover";

/** Kapak görseli açılamazsa kırık resim yerine kitabın adı, kendi kapak rengi üstünde yazar. */
export function SafeCover({ book, ...props }: ComponentProps<typeof BookCover>) {
  const [broken, setBroken] = useState<string | null>(null);
  return <BookCover {...props} book={book.coverImage === broken ? { ...book, coverImage: null } : book} onError={() => setBroken(book.coverImage)} />;
}
