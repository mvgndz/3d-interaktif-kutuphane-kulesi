"use client";

import { ShoppingBag } from "lucide-react";
import { useActionState, useEffect } from "react";
import { type ButtonStyle } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { useToast } from "@/components/ui/toast";
import { IDLE } from "@/lib/action-state";
import { addToCartAction } from "@/modules/cart/actions";

type Props = ButtonStyle & { bookId: string; title: string; maxQuantity?: number; className?: string };

/** Eylem doğrudan forma bağlıdır: sayfanın betikleri yüklenmeden basılsa da kitap sepete girer. */
export function AddToCart({ bookId, title, maxQuantity, className, ...style }: Props) {
  const toast = useToast();
  const [result, action] = useActionState(addToCartAction, IDLE);

  useEffect(() => {
    if (result.ok) toast({ message: `“${title}” sepete eklendi.`, tone: "success", link: { href: "/sepet", label: "Sepete git" } });
    else if (result.message) toast({ message: result.message, tone: "danger" });
  }, [result, title, toast]);

  return (
    <form action={action} className={className}>
      <input type="hidden" name="bookId" value={bookId} />
      {maxQuantity !== undefined && (
        <label className="flex items-center gap-2 text-sm font-semibold">
          Adet
          <select name="quantity" defaultValue="1" className="h-13 rounded-md border border-line-strong/70 bg-surface px-3 text-base font-normal">
            {Array.from({ length: Math.min(maxQuantity, 10) }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
          </select>
        </label>
      )}
      <SubmitButton {...style} aria-label={maxQuantity === undefined ? `${title} kitabını sepete ekle` : undefined}>
        <ShoppingBag aria-hidden className="size-[1.1em]" />
        Sepete ekle
      </SubmitButton>
    </form>
  );
}
