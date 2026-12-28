"use client";

import { SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { SORT_OPTIONS, type SortKey } from "@/modules/catalog/filters";

const FORM_ID = "filtreler";

/** Seçim yapılınca kendiliğinden uygulanır; JavaScript yoksa sıradan bir GET formudur. */
export function FilterForm({ basePath, activeCount, children }: { basePath: string; activeCount: number; children: ReactNode }) {
  const router = useRouter();
  const [isOpen, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) if (typeof value === "string" && value.trim()) params.set(key, value.trim());
    if (params.get("sirala") === "onerilen") params.delete("sirala");
    const query = params.toString();
    startTransition(() => router.push(query ? `${basePath}?${query}` : basePath));
  };

  /** Seçim kutuları hemen, yazı alanları "Uygula" ile gönderilir. */
  const applyChoice = (event: FormEvent<HTMLFormElement>) => {
    const field: EventTarget = event.target;
    if (field instanceof HTMLInputElement && field.type === "text") return;
    event.currentTarget.requestSubmit();
  };

  return (
    <form
      id={FORM_ID}
      action={basePath}
      onSubmit={apply}
      onChange={applyChoice}
      aria-busy={isPending}
      className={cn("transition-opacity", isPending && "opacity-60")}
    >
      <button type="button" aria-expanded={isOpen} aria-controls="filtre-alanlari" onClick={() => setOpen(!isOpen)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-line-strong/60 bg-surface font-semibold lg:hidden">
        <SlidersHorizontal aria-hidden className="size-5" />
        {isOpen ? "Filtreleri gizle" : "Filtrele"}{activeCount > 0 && ` (${activeCount})`}
      </button>
      <div id="filtre-alanlari" className={cn("space-y-6 max-lg:pt-5", !isOpen && "max-lg:hidden")}>{children}</div>
    </form>
  );
}

export function SortSelect({ value }: { value: SortKey }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">Sırala</span>
      <select key={value} name="sirala" form={FORM_ID} defaultValue={value} onChange={(event) => event.currentTarget.form?.requestSubmit()} className="h-11 rounded-md border border-line-strong/70 bg-surface px-3 text-base font-semibold">
        {Object.entries(SORT_OPTIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
  );
}
