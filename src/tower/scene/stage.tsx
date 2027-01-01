"use client";

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode, type BloomEffect } from "postprocessing";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from "react";
import { ACESFilmicToneMapping, type PerspectiveCamera } from "three";
import type { ShelfBook } from "../adapters/shelf-logic";
import type { ViewInsets } from "../controls/pose";
import type { FloorContent } from "./interior/floor-interior";
import type { SnapshotStudio } from "../snapshots/studio";
import type { Phase, Place } from "./journey";
import type { StopId } from "./street";
import { EXPOSURE } from "./palette";
import { FrameMonitor, QUALITY_TIERS } from "./quality";
import { Gauge } from "./gauge";
import type { HotspotId } from "./interior/plan";
import type { Point } from "./interior/colliders";
import { TowerWorld, type AmbienceListener, type InsideListener } from "./tower-world";

/** Katın rafı: kitaplar ve raf plakalarında yazan bölümler. */
export type Shelf = { level: number; books: readonly ShelfBook[]; plaques: readonly string[] };

/** Arayüzden sahneye verilen komutlar. */
export type TowerControls = {
  setPins: (elements: readonly (HTMLElement | null)[]) => void;
  setCompass: (element: HTMLElement | null) => void;
  lightStop: (stop: StopId | null) => void;
  requestRoomShot: (level: number, index: number) => void;
  requestStopShots: () => void;
  openRoom: (level: number, index: number) => void;
  /** `isWalking`: aynı gözden yürümeye geçilir. */
  closeRoom: (isWalking: boolean) => void;
  turn: (heading: number, pitch: number) => void;
  walkTo: (point: Point) => void; visit: (id: HotspotId) => void; interact: () => void; steer: (forward: number, side: number, isRunning: boolean) => void; setRadar: (player: SVGGElement | null) => void; };

export type StageProps = {
  brand: string;
  contents: readonly FloorContent[];
  studio: SnapshotStudio;
  hovered: number | null;
  selected: number | null;
  place: Place;
  insets: ViewInsets;
  reducedMotion: boolean;
  tag: RefObject<HTMLDivElement | null>;
  veil: RefObject<HTMLDivElement | null>;
  onHover: (level: number | null) => void;
  onSelect: (level: number) => void;
  controlsRef: RefObject<TowerControls | null>;
  label: RefObject<HTMLDivElement | null>;
  /** Öne çekilen kitabın etiketi. */
  bookLabel: RefObject<HTMLDivElement | null>;
  /** Bulunulan katın gerçek kitapları; sunucudan gelene dek null. */
  shelf: Shelf | null;
  inside: InsideListener;
  onPhase: (phase: Phase) => void;
  onAmbience: AmbienceListener;
  onReady: () => void;
  onLost: () => void;
};

