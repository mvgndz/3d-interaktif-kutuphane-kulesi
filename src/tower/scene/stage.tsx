"use client";

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from "react";
import { ACESFilmicToneMapping, type PerspectiveCamera } from "three";
import type { ViewInsets } from "../controls/pose";
import type { FloorContent } from "./interior/floor-interior";
import type { Phase, Place } from "./journey";
import { EXPOSURE } from "./palette";
import { FrameMonitor, QUALITY_TIERS } from "./quality";
import { TowerWorld, type AmbienceListener } from "./tower-world";

export type StageProps = {
  brand: string;
  contents: readonly FloorContent[];
  hovered: number | null;
  selected: number | null;
  place: Place;
  insets: ViewInsets;
  reducedMotion: boolean;
  tag: RefObject<HTMLDivElement | null>;
  veil: RefObject<HTMLDivElement | null>;
  onHover: (level: number | null) => void;
  onSelect: (level: number) => void;
  onConsole: () => void;
  onPhase: (phase: Phase) => void;
  onAmbience: AmbienceListener;
  onReady: () => void;
  onLost: () => void;
};

function Tower(props: StageProps & { samples: number | null; onSlow: () => void }) {
  const { brand, contents, hovered, selected, place, insets, reducedMotion, tag, veil, samples, onHover, onSelect, onConsole, onReady, onLost, onSlow } = props;
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);
  const world = useMemo(() => new TowerWorld(camera, brand, contents), [camera, brand, contents]);
  const monitor = useRef(new FrameMonitor());
  const frames = useRef(0);
  const reportLost = useEffectEvent(onLost);
  const reportPhase = useEffectEvent(props.onPhase);
  const reportAmbience = useEffectEvent(props.onAmbience);

  useEffect(() => world.mount(scene, gl), [world, scene, gl]);
  useEffect(() => world.input.attach(gl.domElement), [world, gl]);
  useEffect(() => world.setReducedMotion(reducedMotion), [world, reducedMotion]);
  useEffect(() => world.setSamples(samples), [world, samples]);
  useEffect(() => world.setViewport(size.width, size.height, dpr, insets), [world, size, dpr, insets]);
  useEffect(() => world.setHighlight({ hovered, selected }), [world, hovered, selected]);
  useEffect(() => world.go(place), [world, place]);
  useEffect(() => {
    world.setOverlay(tag.current, veil.current);
    return () => world.setOverlay(null, null);
  }, [world, tag, veil]);
  useEffect(() => world.listen(reportPhase, reportAmbience), [world]);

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
      <primitive
        object={world.consoleHit}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          if (event.delta <= 6) onConsole();
        }}
      />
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
  return (
    <Canvas
      dpr={[Math.min(1, quality.maxDpr), quality.maxDpr]}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false, toneMapping: ACESFilmicToneMapping, toneMappingExposure: EXPOSURE }}
      camera={{ fov: 35, near: 1, far: 2600 }}
      aria-hidden
      className="touch-none"
    >
      <Tower {...props} samples={quality.effects ? quality.multisampling : null} onSlow={() => setTier((current) => Math.min(current + 1, QUALITY_TIERS.length - 1))} />
      {quality.effects && (
        <EffectComposer multisampling={quality.multisampling}>
          <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} intensity={0.85} radius={0.72} levels={7} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette offset={0.24} darkness={0.52} />
          <Noise premultiply blendFunction={BlendFunction.SCREEN} opacity={0.055} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
