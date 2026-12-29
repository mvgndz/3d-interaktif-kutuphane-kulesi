"use client";

import { BookOpen, Coffee, Feather, Fingerprint, Flame, Gift, Globe2, Layers, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, type MouseEvent, type RefObject } from "react";
import type { Collider } from "../scene/interior/colliders";
import { createFloorPlan, type FloorPlan } from "../scene/interior/plan";
import type { TowerControls } from "../scene/stage";
import { createProfile } from "../scene/tower/profile";
import type { ThemeId } from "../themes/registry";

const THEME_ICONS: Record<ThemeId, LucideIcon> = { philosophy: Feather, mystery: Fingerprint, literature: BookOpen, history_science_art: Globe2 };
const VIEW = 10.4;

const arcPath = (inner: number, outer: number, from: number, to: number, x = 0, z = 0) => {
  const at = (radius: number, angle: number) => `${(x + Math.cos(angle) * radius).toFixed(2)} ${(z + Math.sin(angle) * radius).toFixed(2)}`;
  const large = to - from > Math.PI ? 1 : 0;
  return `M${at(inner, from)}A${inner} ${inner} 0 ${large} 1 ${at(inner, to)}L${at(outer, to)}A${outer} ${outer} 0 ${large} 0 ${at(outer, from)}Z`;
};

function Obstacle({ item }: { item: Collider }) {
  if (item.shape === "circle") return <circle cx={item.x} cy={item.z} r={item.radius} />;
  if (item.shape === "arc") return <path d={arcPath(item.inner, item.outer, item.from, item.to, item.x, item.z)} />;
  return <rect x={-item.halfWidth} y={-item.halfDepth} width={item.halfWidth * 2} height={item.halfDepth * 2} transform={`translate(${item.x} ${item.z}) rotate(${(-item.rotation * 180) / Math.PI})`} />;
}

const outline = ({ frame }: FloorPlan) => `M${Array.from({ length: 96 }, (_, i) => { const theta = (i / 96) * Math.PI * 2; const radius = frame.outer(theta) + 0.3; return `${(Math.cos(theta) * radius).toFixed(2)} ${(Math.sin(theta) * radius).toFixed(2)}`; }).join("L")}Z`;

type Props = { floorCount: number; level: number; theme: ThemeId; controlsRef: RefObject<TowerControls | null> };

/** Dairesel radar: gerçek kat planı, oyuncu ve bakış konisi. Tıklanan yere yürünür. */
export function Minimap({ floorCount, level, theme, controlsRef }: Props) {
  const plan = useMemo(() => createFloorPlan(createProfile(floorCount), level, theme), [floorCount, level, theme]);
  const player = useRef<SVGGElement>(null);
  const world = useRef<SVGGElement>(null);
  useEffect(() => {
    const target = controlsRef.current;
    target?.setRadar(player.current);
    return () => target?.setRadar(null);
  }, [controlsRef, plan]);

  // Salon kolu her katta yukarıyı gösterir.
  const turn = -90 - (plan.frame.theta(0) * 180) / Math.PI;
  const go = (event: MouseEvent) => {
    const matrix = world.current?.getScreenCTM();
    if (!matrix) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    controlsRef.current?.walkTo({ x, z: y });
  };
  const { fire, bar, console, parcels } = plan.furniture;
  const nook = plan.hotspots.find(({ id }) => id === "tema")!.position;
  const middle = (bar.from + bar.to) / 2;
  const marks: [LucideIcon, { x: number; z: number }, string?][] = [
    [Flame, fire], [THEME_ICONS[theme], nook, "tema"], [Gift, parcels, "tema"], [Layers, console], [Coffee, { x: Math.cos(middle) * (bar.inner + 0.3), z: Math.sin(middle) * (bar.inner + 0.3) }],
  ];
  return (
    // Fareyle tıklama kısayoldur; aynı yerlere sabit bakışlar ve deneyim düğmeleriyle klavyeden de gidilir.
    <div className="kule-radar" onClick={go}>
      <svg role="img" aria-label="Kat planı: tıkladığınız yere yürürsünüz" viewBox={`${-VIEW} ${-VIEW} ${VIEW * 2} ${VIEW * 2}`}>
        <defs><radialGradient id="kule-koni" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="4.6"><stop offset="0" stopColor="#ffdf9f" stopOpacity="0.75" /><stop offset="1" stopColor="#ffdf9f" stopOpacity="0" /></radialGradient></defs>
        <g ref={world} transform={`rotate(${turn})`}>
          <path d={outline(plan)} className="kule-radar-zemin" />
          <path d={arcPath(plan.frame.core, plan.frame.inner, 0, Math.PI * 1.9999)} className="kule-radar-cekirdek" />
          {plan.shelfBays.map((bay) => <path key={bay.theta} d={arcPath(plan.frame.inner - 0.42, plan.frame.inner, bay.theta - 0.115, bay.theta + 0.115)} className="kule-radar-raf" />)}
          <g className="kule-radar-esya">{plan.colliders.map((item) => <Obstacle key={item.id} item={item} />)}</g>
          {marks.map(([Icon, { x, z }, kind], i) => (
            <g key={i} transform={`translate(${x} ${z}) rotate(${-turn})`} className={kind ? "kule-radar-tema" : "kule-radar-simge"}>
              <circle r="0.98" /><Icon x="-0.6" y="-0.6" width="1.2" height="1.2" strokeWidth={2.4} aria-hidden />
            </g>
          ))}
          <g ref={player}>
            <path d="M0 0L3.98 -2.3A4.6 4.6 0 0 1 3.98 2.3Z" fill="url(#kule-koni)" />
            <circle r="0.42" className="kule-radar-okur" />
          </g>
        </g>
      </svg>
    </div>
  );
}
