"use client";

import { ArrowRight, Undo2 } from "lucide-react";
import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { useChat } from "@/components/chat/chat-provider";
import { Logo } from "@/components/layout/logo";
import { useToast } from "@/components/ui/toast";
import { SITE } from "@/lib/site";
import type { TowerFloor } from "./adapters/floors";
import { hasChosenTower, saveMode } from "./adapters/storefront-mode";
import { useAmbience } from "./audio/use-ambience";
import type { ViewInsets } from "./controls/pose";
import { detectSupport } from "./scene/capability";
import type { FloorContent } from "./scene/interior/floor-interior";
import type { ZoneId } from "./scene/interior/plan";
import type { Phase, Place } from "./scene/journey";
import { FloorGuide } from "./ui/floor-guide";
import { FloorPanel } from "./ui/floor-panel";
import { FloorSelector } from "./ui/floor-selector";
import { FloorTag } from "./ui/floor-tag";
import { IconControls } from "./ui/icon-controls";
import { InteriorHud, type InteriorPanel } from "./ui/interior-hud";
import { useExclusiveView } from "./ui/use-exclusive-view";
import { useFloorAddress } from "./ui/use-floor-address";

const Stage = dynamic(() => import("./scene/stage"), { ssr: false });

const useMedia = (query: string) =>
  useSyncExternalStore(
    useCallback((notify: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    }, [query]),
    () => window.matchMedia(query).matches,
    () => false,
  );

const INSETS = {
  wide: { hero: { top: 0.03, right: 0, bottom: 0.03, left: 0 }, panel: { top: 0, right: 0.3, bottom: 0, left: 0 }, inside: { top: 0, right: 0, bottom: 0, left: 0 } },
  narrow: { hero: { top: 0.08, right: 0, bottom: 0.4, left: 0 }, panel: { top: 0.06, right: 0, bottom: 0.54, left: 0 }, inside: { top: 0, right: 0, bottom: 0.08, left: 0 } },
} satisfies Record<string, Record<string, ViewInsets>>;

/** Sahne kurulurken çıkan hata mağazayı düşürmez; okur klasik vitrine geçer. */
class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { hasFailed: boolean }> {
  override state = { hasFailed: false };
  static getDerivedStateFromError = () => ({ hasFailed: true });
  override componentDidCatch() {
    this.props.onError();
  }
  override render() {
    return this.state.hasFailed ? null : this.props.children;
  }
}

/** Yazılımla çizen cihazda kule ancak okur özellikle isterse açılır. */
function isTowerSupported(): boolean {
  const support = detectSupport();
  return support === "ready" || (support === "slow" && hasChosenTower());
}

