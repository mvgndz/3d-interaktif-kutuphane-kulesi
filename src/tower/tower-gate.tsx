"use client";

import "@fontsource-variable/cormorant-garamond/index.css";
import "@fontsource-variable/plus-jakarta-sans/index.css";
import "./tower.css";
import { Building2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { useToast } from "@/components/ui/toast";
import type { TowerFloor } from "./adapters/floors";
import { currentMode, saveMode, subscribeMode, type StorefrontMode } from "./adapters/storefront-mode";
import { detectSupport } from "./scene/capability";

const TowerExperience = dynamic(() => import("./tower-experience"));

type Props = { initialMode: StorefrontMode; floors: TowerFloor[]; cartCount: number; isSignedIn: boolean };

/**
 * Ana sayfanın iki görünümü arasındaki geçiş. Klasik vitrinin HTML'i her durumda sayfadadır:
 * arama motorları, betiksiz tarayıcılar ve 3D çizemeyen cihazlar aynı içeriği görür.
 */
export function TowerGate({ initialMode, ...content }: Props) {
  const toast = useToast();
  const mode = useSyncExternalStore(subscribeMode, currentMode, () => initialMode);
  if (content.floors.length === 0) return null;
  if (mode === "kule") return <TowerExperience {...content} />;

  const open = () => {
    if (detectSupport() === "none") toast({ message: "Bu cihaz veya tarayıcı 3D kuleyi gösteremiyor.", tone: "danger" });
    else saveMode("kule");
  };
  return (
    <button type="button" onClick={open} className="fixed bottom-4 left-4 z-40 flex h-13 items-center gap-2 rounded-full bg-night px-5 font-semibold text-paper shadow-pop transition-colors hover:bg-brand-dark sm:bottom-6 sm:left-6 print:hidden">
      <Building2 aria-hidden className="size-5.5 text-gold" />
      3D kule
    </button>
  );
}
