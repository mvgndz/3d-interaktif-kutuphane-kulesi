"use client";

import { X } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { foldTurkish } from "@/lib/text";

type Option = { id: string; name: string };
type Props = { name: string; label: string; options: Option[]; initial: string[]; hint: string; error?: string };

/** Sıralı çoklu seçim: ilk seçilen, kitabın ilk yazarı veya ana kategorisi olur. */
export function PickList({ name, label, options, initial, hint, error }: Props) {
  const id = useId();
  const [selected, setSelected] = useState(initial);
  const [query, setQuery] = useState("");
  const names = new Map(options.map((option) => [option.id, option.name]));
  const needle = foldTurkish(query.trim());
  const matches = needle ? options.filter((option) => !selected.includes(option.id) && foldTurkish(option.name).includes(needle)).slice(0, 8) : [];
  const add = (optionId: string) => {
    setSelected([...selected, optionId]);
    setQuery("");
  };

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      {selected.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {selected.map((optionId) => (
            <li key={optionId} className="flex items-center gap-1 rounded-md bg-sand py-1 pr-1 pl-3 text-sm font-medium">
              <input type="hidden" name={name} value={optionId} />
              {names.get(optionId) ?? "Silinmiş kayıt"}
              <button type="button" aria-label={`${names.get(optionId) ?? "Kayıt"}: çıkar`} onClick={() => setSelected(selected.filter((item) => item !== optionId))} className="grid size-7 place-items-center rounded hover:bg-ink/10"><X aria-hidden className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        type="text"
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (matches[0]) add(matches[0].id);
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint`}
        placeholder="Eklemek için ad yazın"
        className={cn("h-11 w-full rounded-md border bg-surface px-3.5 placeholder:text-muted focus:border-brand focus:outline-3 focus:outline-brand/25", error ? "border-wine" : "border-line-strong/70")}
      />
      {needle && (
        <ul className="mt-1 divide-y divide-line rounded-md border border-line bg-surface">
          {matches.map((option) => <li key={option.id}><button type="button" onClick={() => add(option.id)} className="min-h-10 w-full px-3.5 text-left hover:bg-sand">{option.name}</button></li>)}
          {matches.length === 0 && <li className="px-3.5 py-2.5 text-sm text-muted">Eşleşen kayıt yok.</li>}
        </ul>
      )}
      <p id={`${id}-hint`} className={cn("mt-1.5 text-sm", error ? "font-medium text-wine" : "text-muted")}>{error ?? hint}</p>
    </div>
  );
}
