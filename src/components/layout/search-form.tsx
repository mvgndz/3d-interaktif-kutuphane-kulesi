import { Search } from "lucide-react";
import Form from "next/form";
import { cn } from "@/lib/cn";

export function SearchForm({ id, className }: { id: string; className?: string }) {
  return (
    <Form action="/kitaplar" role="search" className={cn("relative", className)}>
      <label htmlFor={id} className="sr-only">Kitap, yazar veya ISBN ara</label>
      <input
        id={id}
        name="q"
        type="search"
        required
        maxLength={100}
        placeholder="Kitap, yazar veya ISBN ara"
        className="h-11 w-full rounded-md border border-line-strong/70 bg-surface pr-12 pl-4 placeholder:text-muted hover:border-ink/60 focus:border-brand focus:outline-3 focus:outline-brand/25 [&::-webkit-search-cancel-button]:hidden"
      />
      <button type="submit" aria-label="Ara" className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded text-brand hover:bg-sand">
        <Search aria-hidden className="size-5" />
      </button>
    </Form>
  );
}
