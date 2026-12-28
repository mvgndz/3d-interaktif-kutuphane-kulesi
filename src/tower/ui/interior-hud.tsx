"use client";

import { BookOpen, Layers, Undo2 } from "lucide-react";
import { useChat } from "@/components/chat/chat-provider";
import type { TowerFloor } from "../adapters/floors";
import type { ZoneId } from "../scene/interior/plan";

export type InteriorPanel = "books" | "guide" | null;

/** İçerideki sabit bakışlar; sıra, kulenin içinde dolaşma sırasıdır. */
export const VIEWS: { id: ZoneId; label: string; place: string }[] = [
  { id: "salon", label: "Salon", place: "Okuma Salonu" },
  { id: "galeri", label: "Galeri", place: "Traverten Galeri" },
  { id: "kitaplik", label: "Kitaplıklar", place: "Kitaplıklar" },
  { id: "loca", label: "Perdeli Loca", place: "Perdeli Loca" },
];

type Props = {
  floor: TowerFloor;
  view: ZoneId;
  panel: InteriorPanel;
  isMoving: boolean;
  onView: (view: ZoneId) => void;
  onPanel: (panel: InteriorPanel) => void;
  onLeave: () => void;
};

/** Kat içi arayüz: nerede olduğunuz, nereye bakabileceğiniz ve çıkış. */
export function InteriorHud({ floor, view, panel, isMoving, onView, onPanel, onLeave }: Props) {
  const { isOpen: isChatOpen } = useChat();
  const place = VIEWS.find((item) => item.id === view)?.place ?? "";
  return (
    <div className="kule-alt pointer-events-none! flex flex-col gap-3 *:pointer-events-auto md:flex-row md:items-end md:justify-between">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 max-md:order-2">
        <button type="button" onClick={onLeave} className="kule-cam flex min-h-11 items-center gap-2.5 rounded-full px-5 font-medium hover:border-(--kule-altin)/60">
          <Undo2 aria-hidden className="size-4.5 text-(--kule-altin)" />Kuleye Dön
        </button>
        <p role="status" className="kule-yazi text-[0.98rem] max-md:order-first max-md:w-full"><b className="font-semibold text-(--kule-altin)">Kat {floor.level}</b> · {place}</p>
      </div>
      <div className="flex items-center gap-2 max-md:-mx-(--kule-kenar) max-md:overflow-x-auto max-md:px-(--kule-kenar) max-md:[scrollbar-width:none]">
        <div role="group" aria-label="Bakış noktaları" className="kule-cam flex shrink-0 rounded-full p-1">
          {VIEWS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={view === id} disabled={isMoving && view !== id} onClick={() => onView(id)} className="min-h-10 rounded-full px-4 text-[0.92rem] font-medium whitespace-nowrap transition-colors hover:bg-white/8 aria-pressed:bg-(--kule-krem) aria-pressed:text-[#121721]">{label}</button>
          ))}
        </div>
        <div className="kule-cam flex shrink-0 rounded-full p-1" hidden={isChatOpen}>
          <button type="button" aria-expanded={panel === "books"} onClick={() => onPanel(panel === "books" ? null : "books")} className="flex min-h-10 items-center gap-2 rounded-full px-4 text-[0.92rem] font-medium whitespace-nowrap transition-colors hover:bg-white/8 aria-expanded:text-(--kule-altin)"><BookOpen aria-hidden className="size-4.5" />Kitaplar</button>
          <button type="button" aria-expanded={panel === "guide"} onClick={() => onPanel(panel === "guide" ? null : "guide")} className="flex min-h-10 items-center gap-2 rounded-full px-4 text-[0.92rem] font-medium whitespace-nowrap transition-colors hover:bg-white/8 aria-expanded:text-(--kule-altin)"><Layers aria-hidden className="size-4.5" />Katlar</button>
        </div>
      </div>
    </div>
  );
}
