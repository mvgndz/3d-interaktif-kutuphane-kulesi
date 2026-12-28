import { Star } from "lucide-react";
import { cn } from "@/lib/cn";

export function Stars({ value, count, className }: { value: number; count?: number; className?: string }) {
  const label = `5 üzerinden ${value.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}${count === undefined ? "" : `, ${count} yorum`}`;
  return (
    <span role="img" aria-label={label} className={cn("inline-flex items-center gap-1.5 text-sm text-muted", className)}>
      <span aria-hidden className="inline-flex gap-px">
        {[1, 2, 3, 4, 5].map((star) => <Star key={star} className={cn("size-4", star <= Math.round(value) ? "fill-gold text-gold" : "text-line-strong/50")} />)}
      </span>
      {count !== undefined && <span aria-hidden>({count})</span>}
    </span>
  );
}
