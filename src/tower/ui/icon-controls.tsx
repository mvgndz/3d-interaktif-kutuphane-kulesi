"use client";

import { BookMarked, Heart, LayoutGrid, MessageCircleQuestionMark, Search, ShoppingBag, UserRound, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useChat } from "@/components/chat/chat-provider";

const ICON = "size-5";
const Hint = ({ children }: { children: string }) => <span aria-hidden className="kule-ipucu">{children}</span>;

type Props = { onSearch: () => void; favoriteCount: number; isFavoritesOpen: boolean; onFavorites: () => void; stampCount: number; isPassportOpen: boolean; onPassport: () => void; cartCount: number; isSignedIn: boolean; isSoundOn: boolean; onToggleSound: () => void; onClassic: () => void };

export function IconControls({ onSearch, favoriteCount, isFavoritesOpen, onFavorites, stampCount, isPassportOpen, onPassport, cartCount, isSignedIn, isSoundOn, onToggleSound, onClassic }: Props) {
  const { open } = useChat();
  return (
    <div className="relative flex items-center gap-2">
      <div className="kule-cam flex rounded-full p-0.5">
        <button type="button" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" aria-label="Kitap ara" onClick={onSearch} className="kule-simge">
          <Search aria-hidden className={ICON} />
          <Hint>Kitap ara · Ctrl K</Hint>
        </button>
        <button type="button" aria-pressed={isSoundOn} aria-label="Ortam sesi" onClick={onToggleSound} className="kule-simge">
          {isSoundOn ? <Volume2 aria-hidden className={ICON} /> : <VolumeX aria-hidden className={ICON} />}
          <Hint>{isSoundOn ? "Sesi kapat" : "Sesi aç"}</Hint>
        </button>
        <button type="button" aria-expanded={isPassportOpen} aria-label={`Kütüphane pasaportu, ${stampCount} / 5 mühür`} onClick={onPassport} className="kule-simge">
          <BookMarked aria-hidden className={ICON} />
          <span aria-hidden className="absolute right-0 bottom-0.5 rounded-full bg-[#0b101a] px-1 text-[0.62rem] font-bold text-(--kule-altin) tabular-nums">{stampCount}/5</span>
          <Hint>Pasaport</Hint>
        </button>
        {/* Dar ekranda favoriler pasaport panelinin ikinci sekmesidir. */}
        <button type="button" aria-expanded={isFavoritesOpen} aria-label={favoriteCount > 0 ? `Favorilerim, ${favoriteCount} kitap` : "Favorilerim, boş"} onClick={onFavorites} className="kule-simge kule-simge-favori">
          <Heart aria-hidden className={`${ICON} ${favoriteCount > 0 ? "fill-(--kule-altin) text-(--kule-altin)" : ""}`} />
          <Hint>Favorilerim</Hint>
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
