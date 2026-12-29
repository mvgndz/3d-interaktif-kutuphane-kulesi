"use client";

import { Gift } from "lucide-react";
import { useState } from "react";
import { AddToCart } from "@/components/book/add-to-cart";
import { BookCover } from "@/components/book/cover";
import { Price } from "@/components/book/price";
import { authorNames } from "@/modules/catalog/dto";
import { formatHours, type Parcel, type TowerBook } from "../adapters/picks-logic";
import { PaperSheet } from "./paper-sheet";
import type { ExperienceProps } from "./theme-experiences";
import { useTowerQuery } from "./use-books";

/** Açılan paket: kitabın kimliği ancak bu anda sunucudan istenir. */
function Opened({ id, onOpen }: { id: string; onOpen: (book: TowerBook) => void }) {
  const { data, hasFailed, retry } = useTowerQuery<{ book: TowerBook }>(`tur=kitap&kitap=${encodeURIComponent(id)}`);
  if (hasFailed) return <p role="alert">Paket açılamadı. <button type="button" onClick={retry} className="font-semibold text-brand underline underline-offset-4">Yeniden dene</button></p>;
  if (!data) return <div aria-busy className="h-36 animate-pulse rounded-lg bg-black/5" />;
  const { book } = data;
  return (
    <div className="kule-paket-acildi flex gap-4">
      <BookCover book={book} sizes="96px" className="w-24 shrink-0" />
      <div className="min-w-0 grow">
        <p className="font-serif text-[1.45rem] leading-tight font-semibold">{book.title}</p>
        <p className="text-sm text-muted">{authorNames(book)}</p>
        <Price price={book.price} listPrice={book.listPrice} />
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          {book.stock > 0 ? <AddToCart bookId={book.id} title={book.title} size="sm" /> : <span className="text-sm font-semibold text-wine">Tükendi</span>}
          <button type="button" onClick={() => onOpen(book)} className="min-h-9 text-sm font-semibold text-brand underline decoration-brand/40 underline-offset-4">Masada incele</button>
        </div>
      </div>
    </div>
  );
}

/** Kapağı ve adı saklı üç kitap; ipuçlarının üçü de veritabanından. */
export function BlindDate({ level, onClose, onOpen, onStamp, play }: ExperienceProps & { level: number }) {
  const [turn, setTurn] = useState(0);
  const [opened, setOpened] = useState<readonly string[]>([]);
  const { data, isLoading, hasFailed, retry } = useTowerQuery<{ parcels: Parcel[] }>(`tur=surpriz&kat=${level}&sira=${turn}`);
  const open = (id: string) => {
    play("parcel");
    setOpened([...opened, id]);
    onStamp("surpriz");
  };
  return (
    <PaperSheet id="surpriz-baslik" kicker="Sürpriz kitap" title="Kapağa değil, hikâyeye âşık ol" closeLabel="Sürpriz kitapları kapat" onClose={onClose}>
      <p className="leading-relaxed">Üç kitap, keten kâğıda sarılı. Yalnızca ipuçlarına bakarak seçin.</p>
      {hasFailed && <p role="alert" className="mt-4">Paketler yüklenemedi. <button type="button" onClick={retry} className="font-semibold text-brand underline underline-offset-4">Yeniden dene</button></p>}
      {isLoading && <div aria-busy className="mt-4 h-80 animate-pulse rounded-xl bg-black/5" />}
      {data?.parcels.length === 0 && <p className="mt-4 text-muted">Bu katta şu an paketlenecek kitap yok.</p>}
      <ol className="mt-4 space-y-4">
        {data?.parcels.map(({ id, genre, hours, motifs }, index) => (
          <li key={id} aria-label={`${index + 1}. paket`}>
            {opened.includes(id) ? <div className="rounded-xl border border-line bg-white/60 p-4"><Opened id={id} onOpen={onOpen} /></div> : (
              <div className="kule-paket flex items-end justify-between gap-4 rounded-xl p-4">
                <dl className="min-w-0 space-y-1 text-[0.95rem] leading-snug">
                  <div><dt className="sr-only">Tür</dt><dd className="font-serif text-[1.3rem] font-semibold">{genre}</dd></div>
                  {hours && <div><dt className="sr-only">Okuma süresi</dt><dd>Okuması {formatHours(hours)}</dd></div>}
                  {motifs.length > 0 && <div><dt className="inline">İçinde: </dt><dd className="inline">{motifs.join(", ")}</dd></div>}
                </dl>
                <button type="button" onClick={() => open(id)} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-brand px-4 text-[0.95rem] font-semibold text-white hover:bg-brand-dark"><Gift aria-hidden className="size-4" />Paketi Aç</button>
              </div>
            )}
          </li>
        ))}
      </ol>
      {data && data.parcels.length === 3 && <button type="button" onClick={() => { play("paper"); setTurn((turn + 1) % 50); }} className="mt-4 min-h-11 font-semibold text-brand underline decoration-brand/40 underline-offset-4">Başka üç paket getir</button>}
    </PaperSheet>
  );
}
