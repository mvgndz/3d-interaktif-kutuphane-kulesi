"use client";

import { BookMarked, LayoutGrid, MessageCircleQuestionMark, Search, ShoppingBag, UserRound, Volume2, VolumeX } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { useChat } from "@/components/chat/chat-provider";

const ICON = "size-5";
const Hint = ({ children }: { children: string }) => <span aria-hidden className="kule-ipucu">{children}</span>;

/** Mevcut arama sayfasına gider; sonuç, filtre ve sıralama orada hazır. */
function QuickSearch() {
  const id = useId();
  const [isOpen, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !isOpen) return;
    event.stopPropagation();
    setOpen(false);
    button.current?.focus();
  };
  return (
    <div onKeyDown={close} className="contents">
      <button ref={button} type="button" aria-expanded={isOpen} aria-controls={id} aria-label="Kitap ara" onClick={() => setOpen(!isOpen)} className="kule-simge">
        <Search aria-hidden className={ICON} />
        {!isOpen && <Hint>Kitap ara</Hint>}
      </button>
      {isOpen && (
        <Form id={id} action="/kitaplar" role="search" className="kule-belir kule-cam absolute top-[calc(100%+0.75rem)] right-0 flex w-[min(24rem,calc(100vw-2rem))] items-center gap-2 rounded-full py-1.5 pr-1.5 pl-5">
          <label htmlFor={`${id}-q`} className="sr-only">Kitap, yazar veya ISBN ara</label>
          <input id={`${id}-q`} name="q" type="search" required maxLength={100} autoFocus placeholder="Kitap, yazar veya ISBN" className="h-10 min-w-0 grow bg-transparent placeholder:text-muted focus:outline-none [&::-webkit-search-cancel-button]:hidden" />
          <button type="submit" className="h-10 rounded-full bg-(--kule-krem) px-5 text-sm font-semibold text-[#121721] hover:bg-white">Ara</button>
        </Form>
      )}
    </div>
  );
}

type Props = { stampCount: number; isPassportOpen: boolean; onPassport: () => void; cartCount: number; isSignedIn: boolean; isSoundOn: boolean; onToggleSound: () => void; onClassic: () => void };

export function IconControls({ stampCount, isPassportOpen, onPassport, cartCount, isSignedIn, isSoundOn, onToggleSound, onClassic }: Props) {
  const { open } = useChat();
  return (
    <div className="relative flex items-center gap-2">
      <div className="kule-cam flex rounded-full p-0.5">
        <QuickSearch />
        <button type="button" aria-pressed={isSoundOn} aria-label="Ortam sesi" onClick={onToggleSound} className="kule-simge">
          {isSoundOn ? <Volume2 aria-hidden className={ICON} /> : <VolumeX aria-hidden className={ICON} />}
          <Hint>{isSoundOn ? "Sesi kapat" : "Sesi aç"}</Hint>
        </button>
        <button type="button" aria-expanded={isPassportOpen} aria-label={`Kütüphane pasaportu, ${stampCount} / 5 mühür`} onClick={onPassport} className="kule-simge">
          <BookMarked aria-hidden className={ICON} />
          <span aria-hidden className="absolute right-0 bottom-0.5 rounded-full bg-[#0b101a] px-1 text-[0.62rem] font-bold text-(--kule-altin) tabular-nums">{stampCount}/5</span>
          <Hint>Pasaport</Hint>
        </button>
        <button type="button" aria-label="Klasik 2D vitrine geç" onClick={onClassic} className="kule-simge">
          <LayoutGrid aria-hidden className={ICON} />
          <Hint>Klasik 2D vitrin</Hint>
        </button>
      </div>
      <div className="kule-cam flex rounded-full p-0.5">
        <button type="button" aria-haspopup="dialog" aria-label="Kitap danışmanı" onClick={() => open()} className="kule-simge">
          <MessageCircleQuestionMark aria-hidden className={ICON} />
          <Hint>Kitap danışmanı</Hint>
        </button>
        <Link href={isSignedIn ? "/hesabim" : "/giris"} aria-label={isSignedIn ? "Hesabım" : "Giriş yap"} className="kule-simge">
          <UserRound aria-hidden className={ICON} />
          <Hint>{isSignedIn ? "Hesabım" : "Giriş yap"}</Hint>
        </Link>
        <Link href="/sepet" aria-label={cartCount > 0 ? `Sepet, ${cartCount} ürün` : "Sepet, boş"} className="kule-simge">
          <ShoppingBag aria-hidden className={ICON} />
          {cartCount > 0 && <span aria-hidden className="absolute top-1 right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-(--kule-altin) px-1 text-[0.68rem] font-bold text-[#121721] tabular-nums">{cartCount > 99 ? "99+" : cartCount}</span>}
          <Hint>Sepet</Hint>
        </Link>
      </div>
    </div>
  );
}
