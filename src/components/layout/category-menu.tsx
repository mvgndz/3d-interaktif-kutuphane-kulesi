"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CategoryNode } from "@/modules/catalog/queries";

export function CategoryMenu({ categories }: { categories: CategoryNode[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root}>
      <button ref={button} type="button" aria-expanded={open} aria-controls="kategori-menusu" onClick={() => setOpen(!open)} className="flex min-h-11 items-center gap-1.5 font-semibold hover:text-brand">
        Kategoriler
        <ChevronDown aria-hidden className={open ? "size-4 rotate-180 transition-transform" : "size-4 transition-transform"} />
      </button>
      <div id="kategori-menusu" hidden={!open} className="absolute inset-x-0 top-full z-40 border-y border-line bg-surface shadow-pop">
        <ul className="container-page grid grid-cols-4 gap-8 py-8">
          {categories.map((parent) => (
            <li key={parent.id}>
              <Link href={`/kategori/${parent.slug}`} onClick={() => setOpen(false)} className="font-serif text-lg font-semibold hover:text-brand">{parent.name}</Link>
              <ul className="mt-2">
                {parent.children.map((child) => (
                  <li key={child.id}>
                    <Link href={`/kategori/${child.slug}`} onClick={() => setOpen(false)} className="flex min-h-9 items-center text-muted hover:text-brand">{child.name}</Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