function Tower(props: StageProps & { samples: number | null; bloomRef: RefObject<BloomEffect | null>; onSlow: () => void }) {
  const { brand, contents, studio, hovered, selected, place, insets, reducedMotion, tag, veil, samples, bloomRef, controlsRef, label, bookLabel, shelf, onHover, onSelect, onReady, onLost, onSlow } = props;
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);
  const world = useMemo(() => new TowerWorld(camera, brand, contents, studio), [camera, brand, contents, studio]);
  const monitor = useRef(new FrameMonitor());
  const frames = useRef(0);
  const reportLost = useEffectEvent(onLost);
  const reportPhase = useEffectEvent(props.onPhase);
  const reportAmbience = useEffectEvent(props.onAmbience);
  const report = useEffectEvent(<Name extends keyof InsideListener>(name: Name, ...args: Parameters<InsideListener[Name]>) => (props.inside[name] as (...values: typeof args) => void)(...args));

  useEffect(() => world.mount(scene, gl), [world, scene, gl]);
  useEffect(() => world.input.attach(gl.domElement), [world, gl]);
  useEffect(() => world.setReducedMotion(reducedMotion), [world, reducedMotion]);
  useEffect(() => world.setSamples(samples), [world, samples]);
  useEffect(() => world.setViewport(size, dpr, insets), [world, size, dpr, insets]);
  useEffect(() => world.setHighlight({ hovered, selected }), [world, hovered, selected]);
  useEffect(() => { if (shelf) world.bookcase.setShelf(shelf.level, shelf.books, shelf.plaques); }, [world, shelf]);
  useEffect(() => {
    world.bookcase.setLabel(bookLabel.current);
    return () => world.bookcase.setLabel(null);
  }, [world, bookLabel]);
  useEffect(() => world.go(place), [world, place]);
  useEffect(() => {
    world.setOverlay(tag.current, veil.current);
    return () => world.setOverlay(null, null);
  }, [world, tag, veil]);
  useEffect(() => world.listen(reportPhase, reportAmbience), [world]);
  useEffect(() => world.listenInside({
    onHotspot: (id) => report("onHotspot", id), onActivate: (id) => report("onActivate", id), onZone: (zone) => report("onZone", zone),
    onStep: (surface) => report("onStep", surface), onWalked: () => report("onWalked"), onOpen: (level) => report("onOpen", level),
    onBook: (id) => report("onBook", id), onBookOpen: (id) => report("onBookOpen", id),
  }), [world]);
  useEffect(() => {
    world.setInsideOverlay(label.current);
    controlsRef.current = {
      setPins: (elements) => world.setPins(elements), setCompass: (element) => world.viewer.setCompass(element), lightStop: (stop) => world.lightStop(stop),
      requestRoomShot: (level, index) => world.requestRoomShot(level, index), requestStopShots: () => world.requestStopShots(),
      openRoom: (level, index) => world.openRoom(level, index), closeRoom: (isWalking) => world.closeRoom(isWalking), turn: (heading, pitch) => world.viewer.rig.nudge(heading, pitch),
      walkTo: (point) => world.walkTo(point), visit: (id) => world.visit(id), interact: () => world.interact(), setRadar: (player) => world.setRadar(player),
      steer: (forward, side, isRunning) => Object.assign(world.walkInput, { forward, side, isRunning }),
    };
    return () => { controlsRef.current = null; };
  }, [world, controlsRef, label]);
  useEffect(() => {
    const canvas = gl.domElement;
    const move = ({ clientX, clientY }: MouseEvent) => {
      const box = canvas.getBoundingClientRect();
      world.point({ x: ((clientX - box.left) / box.width) * 2 - 1, y: 1 - ((clientY - box.top) / box.height) * 2 });
    };
    const hover = (event: PointerEvent) => { if (event.pointerType !== "touch") move(event); };
    const out = () => world.point(null);
    const click = (event: MouseEvent) => {
      move(event);
      world.click();
      if ((event as PointerEvent).pointerType === "touch") world.point(null);
    };
    canvas.addEventListener("pointermove", hover);
    canvas.addEventListener("pointerleave", out);
    canvas.addEventListener("click", click);
    return () => {
      canvas.removeEventListener("pointermove", hover);
      canvas.removeEventListener("pointerleave", out);
      canvas.removeEventListener("click", click);
    };
  }, [world, gl]);

  useEffect(() => {
    const canvas = gl.domElement;
    const lost = (event: Event) => {
      event.preventDefault();
      reportLost();
    };
    canvas.addEventListener("webglcontextlost", lost);
    return () => canvas.removeEventListener("webglcontextlost", lost);
  }, [gl]);

  useFrame((_, delta) => {
    world.update(delta);
    // Gündüz göğü parlamaz: eşik saatle birlikte kayar, yalnızca ışık kaynakları hale verir.
    if (bloomRef.current) bloomRef.current.luminanceMaterial.threshold = world.bloomThreshold;
    frames.current += 1;
    // İlk karelerde gölgelendiriciler derlenir; perde ondan sonra açılır.
    if (frames.current === 3) onReady();
    if (monitor.current.sample(delta)) onSlow();
  });

  const isOutside = place.level === null;
  const point = (event: ThreeEvent<PointerEvent>, level: number) => {
    event.stopPropagation();
    if (!isOutside || world.input.isDragging || event.pointerType === "touch") return;
    world.setPointer(event.point);
    onHover(level);
  };

  return (
    <>
      <primitive object={world.group} />
      {world.tower.hitAreas.map((mesh, index) => (
        <primitive
          key={mesh.uuid}
          object={mesh}
          onPointerMove={(event: ThreeEvent<PointerEvent>) => point(event, index + 1)}
          onPointerOut={() => {
            world.setPointer(null);
            onHover(null);
          }}
          onClick={(event: ThreeEvent<MouseEvent>) => {
            event.stopPropagation();
            if (isOutside && event.delta <= 6) onSelect(index + 1);
          }}
        />
      ))}
    </>
  );
}

/** 3D tuval. Yalnızca tarayıcıda, kule görünümü açıkken yüklenir. */
export default function Stage(props: StageProps) {
  const [tier, setTier] = useState(0);
  const quality = QUALITY_TIERS[tier]!;
  const bloom = useRef<BloomEffect | null>(null);
  return (
    <Canvas
      dpr={[Math.min(1, quality.maxDpr), quality.maxDpr]}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false, toneMapping: ACESFilmicToneMapping, toneMappingExposure: EXPOSURE }}
      camera={{ fov: 35, near: 1, far: 2600 }}
      aria-hidden
      className="touch-none"
    >
      <Gauge />
      <Tower {...props} bloomRef={bloom} samples={quality.effects ? quality.multisampling : null} onSlow={() => setTier((current) => Math.min(current + 1, QUALITY_TIERS.length - 1))} />
      {quality.effects && (
        <EffectComposer multisampling={quality.multisampling}>
          <Bloom ref={bloom} mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} intensity={0.85} radius={0.72} levels={7} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette offset={0.24} darkness={0.52} />
          <Noise premultiply blendFunction={BlendFunction.SCREEN} opacity={0.055} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
