import { cn } from "@/lib/cn";
import { discountPercent, formatPrice } from "@/lib/money";

export function Price({ price, listPrice, size = "md" }: { price: number; listPrice: number | null; size?: "md" | "lg" }) {
  const percent = discountPercent(price, listPrice);
  return (
    <p className={cn("flex flex-wrap items-baseline gap-x-2", size === "lg" ? "text-3xl" : "text-[1.05rem]")}>
      <span className="font-semibold tabular-nums">{formatPrice(price)}</span>
      {percent !== null && listPrice && (
        <>
          <s className={cn("text-muted tabular-nums", size === "lg" ? "text-lg" : "text-sm")}><span className="sr-only">Eski fiyat: </span>{formatPrice(listPrice)}</s>
          <span className={cn("font-semibold text-wine", size === "lg" ? "text-lg" : "text-sm")}>%{percent} indirim</span>
        </>
      )}
    </p>
  );
}
