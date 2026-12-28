"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { BookCover } from "@/components/book/cover";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/money";
import { MAX_ITEM_QUANTITY } from "@/lib/site";
import { removeItemAction, setQuantityAction } from "@/modules/cart/actions";
import type { CartLine as Line } from "@/modules/cart/service";

export function CartLine({ line }: { line: Line }) {
  const toast = useToast();
  const [isPending, startTransition] = useTransition();
  const run = (action: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) toast({ tone: "danger", message: result.message ?? "Sepet güncellenemedi." });
    });
  const setQuantity = (quantity: number) => run(() => setQuantityAction(line.id, quantity));
  const step = "grid size-11 place-items-center rounded-md hover:bg-sand disabled:opacity-35";
  // Stok azaldıysa "azalt" düğmesi doğrudan mevcut stoğa iner.
  const lower = Math.max(1, Math.min(line.quantity - 1, line.stock));

  return (
    <li className={cn("grid grid-cols-[5rem_1fr] gap-x-5 border-b border-line py-6 transition-opacity sm:grid-cols-[6rem_1fr_auto]", isPending && "opacity-55")} aria-busy={isPending}>
      <Link href={`/kitap/${line.slug}`} tabIndex={-1} aria-hidden><BookCover book={line} decorative sizes="96px" /></Link>
      <div className="min-w-0">
        <h2 className="text-lg leading-snug"><Link href={`/kitap/${line.slug}`} className="hover:text-brand">{line.title}</Link></h2>
        <p className="mt-0.5 text-sm text-muted">{line.author}</p>
        <p className="mt-1.5 text-sm tabular-nums">{formatPrice(line.unitPrice)}</p>
        {line.issue && <p role="alert" className="mt-1.5 text-sm font-semibold text-wine">{line.issue}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div role="group" aria-label={`${line.title} adedi`} className="flex items-center rounded-md border border-line-strong/60 bg-surface">
            <button type="button" aria-label="Adedi azalt" disabled={isPending || line.quantity <= 1 || line.stock === 0} onClick={() => setQuantity(lower)} className={step}><Minus aria-hidden className="size-4" /></button>
            <span aria-live="polite" className="min-w-8 text-center font-semibold tabular-nums">{line.quantity}</span>
            <button type="button" aria-label="Adedi artır" disabled={isPending || line.quantity >= Math.min(line.stock, MAX_ITEM_QUANTITY)} onClick={() => setQuantity(line.quantity + 1)} className={step}><Plus aria-hidden className="size-4" /></button>
          </div>
          <button type="button" disabled={isPending} onClick={() => run(() => removeItemAction(line.id))} aria-label={`${line.title} kitabını sepetten çıkar`} className="flex h-11 items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-muted hover:bg-sand hover:text-wine"><Trash2 aria-hidden className="size-4" />Çıkar</button>
        </div>
      </div>
      <p className="col-start-2 mt-3 text-lg font-semibold tabular-nums sm:col-start-3 sm:mt-0 sm:text-right">{formatPrice(line.lineTotal)}</p>
    </li>
  );
}
