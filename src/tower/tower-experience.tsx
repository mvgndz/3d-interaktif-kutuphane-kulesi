"use client";

import { ArrowRight } from "lucide-react";
import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { useChat } from "@/components/chat/chat-provider";
import { useToast } from "@/components/ui/toast";
import { SITE } from "@/lib/site";
import type { TowerFloor } from "./adapters/floors";
import { hasChosenTower, saveMode } from "./adapters/storefront-mode";
import type { DeskBook } from "./adapters/shelf-logic";
import type { EffectName } from "./audio/config";
import { useAmbience } from "./audio/use-ambience";
import { useFavorites } from "./books/favorites";
import { useShelf } from "./books/use-shelf";
import type { ViewInsets } from "./controls/pose";
import { BlindDate } from "./experiences/blind-date";
import { LibraryPassport } from "./experiences/library-passport";
import { earnStamp, STAMPS, usePassport, visitFloor, type Passport, type StampId } from "./experiences/passport-store";
import { ReadingDeskDrawer } from "./experiences/reading-desk-drawer";
import { ThemeExperience } from "./experiences/theme-experiences";
import { detectSupport } from "./scene/capability";
import type { FloorContent } from "./scene/interior/floor-interior";
import { planFor } from "./scene/interior/plan-for";
import type { HotspotId, SurfaceType, ViewId, ZoneId } from "./scene/interior/plan";
import type { Phase, Place } from "./scene/journey";
import type { TowerControls } from "./scene/stage";
import type { StopId } from "./scene/street";
import { SnapshotStudio } from "./snapshots/studio";
import { ROOF_THEME, THEMES, type ThemeId } from "./themes/registry";
import { towerClock } from "./time/clock";
import { ArrivalDock } from "./ui/arrival-dock";
import { BookTag } from "./ui/book-tag";
import { FavoritesPanel } from "./ui/favorites-panel";
import { FloorCard } from "./ui/floor-card";
import { FloorDropdown } from "./ui/floor-dropdown";
import { FloorGuide } from "./ui/floor-guide";
import { FloorPanel } from "./ui/floor-panel";
import { FloorSelector } from "./ui/floor-selector";
import { IconControls } from "./ui/icon-controls";
import { InteriorHud, type InteriorPanel } from "./ui/interior-hud";
import { ModelHud } from "./ui/model-hud";
import { QuickSearch } from "./ui/quick-search";
import { RoomModal360 } from "./ui/room-modal-360";
import { RoomPins } from "./ui/room-pins";
import { TimeSlider } from "./ui/time-slider";
import { TopBar, type Tab } from "./ui/top-bar";
import { useExclusiveView } from "./ui/use-exclusive-view";
import { useTowerAddress } from "./ui/use-tower-address";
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
  wide: {
    hero: { top: 0.03, right: 0, bottom: 0.03, left: 0 }, panel: { top: 0, right: 0.3, bottom: 0, left: 0 }, inside: { top: 0, right: 0, bottom: 0, left: 0 },
    model: { top: 0.13, right: 0, bottom: 0.19, left: 0 }, modelPanel: { top: 0.13, right: 0.34, bottom: 0.15, left: 0 },
  },
  narrow: {
    hero: { top: 0.12, right: 0, bottom: 0.44, left: 0 }, panel: { top: 0.06, right: 0, bottom: 0.54, left: 0 }, inside: { top: 0, right: 0, bottom: 0.08, left: 0 },
    model: { top: 0.16, right: 0, bottom: 0.28, left: 0 }, modelPanel: { top: 0.12, right: 0, bottom: 0.66, left: 0 },
  },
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
  const label = useRef<HTMLDivElement>(null);
  const bookLabel = useRef<HTMLDivElement>(null);
  const enterButton = useRef<HTMLButtonElement>(null);
  const controlsRef = useRef<TowerControls | null>(null);
  const roomPin = useRef<HTMLButtonElement | null>(null);
  const [studio] = useState(() => new SnapshotStudio());
  const [hovered, setHovered] = useState<number | null>(null);
  const [view, setView] = useState<ViewId>("salon");
  const [stop, setStop] = useState<StopId>("giris");
  const [panel, setPanelState] = useState<InteriorPanel>(null);
  const [isPassportOpen, setPassportOpen] = useState(false);
  const [isFavoritesOpen, setFavoritesOpen] = useState(false);
  const [isSearchOpen, setSearchOpen] = useState(false);
  /** Masadaki kitabın eldeki bilgisi; hangi kitabın açık olduğunu adres söyler. */
  const [deskSeed, setDeskSeed] = useState<DeskBook | null>(null);
  /** Rafında gösterilen kitap. */
  const [target, setTarget] = useState<{ level: number; id: string } | null>(null);
  /** Öne çekilen kitap. */
  const [bookId, setBookId] = useState<string | null>(null);
  const [isWalking, setWalking] = useState(false);
  const [zone, setZone] = useState<ZoneId | null>(null);
  const [hotspot, setHotspot] = useState<HotspotId | null>(null);
  const [isHintOpen, setHintOpen] = useState(true);
  /** Kesiti tam açılmış kat; pinler ancak o zaman görünür. */
  const [openLevel, setOpenLevel] = useState<number | null>(null);
  const [roomIndex, setRoom] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>("outside");
  const [isReady, setReady] = useState(false);
  const passport = usePassport();
  const favorites = useFavorites();
  const isNarrow = useMedia("(width < 48rem)");
  const isMedium = useMedia("(width < 64rem)");
  const isCompact = useMedia("(width < 84rem)");
  const reducedMotion = useMedia("(prefers-reduced-motion: reduce)");
  const sound = useAmbience();
  const toast = useToast();
  const chat = useChat();
  const isSupported = useSyncExternalStore(() => () => {}, isTowerSupported, () => null);

  const roofLevel = floors.find((floor) => floor.isRoof)?.level ?? null;
  const address = useTowerAddress(floors.length, roofLevel);
  const { scene } = address.view;
  const level = "level" in address.view ? address.view.level : null;
  /** 360° penceresi yalnızca kesitte yaşar; tarayıcının geri tuşu onu da kapatır. */
  const room = scene === "model" ? roomIndex : null;
  // Kesitten çıkınca pencere unutulur; tarayıcının ileri tuşu onu boş açmasın.
  if (scene !== "model" && roomIndex !== null) setRoom(null);
  const desk = address.book;
  const shownBook = target !== null && target.level === level ? target.id : undefined;
  const place = useMemo<Place>(() => {
    if (scene === "street") return { level: null, view: "salon", frame: "street", stop };
    if (scene === "model") return { level, view: "salon", frame: "model", book: shownBook };
    return { level, view: level === null ? "salon" : view, walking: level !== null && isWalking, book: shownBook };
  }, [scene, level, view, isWalking, stop, shownBook]);

  // Raf plakaları ve asansör rehberi yalnızca veritabanındaki adları taşır. Kimlik, sayfa yenilense de aynı kalmalı.
  const names = JSON.stringify(floors.map(({ level: number, name, sections, theme, isRoof }) => ({ level: number, name, theme, isRoof, plaques: sections.map((section) => section.name) })));
  const contents = useMemo<FloorContent[]>(() => {
    const list = JSON.parse(names) as { level: number; name: string; theme: ThemeId; isRoof?: boolean; plaques: string[] }[];
    const directory = list.map(({ level: number, name }) => ({ level: number, name }));
    return list.map(({ name, theme, isRoof, plaques }) => ({ theme, isRoof, plaques: plaques.length > 0 ? plaques : [name], directory }));
  }, [names]);
  const plan = useMemo(() => (level === null ? null : planFor(JSON.parse(names) as { level: number; theme: ThemeId; isRoof?: boolean }[], level)), [names, level]);

  const plaques = useMemo(() => (level === null ? null : (contents[level - 1]?.plaques ?? null)), [contents, level]);
  const shelf = useShelf(level, plaques);
  const shelfBook = shelf?.books.find(({ id }) => id === bookId) ?? null;

  const stopTower = () => {
    saveMode("klasik", "device");
    toast({ message: "3D görünüm durdu, klasik vitrine geçtik.", tone: "danger" });
  };

  useExclusiveView(root, isSupported === true);
  useEffect(() => {
    if (isSupported === false) saveMode("klasik", "device");
  }, [isSupported]);
  // Ortam sesi günün saatini izler.
  const { setTime, setIntimate } = sound;
  useEffect(() => towerClock.subscribe(() => setTime(towerClock.value)), [setTime]);
  useEffect(() => setIntimate(room !== null), [setIntimate, room]);
  // Kule her açılışta altın saatte başlar.
  useEffect(() => () => towerClock.reset(), []);

  /** Odak kulenin içinde değil, onu saran öğede mi? */
  const isAround = (node: Node) => node !== root.current && node.contains(root.current);
  // Kuleye dönünce basılan düğme ekrandan kalkar; klavye odağı sayfanın başına düşmesin.
  const previousScene = useRef(scene);
  useEffect(() => {
    if (previousScene.current !== "hero" && scene === "hero" && document.activeElement && isAround(document.activeElement)) enterButton.current?.focus({ preventScroll: true });
    previousScene.current = scene;
  }, [scene]);

  /** Aynı anda tek yan panel açıktır. */
  const setPanel = (next: InteriorPanel) => {
    closePanels();
    setPanelState(next);
    address.closeBook();
  };
  const closePanels = () => {
    setPanelState(null);
    setPassportOpen(false);
    setFavoritesOpen(false);
  };
  const openDesk = (book: DeskBook) => {
    sound.effect("bookPull");
    setDeskSeed(book);
    address.openBook(book.slug);
  };
  const closeDesk = () => {
    sound.effect("bookBack");
    address.closeBook();
  };
  const openLibrary = (tab: "pasaport" | "favoriler" | null) => {
    setPanel(null);
    setPassportOpen(tab === "pasaport");
    setFavoritesOpen(tab === "favoriler");
  };
  const noteFavorite = (isFavorite: boolean, title: string) => {
    sound.effect("favorite");
    toast({ message: isFavorite ? `“${title}” favorilerinize eklendi.` : `“${title}” favorilerden çıkarıldı.`, tone: "success" });
  };
  const openSearch = () => {
    chat.close();
    setSearchOpen(true);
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
    else if (scene === "inside") setView(kind === "tema" ? "kose" : "surpriz");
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
    setTarget(null);
    setZone(null);
    setHintOpen(true);
    if (next) setPanel(null);
    else if (view === "kose" || view === "surpriz") setView("salon");
    setWalking(next);
  };
  useWalkKeys(controlsRef, isWalking && phase === "inside");

  const settle = () => {
    sound.begin();
    setHovered(null);
    setRoom(null);
    setTarget(null);
    setSearchOpen(false);
    // Okuma masası adresle birlikte kapanır: bütün geçişler `kitap` bilgisini siler.
    closePanels();
  };
  /** Kitabı kendi katında, durduğu rafta gösterir. İçerideki okur içeride kalır; dışarıdaki için kesit açılır. */
  const showOnShelf = (book: DeskBook & { level: number | null }) => {
    if (book.level === null) return openDesk(book);
    sound.effect(scene === "model" ? "glide" : "cutOpen");
    settle();
    setTarget({ level: book.level, id: book.id });
    if (scene === "inside") {
      setView("salon");
      address.go({ scene: "inside", level: book.level });
    } else {
      setWalking(false);
      address.go({ scene: "model", level: book.level });
    }
  };
  /** Katın içine uçar. Yürürken kat değiştiren okur yeni katta da yürür. */
  const enter = (next: number) => {
    settle();
    setView("salon");
    address.go({ scene: "inside", level: next });
  };
  /** Katın kesitini açar; kesitten kesite geçerken kamera düşey kayar. */
  const openModel = (next: number) => {
    sound.effect(scene === "model" ? "glide" : "cutOpen");
    settle();
    setWalking(false);
    address.go({ scene: "model", level: next });
  };
  const openStreet = () => {
    settle();
    setWalking(false);
    setStop("giris");
    address.go({ scene: "street" });
  };
  const goToTab = (tab: Tab) => {
    if (tab === "giris") openStreet();
    else if (tab === "cati") openModel(roofLevel!);
    // Bulunulan kat açılır; kuleden gelince ilk kategori katı.
    else openModel(level !== null && level !== roofLevel ? level : Math.min(2, floors.length));
  };
  const goToFloor = (target: number | "giris") => {
    if (target === "giris") openStreet();
    else if (scene === "inside") enter(target);
    else openModel(target);
  };
  const leave = () => {
    settle();
    setView("salon");
    setWalking(false);
    address.leave();
  };

  const openRoom = (index: number, pin?: HTMLButtonElement) => {
    if (pin) roomPin.current = pin;
    sound.effect("latch");
    setPanel(null);
    setRoom(index);
    controlsRef.current?.openRoom(level!, index);
  };
  const closeRoom = () => {
    controlsRef.current?.closeRoom(false);
    setRoom(null);
  };
  /** Pencere kapanınca klavye odağı, onu açan pine döner. Pin sahnenin bir sonraki karesinde görünür olur. */
  const closeRoomToPin = () => {
    closeRoom();
    const focus = (tries: number) => requestAnimationFrame(() => {
      roomPin.current?.focus({ preventScroll: true });
      if (document.activeElement !== roomPin.current && tries > 0) focus(tries - 1);
    });
    focus(20);
  };
  /** Pencere kapanır; okur aynı yerden, aynı yöne bakarak yürümeye başlar. */
  const walkInRoom = () => {
    controlsRef.current?.closeRoom(true);
    sound.begin();
    setRoom(null);
    setTarget(null);
    closePanels();
    setView("salon");
    setZone(null);
    setHintOpen(true);
    setWalking(true);
    address.go({ scene: "inside", level: level! });
  };
  useEffect(() => {
    if (scene !== "model") controlsRef.current?.closeRoom(false);
  }, [scene]);

  const goBack = () => {
    if (isSearchOpen) setSearchOpen(false);
    else if (desk) closeDesk();
    else if (room !== null) closeRoomToPin();
    else if (isPassportOpen || isFavoritesOpen) openLibrary(null);
    else if (panel) setPanel(null);
    else if (scene === "inside" && isWalking) walk(false);
    else if (scene !== "hero") leave();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") goBack();
  };
  // Tuvale tıklayınca veya basılan düğme kilitlenince odak kuleyi saran öğeye (main, body) düşer; Esc orada da çalışır.
  const goBackFromPage = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.key === "Escape" && event.target instanceof Node && isAround(event.target)) goBack();
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openSearch();
    }
  });
  useEffect(() => {
    window.addEventListener("keydown", goBackFromPage);
    return () => window.removeEventListener("keydown", goBackFromPage);
  }, []);

  const floorAt = (number: number | null) => floors.find((floor) => floor.level === number) ?? null;
  const lobby = floors[0]!;
  const currentFloor = floorAt(level);
  const isMoving = phase === "moving";
  const hoveredFloor = scene === "hero" && phase === "outside" ? floorAt(hovered) : null;
  // Dar ekranda danışman ile yan panel yan yana sığmaz; danışman öne geçer.
  const openPanel = chat.isOpen && isMedium ? null : panel;
  const panelFloor = scene === "street" ? lobby : currentFloor;
  const hasPanel = isPassportOpen || isFavoritesOpen || desk !== null || (openPanel !== null && openPanel !== "guide" && panelFloor !== null);
  const isModel = scene === "model";
  const insets = INSETS[isNarrow ? "narrow" : "wide"][isModel ? (hasPanel ? "modelPanel" : "model") : hasPanel ? "panel" : scene === "hero" ? "hero" : "inside"];

  const isInside = scene === "inside" && phase === "inside";
  const canTouch = currentFloor !== null && (isInside || (isModel && openLevel === level)) && room === null;
  const themeLabel = currentFloor?.isRoof ? ROOF_THEME.hotspot : currentFloor ? THEMES[currentFloor.theme].hotspot : "";
  const spotLabel = !canTouch || hotspot === null ? "" : hotspot === "tema" ? themeLabel : hotspot === "surpriz" ? "Sürpriz Kitap · Paketi Seç" : hotspot === "rehber" ? "Kat Rehberi · Kat Seç" : "Kütüphane Merdiveni · Kaydır";
  const experience = { onOpen: openDesk, onStamp: stamp, play: sound.effect, onClose: () => setPanel(null) };
  const enterHere = () => enter(isModel ? level! : 1);
  const tab: Tab | null = scene === "street" ? "giris" : isModel ? (level === roofLevel ? "cati" : "katlar") : null;
  const isPointing = hoveredFloor !== null || spotLabel !== "" || shelfBook !== null;
  const hasBookTag = shelfBook !== null && desk === null && !isSearchOpen;

  return (
    <div ref={root} role="region" aria-label="3D kütüphane kulesi" data-gorunum={scene} data-iceride={scene !== "hero"} data-danisman={chat.isOpen} data-evre={phase} data-kesit={openLevel ?? "kapali"} data-yuruyor={isWalking} data-masa={desk !== null} onKeyDown={onKeyDown} className="kule fixed inset-0 z-55 overflow-hidden">
      <div data-hazir={isReady} data-oda={room !== null} className={isPointing ? "kule-sahne cursor-pointer" : "kule-sahne cursor-grab active:cursor-grabbing"}>
        {isSupported && (
          <SceneBoundary onError={stopTower}>
            <Stage
              brand={SITE.name}
              contents={contents}
              studio={studio}
              hovered={isMoving ? null : hovered}
              selected={null}
              place={place}
              insets={insets}
              reducedMotion={reducedMotion}
              tag={tag}
              veil={veil}
              onHover={setHovered}
              onSelect={openModel}
              controlsRef={controlsRef}
              label={label}
              bookLabel={bookLabel}
              shelf={shelf}
              inside={{
                onHotspot: setHotspot, onActivate: activate, onZone: setZone,
                onStep: (surface) => sound.effect(STEP_SOUND[surface]), onWalked: () => setHintOpen(false),
                onBook: setBookId,
                onBookOpen: (id) => {
                  const book = shelf?.books.find((item) => item.id === id);
                  if (book) openDesk({ ...book, level });
                },
                onOpen: (next) => {
                  if (next === null && openLevel !== null && room === null) sound.effect("cutClose");
                  setOpenLevel(next);
                },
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
      <div aria-hidden className={scene === "hero" ? "kule-golge pointer-events-none absolute inset-0" : "kule-golge pointer-events-none absolute inset-0 opacity-45"} />
      <div ref={label} aria-hidden data-acik={spotLabel !== ""} className="kule-nesne"><span className="kule-cam">{spotLabel}{isWalking && <kbd className="pointer-coarse:hidden">E</kbd>}</span></div>
      <BookTag ref={bookLabel} book={hasBookTag ? shelfBook : null} />
      <p aria-live="polite" className="sr-only">{target && shelfBook?.id === target.id ? `${shelfBook.title}, kat ${target.level} rafında gösteriliyor.` : ""}</p>
      <FloorCard ref={tag} floor={hoveredFloor} />

      {isModel && currentFloor && plan && (
        <RoomPins key={currentFloor.level} floor={currentFloor} rooms={plan.rooms} isShown={openLevel === level && room === null} studio={studio} controlsRef={controlsRef} onHover={() => sound.effect("tick")} onOpen={openRoom} />
      )}
      {room === null && (
        <div className="kule-arayuz pointer-events-none absolute inset-0 flex flex-col justify-between *:pointer-events-auto">
          <TopBar
            floor={currentFloor} tab={tab} hasRoof={roofLevel !== null} disabled={isMoving} onTab={goToTab}
            enterRef={enterButton} onEnter={isNarrow || scene === "inside" || (chat.isOpen && isCompact) ? null : enterHere}
            dropdown={scene === "hero" ? null : <FloorDropdown floors={floors} current={scene === "street" ? "giris" : level} disabled={isMoving} onHover={setHovered} onSelect={goToFloor} />}
            icons={<IconControls onSearch={openSearch} favoriteCount={favorites.length} isFavoritesOpen={isFavoritesOpen} onFavorites={() => openLibrary(isFavoritesOpen ? null : "favoriler")} stampCount={passport.stamps.length} isPassportOpen={isPassportOpen} onPassport={() => openLibrary(isPassportOpen ? null : "pasaport")} cartCount={cartCount} isSignedIn={isSignedIn} isSoundOn={sound.isOn} onToggleSound={sound.toggle} onClassic={() => { address.clear(); saveMode("klasik"); }} />}
          />

          {scene === "inside" && currentFloor ? (
            <InteriorHud floor={currentFloor} view={view} zone={zone} isWalking={isWalking} panel={openPanel} isMoving={isMoving} onView={(next) => { setPanel(null); setTarget(null); setView(next); }} onWalk={walk} onHelp={() => setHintOpen(!isHintOpen)} onPanel={setPanel} onExperience={openExperience} onLeave={leave} />
          ) : isModel && currentFloor ? (
            <ModelHud floor={currentFloor} isStill={reducedMotion} enterRef={isNarrow ? enterButton : null} isQuiet={chat.isOpen || hasPanel} onEnter={enterHere} onBooks={() => setPanel("books")} onExperience={openExperience} onLeave={leave} />
          ) : scene === "street" ? (
            <ArrivalDock stop={stop} lobby={lobby} isStill={reducedMotion} isShown={phase === "street"} studio={studio} controlsRef={controlsRef} enterRef={isNarrow ? enterButton : null} onStop={(next) => { sound.effect("latch"); setPanel(null); setStop(next); }} onBooks={() => setPanel("books")} onEnter={enterHere} onLeave={leave} />
          ) : (
            <div className="kule-belir kule-karsilama pointer-events-none! flex flex-col gap-5 *:pointer-events-auto">
              <div className="pointer-events-none! flex flex-col gap-5 *:pointer-events-auto md:flex-row md:items-end md:justify-between">
                <div className="pointer-events-none! *:pointer-events-auto">
                  <h2 className="pointer-events-none! max-w-[11ch] text-[clamp(2.7rem,6vw,5.4rem)] leading-[0.94] font-medium tracking-[-0.022em]">Bir kat seç ve içeri süzül</h2>
                  <p className="kule-yazi pointer-events-none! mt-3.5 text-[0.98rem] text-[#dcdcdc]">
                    <span className="pointer-coarse:hidden">Sürükleyerek kuleyi döndür, kaydırarak yakınlaş</span>
                    <span className="hidden pointer-coarse:inline">Sürükleyerek kuleyi döndür, iki parmakla yakınlaş</span>
                  </p>
                </div>
                <FloorSelector floors={floors} hovered={hovered} onHover={setHovered} onSelect={openModel} />
              </div>
              <div className="flex items-center justify-center gap-2 max-md:justify-between">
                {isNarrow && <button ref={enterButton} type="button" onClick={enterHere} className="kule-eylem min-h-12! shrink-0 px-5!">İçeri Gir<ArrowRight aria-hidden className="size-4.5" /></button>}
                <TimeSlider isStill={reducedMotion} />
              </div>
            </div>
          )}
        </div>
      )}

      {room === null && panelFloor && openPanel === "books" && <FloorPanel floor={panelFloor} floorCount={floors.length} shelf={shelf?.level === panelFloor.level ? shelf.books : null} onSelect={scene === "street" ? undefined : (next) => goToFloor(next)} onClose={() => setPanel(null)} />}
      {currentFloor && openPanel === "guide" && <FloorGuide floors={floors} current={currentFloor.level} onGo={goToFloor} onHover={setHovered} onClose={() => setPanel(null)} />}
      {scene === "inside" && plan && isWalking && (
        <>
          <p data-acik={isHintOpen && isInside && !hasPanel} className="kule-ipuclari kule-cam">
            <span className="pointer-coarse:hidden">WASD: Yürü · Tıkla: İlerle · Sürükle: Bak · E / Tık: İncele</span>
            <span className="hidden pointer-coarse:inline">Kol: Yürü · Zemine dokun: İlerle · Sürükle: Bak</span>
          </p>
          {isInside && !(isNarrow && hasPanel) && <Joystick controlsRef={controlsRef} />}
          {!hasPanel && <Minimap plan={plan} controlsRef={controlsRef} />}
        </>
      )}
      {currentFloor && openPanel === "tema" && <ThemeExperience key={currentFloor.level} theme={currentFloor.theme} {...experience} />}
      {currentFloor && openPanel === "surpriz" && <BlindDate key={currentFloor.level} level={currentFloor.level} {...experience} />}
      {isPassportOpen && <LibraryPassport onFavorites={() => openLibrary("favoriler")} onClose={() => openLibrary(null)} onOpen={openDesk} />}
      {isFavoritesOpen && <FavoritesPanel onPassport={() => openLibrary("pasaport")} onShow={showOnShelf} onOpen={openDesk} onToggle={() => sound.effect("favorite")} onClose={() => openLibrary(null)} />}
      {desk && <ReadingDeskDrawer key={desk} slug={desk} seed={deskSeed?.slug === desk ? deskSeed : null} onBook={openDesk} onShow={showOnShelf} onFavorite={noteFavorite} onClose={closeDesk} />}
      {isSearchOpen && <QuickSearch onShow={showOnShelf} onInspect={(book) => { setSearchOpen(false); openDesk(book); }} onClose={() => setSearchOpen(false)} />}
      {room !== null && currentFloor && plan && (
        <RoomModal360 floor={currentFloor} rooms={plan.rooms} index={room} studio={studio} controlsRef={controlsRef} onRoom={openRoom} onWalk={walkInRoom} onBooks={() => { closeRoom(); setPanel("books"); }} onClose={closeRoomToPin} />
      )}
      <div ref={veil} aria-hidden className="kule-ortu absolute inset-0" />
    </div>
  );
}
