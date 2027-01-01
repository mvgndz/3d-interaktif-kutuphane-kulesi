"use client";

import { Compass, Feather, Fingerprint, Gift, Hourglass, type LucideIcon } from "lucide-react";
import type { TowerBook } from "../adapters/picks-logic";
import { LibraryTabs } from "../ui/library-tabs";
import { PaperSheet, Picks } from "./paper-sheet";
import { profileOf, resetPassport, STAMPS, usePassport, type StampId } from "./passport-store";

const ICONS: Record<StampId, LucideIcon> = { kesif: Compass, ikilem: Feather, vaka: Fingerprint, surpriz: Gift, secki: Hourglass };
const NEEDED = 3;

/** Kütüphane pasaportu: yalnızca bu tarayıcıda durur, sunucuya gönderilmez. */
export function LibraryPassport({ onFavorites, onClose, onOpen }: { onFavorites: () => void; onClose: () => void; onOpen: (book: TowerBook) => void }) {
  const passport = usePassport();
  const profile = profileOf(passport);
  const missing = NEEDED - passport.stamps.length;
  return (
    <PaperSheet id="pasaport-baslik" kicker={`${passport.stamps.length} / ${STAMPS.length} mühür`} title="Kütüphane Pasaportu" closeLabel="Pasaportu kapat" onClose={onClose}>
      <LibraryTabs current="pasaport" onChange={(next) => next === "favoriler" && onFavorites()} />
      <ul className="grid grid-cols-2 gap-x-4 gap-y-5">
        {STAMPS.map(({ id, label, hint }, index) => {
          const Icon = ICONS[id];
          const isEarned = passport.stamps.includes(id);
          return (
            <li key={id} className="flex flex-col items-center text-center">
              <span data-basili={isEarned} data-egim={index % 3} className="kule-muhur"><Icon aria-hidden className="size-8" strokeWidth={1.5} /></span>
              <span className="mt-2 font-semibold">{label}<span className="sr-only">{isEarned ? ", mühürlendi" : ", bekliyor"}</span></span>
              {!isEarned && <span className="text-sm leading-snug text-muted">{hint}</span>}
            </li>
          );
        })}
      </ul>
      {missing > 0 ? (
        <p className="mt-6 border-t border-line pt-4 leading-relaxed">{missing} mühür daha toplayınca okuma profiliniz ve size göre üç kitap burada açılır.</p>
      ) : (
        <section aria-label="Okuma profilin" className="mt-6 border-t border-line pt-4">
          <h3 className="text-[1.6rem] leading-tight">Okuma Profilin</h3>
          <p className="mt-1.5 leading-relaxed">{profile.text}</p>
          <Picks title="Profiline yakın üç kitap" trail={profile.trail.join(",")} onOpen={onOpen} />
        </section>
      )}
      <p className="mt-6 text-sm text-muted">Mühürler yalnızca bu tarayıcıda saklanır.{passport.stamps.length + passport.floors.length > 0 && <> <button type="button" onClick={resetPassport} className="min-h-9 font-semibold text-brand underline underline-offset-4">Pasaportu sıfırla</button></>}</p>
    </PaperSheet>
  );
}