export default function TowerExperience({ floors, cartCount, isSignedIn }: { floors: TowerFloor[]; cartCount: number; isSignedIn: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const enterButton = useRef<HTMLButtonElement>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [view, setView] = useState<ZoneId>("salon");
  const [panel, setPanel] = useState<InteriorPanel>(null);
  const [phase, setPhase] = useState<Phase>("outside");
  const [isReady, setReady] = useState(false);
  const isNarrow = useMedia("(width < 48rem)");
  const isMedium = useMedia("(width < 64rem)");
  const reducedMotion = useMedia("(prefers-reduced-motion: reduce)");
  const sound = useAmbience();
  const toast = useToast();
  const chat = useChat();
  const address = useFloorAddress(floors.length);
  const isSupported = useSyncExternalStore(() => () => {}, isTowerSupported, () => null);
  const level = address.level;

  const place = useMemo<Place>(() => ({ level, view: level === null ? "salon" : view }), [level, view]);
  // Raf plakaları ve asansör rehberi yalnızca veritabanındaki adları taşır. Kimlik, sayfa yenilense de aynı kalmalı.
  const names = JSON.stringify(floors.map(({ level: number, name, sections }) => ({ level: number, name, plaques: sections.map((section) => section.name) })));
  const contents = useMemo<FloorContent[]>(() => {
    const list = JSON.parse(names) as { level: number; name: string; plaques: string[] }[];
    const directory = list.map(({ level: number, name }) => ({ level: number, name }));
    return list.map(({ name, plaques }) => ({ plaques: plaques.length > 0 ? plaques : [name], directory }));
  }, [names]);

  const stopTower = () => {
    saveMode("klasik", "device");
    toast({ message: "3D görünüm durdu, klasik vitrine geçtik.", tone: "danger" });
  };

  useExclusiveView(root, isSupported === true);
  useEffect(() => {
    if (isSupported === false) saveMode("klasik", "device");
  }, [isSupported]);

  // Kattan çıkınca basılan düğme ekrandan kalkar; klavye odağı sayfanın başına düşmesin.
  const previousLevel = useRef(level);
  useEffect(() => {
    if (previousLevel.current !== null && level === null && document.activeElement === document.body) enterButton.current?.focus({ preventScroll: true });
    previousLevel.current = level;
  }, [level]);

  const select = useCallback((next: number) => {
    setHovered(null);
    setSelected(next);
  }, []);
  const enter = (next: number) => {
    sound.begin();
    setHovered(null);
    setSelected(null);
    setPanel(null);
    setView("salon");
    address.enter(next);
  };
  const focusEntrance = () => requestAnimationFrame(() => enterButton.current?.focus({ preventScroll: true }));
  const closeFloor = () => {
    setSelected(null);
    focusEntrance();
  };
  const leave = () => {
    setPanel(null);
    setView("salon");
    address.leave();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    if (panel) setPanel(null);
    else if (level !== null) leave();
    else if (selected !== null) closeFloor();
  };

  const floorAt = (number: number | null) => floors.find((floor) => floor.level === number) ?? null;
  const currentFloor = floorAt(level);
  const isIdleOutside = level === null && phase === "outside";
  const selectedFloor = isIdleOutside ? floorAt(selected) : null;
  const hoveredFloor = isIdleOutside && selected === null ? floorAt(hovered) : null;
  // Dar ekranda danışman ile yan panel yan yana sığmaz; danışman öne geçer.
  const openPanel = chat.isOpen && isMedium ? null : panel;
  const hasPanel = selectedFloor !== null || (openPanel === "books" && currentFloor !== null);
  const insets = INSETS[isNarrow ? "narrow" : "wide"][hasPanel ? "panel" : level === null ? "hero" : "inside"];

  return (
    <div ref={root} role="region" aria-label="3D kütüphane kulesi" data-iceride={level !== null} data-danisman={chat.isOpen} data-evre={phase} onKeyDown={onKeyDown} className="kule fixed inset-0 z-55 overflow-hidden">
      <div data-hazir={isReady} className={hoveredFloor ? "kule-sahne absolute inset-0 cursor-pointer" : "kule-sahne absolute inset-0 cursor-grab active:cursor-grabbing"}>
        {isSupported && (
          <SceneBoundary onError={stopTower}>
            <Stage
              brand={SITE.name}
              contents={contents}
              hovered={phase === "moving" ? null : hovered}
              selected={level === null ? selected : null}
              place={place}
              insets={insets}
              reducedMotion={reducedMotion}
              tag={tag}
              veil={veil}
              onHover={setHovered}
              onSelect={select}
              onConsole={() => setPanel("guide")}
              onPhase={setPhase}
              onAmbience={sound.travel}
              onReady={() => setReady(true)}
              onLost={stopTower}
            />
          </SceneBoundary>
        )}
      </div>
      <div aria-hidden className={level === null ? "kule-golge pointer-events-none absolute inset-0" : "kule-golge pointer-events-none absolute inset-0 opacity-45"} />
      <FloorTag ref={tag} floor={hoveredFloor} />

      <div className="kule-arayuz pointer-events-none absolute inset-0 flex flex-col justify-between *:pointer-events-auto">
        <div className="pointer-events-none! flex items-center justify-between gap-3 *:pointer-events-auto">
          <Logo className="text-[1.65rem]! leading-none max-[26rem]:text-[0px]!" />
          <IconControls cartCount={cartCount} isSignedIn={isSignedIn} isSoundOn={sound.isOn} onToggleSound={sound.toggle} onClassic={() => { address.clear(); saveMode("klasik"); }} />
        </div>

        {currentFloor ? (
          <InteriorHud floor={currentFloor} view={view} panel={openPanel} isMoving={phase === "moving"} onView={setView} onPanel={setPanel} onLeave={leave} />
        ) : selectedFloor ? (
          <button type="button" onClick={closeFloor} className="kule-cam kule-belir flex min-h-11 items-center gap-2.5 self-start rounded-full px-5 font-medium hover:border-(--kule-altin)/60 max-md:absolute max-md:top-20 max-md:left-(--kule-kenar)">
            <Undo2 aria-hidden className="size-4.5 text-(--kule-altin)" />Kuleye Dön
          </button>
        ) : (
          <div className="kule-belir pointer-events-none! flex flex-col gap-6 *:pointer-events-auto md:flex-row md:items-end md:justify-between">
            <div className="pointer-events-none! *:pointer-events-auto">
              <h2 className="pointer-events-none! max-w-[11ch] text-[clamp(2.9rem,6.2vw,5.6rem)] leading-[0.94] font-medium tracking-[-0.022em]">Bir kat seç ve içeri süzül</h2>
              <p className="pointer-events-none! mt-4 text-[0.98rem] text-[#cfd0d4]">
                <span className="pointer-coarse:hidden">Sürükleyerek kuleyi döndür, kaydırarak yakınlaş</span>
                <span className="hidden pointer-coarse:inline">Sürükleyerek kuleyi döndür, iki parmakla yakınlaş</span>
              </p>
              <button ref={enterButton} type="button" onClick={() => enter(1)} className="kule-eylem mt-6">İçeri Gir<ArrowRight aria-hidden className="size-4.5" /></button>
            </div>
            <FloorSelector floors={floors} hovered={hovered} onHover={setHovered} onSelect={select} />
          </div>
        )}
      </div>

      {selectedFloor && <FloorPanel floor={selectedFloor} floorCount={floors.length} onSelect={select} onEnter={() => enter(selectedFloor.level)} onClose={closeFloor} />}
      {currentFloor && openPanel === "books" && <FloorPanel floor={currentFloor} floorCount={floors.length} onSelect={enter} onClose={() => setPanel(null)} />}
      {currentFloor && openPanel === "guide" && <FloorGuide floors={floors} current={currentFloor.level} onGo={enter} onHover={setHovered} onClose={() => setPanel(null)} />}
      <div ref={veil} aria-hidden className="kule-ortu absolute inset-0" />
    </div>
  );
}
