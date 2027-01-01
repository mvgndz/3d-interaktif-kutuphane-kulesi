"use client";

import { Heart } from "lucide-react";
import { favoritesAdapter, useFavorites } from "./favorites";

/** Kalp: kitabı favorilere ekler veya çıkarır. */
export function HeartButton({ id, title, onToggle, className = "" }: { id: string; title: string; onToggle?: (isFavorite: boolean) => void; className?: string }) {
  const isFavorite = useFavorites().includes(id);
  return (
    <button type="button" aria-pressed={isFavorite} aria-label={isFavorite ? `${title} kitabını favorilerden çıkar` : `${title} kitabını favorilere ekle`} onClick={() => onToggle?.(favoritesAdapter.toggle(id))} className={`kule-kalp ${className}`}>
      <Heart aria-hidden className="size-5" />
    </button>
  );
}
