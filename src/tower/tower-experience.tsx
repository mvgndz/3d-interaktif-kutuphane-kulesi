"use client";

import { ArrowRight, Undo2 } from "lucide-react";
import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { useChat } from "@/components/chat/chat-provider";
import { Logo } from "@/components/layout/logo";
import { useToast } from "@/components/ui/toast";
import { SITE } from "@/lib/site";
import type { TowerFloor } from "./adapters/floors";
import { hasChosenTower, saveMode } from "./adapters/storefront-mode";
import type { TowerBook } from "./adapters/picks-logic";
import type { EffectName } from "./audio/config";
import { useAmbience } from "./audio/use-ambience";
import type { ViewInsets } from "./controls/pose";
import { BlindDate } from "./experiences/blind-date";
import { LibraryPassport } from "./experiences/library-passport";
import { earnStamp, STAMPS, usePassport, visitFloor, type Passport, type StampId } from "./experiences/passport-store";
import { ReadingDeskDrawer } from "./experiences/reading-desk-drawer";
import { ThemeExperience } from "./experiences/theme-experiences";
import { detectSupport } from "./scene/capability";
import type { FloorContent } from "./scene/interior/floor-interior";
import type { HotspotId, SurfaceType, ViewId, ZoneId } from "./scene/interior/plan";
import type { Phase, Place } from "./scene/journey";
import type { TowerControls } from "./scene/stage";
import { THEMES, type ThemeId } from "./themes/registry";
import { FloorGuide } from "./ui/floor-guide";
import { FloorPanel } from "./ui/floor-panel";
import { FloorSelector } from "./ui/floor-selector";
import { FloorTag } from "./ui/floor-tag";
import { IconControls } from "./ui/icon-controls";
import { InteriorHud, type InteriorPanel } from "./ui/interior-hud";
import { useExclusiveView } from "./ui/use-exclusive-view";
import { useFloorAddress } from "./ui/use-floor-address";
import { Joystick } from "./walk/joystick";
import { Minimap } from "./walk/minimap";
import { useWalkKeys } from "./walk/use-walk-keys";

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

