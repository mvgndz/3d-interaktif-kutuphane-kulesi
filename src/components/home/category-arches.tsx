import Link from "next/link";
import { BookCover } from "@/components/book/cover";
import type { BookCard } from "@/modules/catalog/dto";
import type { CategoryNode } from "@/modules/catalog/queries";

const NICHES = ["#e7d3b1", "#d5cfb8", "#e6c9b4", "#cfd5c6"];
const POSES = ["z-2 w-[42%]", "absolute bottom-0 left-[9%] w-[33%] origin-bottom -rotate-5", "absolute right-[9%] bottom-0 w-[33%] origin-bottom rotate-5"];

/** Kemerli nişler: her üst kategori kendi kitaplarıyla. */
export function CategoryArches({ categories }: { categories: (CategoryNode & { books: BookCard[] })[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-5 gap-y-9 lg:grid-cols-4 lg:gap-x-8">
      {categories.map((category, index) => (
        <li key={category.id}>
          <Link href={`/kategori/${category.slug}`} className="group block">
            <div style={{ backgroundColor: NICHES[index % NICHES.length] }} className="relative flex aspect-4/5 items-end justify-center overflow-hidden rounded-t-full shadow-[inset_0_14px_26px_-10px_rgb(43_29_20/0.38)]">
              {category.books.map((book, position) => (
                <div key={book.id} className={`${POSES[position]} transition-transform duration-300 group-hover:-translate-y-1.5`}>
                  <BookCover book={book} decorative sizes="(min-width: 1024px) 130px, 22vw" />
                </div>
              ))}
            </div>
            <div aria-hidden className="h-2.5 bg-linear-to-b from-[#cfae82] to-[#ad8353]" />
            <h3 className="mt-4 text-xl leading-snug group-hover:text-brand">{category.name}</h3>
            <p className="mt-1 text-[0.95rem] text-muted">{category.children.map((child) => child.name).join(", ")}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
