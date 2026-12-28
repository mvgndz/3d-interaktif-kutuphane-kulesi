"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useRef, type MouseEvent } from "react";
import type { CategoryNode } from "@/modules/catalog/queries";
import { CATALOG_LINKS } from "./links";

export function MobileMenu({ categories }: { categories: CategoryNode[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  /** Bağlantıya veya karartılmış alana dokununca kapanır. */
  const closeOnUse = (event: MouseEvent<HTMLDialogElement>) => {
    const target = event.target as HTMLElement;
    if (target === dialog.current || target.closest("a")) dialog.current?.close();
  };
  return (
    <div className="lg:hidden">
      <button type="button" aria-label="Menüyü aç" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()} className="-ml-2 grid size-11 place-items-center rounded-md hover:bg-sand">
        <Menu aria-hidden className="size-6" />
      </button>
      <dialog ref={dialog} aria-label="Menü" onClick={closeOnUse} className="m-0 h-dvh max-h-none w-[min(22rem,88vw)] max-w-none bg-surface p-0 text-ink shadow-pop backdrop:bg-night/50">
        <div className="flex min-h-full flex-col px-5 pt-4 pb-8">
          <div className="flex items-center justify-between">
            <p className="font-serif text-xl font-semibold">Menü</p>
            <button type="button" aria-label="Menüyü kapat" onClick={() => dialog.current?.close()} className="-mr-2 grid size-11 place-items-center rounded-md hover:bg-sand"><X aria-hidden className="size-6" /></button>
          </div>
          <nav aria-label="Mobil menü" className="mt-3">
            <ul className="border-b border-line pb-3">
              {CATALOG_LINKS.map((link) => <li key={link.href}><Link href={link.href} className="flex min-h-11 items-center font-semibold">{link.label}</Link></li>)}
            </ul>
            <ul>
              {categories.map((parent) => (
                <li key={parent.id} className="border-b border-line">
                  <details>
                    <summary className="flex min-h-12 items-center justify-between font-serif text-lg font-semibold">{parent.name}<span aria-hidden className="text-xl text-muted">+</span></summary>
                    <ul className="pb-3 pl-3">
                      <li><Link href={`/kategori/${parent.slug}`} className="flex min-h-11 items-center">Tümü</Link></li>
                      {parent.children.map((child) => <li key={child.id}><Link href={`/kategori/${child.slug}`} className="flex min-h-11 items-center">{child.name}</Link></li>)}
                    </ul>
                  </details>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </dialog>
    </div>
  );
}
