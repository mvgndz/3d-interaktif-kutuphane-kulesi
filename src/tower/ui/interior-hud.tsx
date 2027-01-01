"use client";

import { BookOpen, CircleQuestionMark, Eye, Footprints, Gift, Sparkles, Undo2 } from "lucide-react";
import { useChat } from "@/components/chat/chat-provider";
import type { TowerFloor } from "../adapters/floors";
import { zoneLabel, type ViewId, type ZoneId } from "../scene/interior/plan";
import { ROOF_THEME, THEMES } from "../themes/registry";

export type InteriorPanel = "books" | "guide" | "tema" | "surpriz" | null;

/** İçerideki sabit bakışlar; sıra, kulenin içinde dolaşma sırasıdır. */
export const VIEWS: { id: ZoneId; label: string }[] = [
  { id: "salon", label: "Salon" }, { id: "galeri", label: "Galeri" }, { id: "kitaplik", label: "Kitaplıklar" }, { id: "loca", label: "Perdeli Loca" },
];
/** Çatı katında raf yoktur; yerine bar. */
export const ROOF_VIEWS: { id: ZoneId; label: string }[] = [{ id: "salon", label: "Piyano" }, { id: "galeri", label: "Su Çanağı" }, { id: "loca", label: "Loca" }, { id: "bar", label: "Bar" }];

type Props = {
  floor: TowerFloor;
  view: ViewId;
  /** Yürürken okurun bulunduğu bölge; sabit bakışta null. */
  zone: ZoneId | null;
  isWalking: boolean;
  panel: InteriorPanel;
  isMoving: boolean;
  onView: (view: ViewId) => void;
  onWalk: (isWalking: boolean) => void;
  onHelp: () => void;
  onPanel: (panel: InteriorPanel) => void;
  onExperience: (kind: "tema" | "surpriz") => void;
  onLeave: () => void;
};

const item = "flex min-h-10 items-center gap-2 rounded-full px-4 text-[0.92rem] font-medium whitespace-nowrap transition-colors hover:bg-white/8 aria-expanded:text-(--kule-altin) disabled:opacity-50";
const icon = "size-4.5";
/** Tablet genişliğinde sağdaki şeride yer açar. */
const compact = "md:max-lg:px-3";
const roomyIcon = "size-4.5 md:max-lg:hidden";

/** Kat içi arayüz: nerede olduğunuz, nereye gidebileceğiniz, kattaki deneyimler ve çıkış. */
export function InteriorHud({ floor, view, zone, isWalking, panel, isMoving, onView, onWalk, onHelp, onPanel, onExperience, onLeave }: Props) {
  const { isOpen: isChatOpen } = useChat();
  const isRoof = Boolean(floor.isRoof);
  const place = isWalking && zone ? zoneLabel(zone, isRoof) : view === "kose" ? (isRoof ? ROOF_THEME.nook : THEMES[floor.theme].nook) : view === "surpriz" ? "Sürpriz Kitap Masası" : zoneLabel(view, isRoof);
  const views = isRoof ? ROOF_VIEWS : VIEWS;
  return (
    <div className="kule-alt pointer-events-none! flex flex-col gap-3 *:pointer-events-auto md:flex-row md:items-end md:justify-between">
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 max-md:order-2 md:max-lg:flex-col md:max-lg:items-start ${isChatOpen ? "md:flex-col md:items-start" : ""}`}>
        <button type="button" onClick={onLeave} className="kule-cam flex min-h-11 items-center gap-2.5 rounded-full px-5 font-medium hover:border-(--kule-altin)/60">
          <Undo2 aria-hidden className="size-4.5 text-(--kule-altin)" />Kuleye Dön
        </button>
        {isWalking
          ? <button type="button" onClick={() => onWalk(false)} className="kule-cam flex min-h-11 items-center gap-2.5 rounded-full px-5 font-medium hover:border-(--kule-altin)/60"><Eye aria-hidden className="size-4.5 text-(--kule-altin)" />Sabit Bakışlar</button>
          : <button type="button" disabled={isMoving} onClick={() => onWalk(true)} className="flex min-h-11 items-center gap-2.5 rounded-full bg-(--kule-krem) px-5 font-semibold text-[#121721] transition-colors hover:bg-white disabled:opacity-60"><Footprints aria-hidden className="size-4.5" />İçeri İn & Gez</button>}
        <p role="status" className="kule-yazi text-[0.98rem] max-md:order-first max-md:w-full"><b className="font-semibold text-(--kule-altin)">{isRoof ? "Çatı Katı" : `Kat ${floor.level}`}</b> · {place}</p>
      </div>
      <div className="pointer-events-none! flex min-w-0 flex-col gap-2 *:pointer-events-auto md:items-end">
        <div role="group" aria-label="Kattaki deneyimler" hidden={isChatOpen || (panel !== null && !isWalking)} className="flex gap-2 max-md:-mx-(--kule-kenar) max-md:overflow-x-auto max-md:px-(--kule-kenar) max-md:[scrollbar-width:none] md:[[hidden]]:hidden">
          <button type="button" disabled={isMoving} aria-expanded={panel === "tema"} onClick={() => onExperience("tema")} className={`kule-cam ${item}`}><Sparkles aria-hidden className={`${icon} text-(--kule-altin)`} />{THEMES[floor.theme].action}</button>
          <button type="button" disabled={isMoving} aria-expanded={panel === "surpriz"} onClick={() => onExperience("surpriz")} className={`kule-cam ${item}`}><Gift aria-hidden className={`${icon} text-(--kule-altin)`} />Sürpriz kitap</button>
        </div>
        <div className="flex items-center gap-2 max-md:-mx-(--kule-kenar) max-md:overflow-x-auto max-md:px-(--kule-kenar) max-md:[scrollbar-width:none]">
          {!isWalking && (
            <div role="group" aria-label="Bakış noktaları" className="kule-cam flex shrink-0 rounded-full p-1">
              {views.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={view === id} disabled={isMoving && view !== id} onClick={() => onView(id)} className="min-h-10 rounded-full px-4 text-[0.92rem] font-medium whitespace-nowrap transition-colors hover:bg-white/8 aria-pressed:bg-(--kule-krem) aria-pressed:text-[#121721] max-lg:px-3">{label}</button>
              ))}
            </div>
          )}
          <div className="kule-cam flex shrink-0 rounded-full p-1" hidden={isChatOpen}>
            <button type="button" aria-expanded={panel === "books"} onClick={() => onPanel(panel === "books" ? null : "books")} className={`${item} ${compact}`}><BookOpen aria-hidden className={roomyIcon} />Kitaplar</button>
            {isWalking && <button type="button" aria-label="Yürüyüş ipuçları" onClick={onHelp} className="grid size-10 place-items-center rounded-full hover:bg-white/8"><CircleQuestionMark aria-hidden className={icon} /></button>}
          </div>
        </div>
      </div>
    </div>
  );
}
