"use client";

import { ArrowRight } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { Logo } from "@/components/layout/logo";
import type { TowerFloor } from "../adapters/floors";

export type Tab = "katlar" | "cati" | "giris";
const TABS: { id: Tab; label: string }[] = [{ id: "katlar", label: "Katlar" }, { id: "cati", label: "Çatı Katı" }, { id: "giris", label: "Giriş" }];

export const floorCode = ({ level, name, isRoof }: TowerFloor) => (isRoof ? name : `Kat ${String(level).padStart(2, "0")} · ${name}`);

type Props = {
  floor: TowerFloor | null;
  tab: Tab | null;
  hasRoof: boolean;
  disabled: boolean;
  onTab: (tab: Tab) => void;
  icons: ReactNode;
  dropdown: ReactNode;
  /** Geniş ekranda sağ üstteki ana düğme; dar ekranda alt şerittedir. */
  enterRef: RefObject<HTMLButtonElement | null>;
  onEnter: (() => void) | null;
};

/** Tek çizgilik üst bar: marka ve kat, görünüm sekmeleri, simgeler ve ana düğme. */
export function TopBar({ floor, tab, hasRoof, disabled, onTab, icons, dropdown, enterRef, onEnter }: Props) {
  return (
    <div className="kule-ust pointer-events-none! *:pointer-events-auto">
      <div className="flex min-w-0 items-center gap-4">
        <Logo className="text-[1.5rem]! leading-none max-[30rem]:text-[0px]!" />
        {floor && <p className="kule-yazi truncate border-l border-white/20 pl-4 text-[0.8rem] font-semibold tracking-[0.06em] text-(--kule-altin) uppercase max-xl:hidden">{floorCode(floor)}</p>}
      </div>
      <div role="group" aria-label="Görünüm" className="kule-sekmeler kule-cam">
        {TABS.filter(({ id }) => hasRoof || id !== "cati").map(({ id, label }) => <button key={id} type="button" aria-pressed={tab === id} disabled={disabled} onClick={() => onTab(id)}>{label}</button>)}
      </div>
      <div className="kule-ust-sag">
        {icons}
        {onEnter && <button ref={enterRef} type="button" onClick={onEnter} className="kule-eylem min-h-11! px-5! text-[0.95rem]">İçeri Gir<ArrowRight aria-hidden className="size-4.5" /></button>}
      </div>
      {dropdown && <div className="kule-ust-kat">{dropdown}</div>}
    </div>
  );
}