const STEP_SOUND: Record<SurfaceType, EffectName> = { wood: "stepWood", carpet: "stepCarpet", stone: "stepStone" };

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
  const [view, setView] = useState<ViewId>("salon");
  const [panel, setPanelState] = useState<InteriorPanel>(null);
  const [isPassportOpen, setPassportOpen] = useState(false);
  const [desk, setDesk] = useState<TowerBook | null>(null);
  const [isWalking, setWalking] = useState(false);
  const [zone, setZone] = useState<ZoneId | null>(null);
  const [hotspot, setHotspot] = useState<HotspotId | null>(null);
  const [isHintOpen, setHintOpen] = useState(true);
  const controlsRef = useRef<TowerControls | null>(null);
  const label = useRef<HTMLDivElement>(null);
  const passport = usePassport();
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

  const place = useMemo<Place>(() => ({ level, view: level === null ? "salon" : view, walking: level !== null && isWalking }), [level, view, isWalking]);
  // Raf plakaları ve asansör rehberi yalnızca veritabanındaki adları taşır. Kimlik, sayfa yenilense de aynı kalmalı.
  const names = JSON.stringify(floors.map(({ level: number, name, sections, theme }) => ({ level: number, name, theme, plaques: sections.map((section) => section.name) })));
  const contents = useMemo<FloorContent[]>(() => {
    const list = JSON.parse(names) as { level: number; name: string; theme: ThemeId; plaques: string[] }[];
    const directory = list.map(({ level: number, name }) => ({ level: number, name }));
    return list.map(({ name, theme, plaques }) => ({ theme, plaques: plaques.length > 0 ? plaques : [name], directory }));
  }, [names]);

  const stopTower = () => {
    saveMode("klasik", "device");
    toast({ message: "3D görünüm durdu, klasik vitrine geçtik.", tone: "danger" });
  };

  useExclusiveView(root, isSupported === true);
  useEffect(() => {
    if (isSupported === false) saveMode("klasik", "device");
  }, [isSupported]);

  /** Odak kulenin içinde değil, onu saran öğede mi? */
  const isAround = (node: Node) => node !== root.current && node.contains(root.current);
  // Kattan çıkınca basılan düğme ekrandan kalkar; klavye odağı sayfanın başına düşmesin.
  const previousLevel = useRef(level);
  useEffect(() => {
    if (previousLevel.current !== null && level === null && document.activeElement && isAround(document.activeElement)) enterButton.current?.focus({ preventScroll: true });
    previousLevel.current = level;
  }, [level]);

  /** Aynı anda tek yan panel açıktır. */
  const setPanel = (next: InteriorPanel) => {
    setPanelState(next);
    setPassportOpen(false);
    setDesk(null);
  };
  const announceStamp = (id: StampId) => {
    sound.effect("stamp");
    toast({ message: `Pasaportunuza mühür basıldı: ${STAMPS.find((stamp) => stamp.id === id)!.label}.`, tone: "success" });
  };
  const stamp = (id: StampId, choice?: Pick<Passport, "line" | "mood" | "era">) => {
    if (earnStamp(id, choice)) announceStamp(id);
  };
  const openExperience = (kind: "tema" | "surpriz") => {
    sound.effect(kind === "surpriz" ? "parcel" : "paper");
    if (isWalking) controlsRef.current?.visit(kind);
    else setView(kind === "tema" ? "kose" : "surpriz");
    setPanel(kind);
  };
  const activate = (id: HotspotId) => {
    if (id === "merdiven") sound.effect("ladder");
    else if (id === "rehber") setPanel("guide");
    else {
      sound.effect(id === "surpriz" ? "parcel" : "brass");
      setPanel(id);
    }
  };
  const walk = (next: boolean) => {
    setZone(null);
    setHintOpen(true);
    if (next) setPanel(null);
    else if (view === "kose" || view === "surpriz") setView("salon");
    setWalking(next);
  };
  useWalkKeys(controlsRef, isWalking && phase === "inside");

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
    setWalking(false);
    address.leave();
  };
  const goBack = () => {
    if (desk) setDesk(null);
    else if (isPassportOpen) setPassportOpen(false);
    else if (panel) setPanel(null);
    else if (level !== null && isWalking) walk(false);
    else if (level !== null) leave();
    else if (selected !== null) closeFloor();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") goBack();
  };
  // Tuvale tıklayınca veya basılan düğme kilitlenince odak kuleyi saran öğeye (main, body) düşer; Esc orada da çalışır.
  const goBackFromPage = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.key === "Escape" && event.target instanceof Node && isAround(event.target)) goBack();
  });
  useEffect(() => {
    window.addEventListener("keydown", goBackFromPage);
    return () => window.removeEventListener("keydown", goBackFromPage);
  }, []);

  const floorAt = (number: number | null) => floors.find((floor) => floor.level === number) ?? null;
  const currentFloor = floorAt(level);
  const isIdleOutside = level === null && phase === "outside";
  const selectedFloor = isIdleOutside ? floorAt(selected) : null;
  const hoveredFloor = isIdleOutside && selected === null ? floorAt(hovered) : null;
  // Dar ekranda danışman ile yan panel yan yana sığmaz; danışman öne geçer.
  const openPanel = chat.isOpen && isMedium ? null : panel;
  const hasPanel = selectedFloor !== null || isPassportOpen || desk !== null || (openPanel !== null && openPanel !== "guide" && currentFloor !== null);
  const insets = INSETS[isNarrow ? "narrow" : "wide"][hasPanel ? "panel" : level === null ? "hero" : "inside"];

  const isInside = currentFloor !== null && phase === "inside";
  const spotLabel = !isInside || hotspot === null ? "" : hotspot === "tema" ? THEMES[currentFloor.theme].hotspot : hotspot === "surpriz" ? "Sürpriz Kitap · Paketi Seç" : hotspot === "rehber" ? "Kat Rehberi · Kat Seç" : "Kütüphane Merdiveni · Kaydır";
  const experience = { onOpen: setDesk, onStamp: stamp, play: sound.effect, onClose: () => setPanel(null) };

  return (
    <div ref={root} role="region" aria-label="3D kütüphane kulesi" data-iceride={level !== null} data-danisman={chat.isOpen} data-evre={phase} data-yuruyor={isWalking} onKeyDown={onKeyDown} className="kule fixed inset-0 z-55 overflow-hidden">
      <div data-hazir={isReady} className={hoveredFloor || spotLabel ? "kule-sahne absolute inset-0 cursor-pointer" : "kule-sahne absolute inset-0 cursor-grab active:cursor-grabbing"}>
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
              controlsRef={controlsRef}
              label={label}
              inside={{
                onHotspot: setHotspot, onActivate: activate, onZone: setZone,
                onStep: (surface) => sound.effect(STEP_SOUND[surface]), onWalked: () => setHintOpen(false),
              }}
              onPhase={(next) => {
                setPhase(next);
                if (next === "inside" && level !== null && visitFloor(level)) announceStamp("kesif");
              }}
              onAmbience={sound.travel}
              onReady={() => setReady(true)}
              onLost={stopTower}
            />
          </SceneBoundary>
        )}
      </div>
      <div aria-hidden className={level === null ? "kule-golge pointer-events-none absolute inset-0" : "kule-golge pointer-events-none absolute inset-0 opacity-45"} />
      <div ref={label} aria-hidden data-acik={spotLabel !== ""} className="kule-nesne"><span className="kule-cam">{spotLabel}{isWalking && <kbd className="pointer-coarse:hidden">E</kbd>}</span></div>
      <FloorTag ref={tag} floor={hoveredFloor} />

      <div className="kule-arayuz pointer-events-none absolute inset-0 flex flex-col justify-between *:pointer-events-auto">
        <div className="pointer-events-none! flex items-center justify-between gap-3 *:pointer-events-auto">
          <Logo className="text-[1.65rem]! leading-none max-[26rem]:text-[0px]!" />
          <IconControls stampCount={passport.stamps.length} isPassportOpen={isPassportOpen} onPassport={() => { setPanelState(null); setDesk(null); setPassportOpen(!isPassportOpen); }} cartCount={cartCount} isSignedIn={isSignedIn} isSoundOn={sound.isOn} onToggleSound={sound.toggle} onClassic={() => { address.clear(); saveMode("klasik"); }} />
        </div>

        {currentFloor ? (
          <InteriorHud floor={currentFloor} view={view} zone={zone} isWalking={isWalking} panel={openPanel} isMoving={phase === "moving"} onView={(next) => { setPanel(null); setView(next); }} onWalk={walk} onHelp={() => setHintOpen(!isHintOpen)} onPanel={setPanel} onExperience={openExperience} onLeave={leave} />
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
      {currentFloor && isWalking && (
        <>
          <p data-acik={isHintOpen && isInside && !hasPanel} className="kule-ipuclari kule-cam">
            <span className="pointer-coarse:hidden">WASD: Yürü · Tıkla: İlerle · Sürükle: Bak · E / Tık: İncele</span>
            <span className="hidden pointer-coarse:inline">Kol: Yürü · Zemine dokun: İlerle · Sürükle: Bak</span>
          </p>
          {isInside && !(isNarrow && hasPanel) && <Joystick controlsRef={controlsRef} />}
          {!hasPanel && <Minimap floorCount={floors.length} level={currentFloor.level} theme={currentFloor.theme} controlsRef={controlsRef} />}
        </>
      )}
      {currentFloor && openPanel === "tema" && <ThemeExperience key={currentFloor.level} theme={currentFloor.theme} {...experience} />}
      {currentFloor && openPanel === "surpriz" && <BlindDate key={currentFloor.level} level={currentFloor.level} {...experience} />}
      {isPassportOpen && <LibraryPassport onClose={() => setPassportOpen(false)} onOpen={setDesk} />}
      {desk && <ReadingDeskDrawer key={desk.id} book={desk} onClose={() => setDesk(null)} />}
      <div ref={veil} aria-hidden className="kule-ortu absolute inset-0" />
    </div>
  );
}
