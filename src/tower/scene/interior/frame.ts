import { FLOOR_HEIGHT, SHELF_DEPTH, SLAB_THICKNESS, type TowerProfile } from "../tower/profile";
import type { Point } from "./colliders";
import type { FloorDesign } from "./design";

export const deg = (value: number) => (value * Math.PI) / 180;

/**
 * Katın yerel kutup çerçevesi. Kule üç kolludur ve yükseldikçe döner; mobilya dünya açısıyla değil,
 * salonun baktığı kola göre (phi = 0) yerleştirilir. Kollar: 0 salon, 120 galeri, 240 loca.
 */
export type FloorFrame = {
  level: number;
  /** Döşeme üst kotu ve net yükseklik. */
  y: number;
  height: number;
  /** Kitaplığın önü: yürünebilir halkanın iç sınırı. */
  inner: number;
  core: number;
  /** Cam ile yürüyen arasındaki sınır; cam yukarı doğru yattığı için baş hizasına kadarki en dar yer alınır. */
  outer: (theta: number) => number;
  /** Bu açıda tavana kadar düz inebilen en geniş yarıçap (perde rayı). */
  plumb: (theta: number) => number;
  theta: (phi: number) => number;
  at: (phi: number, radius: number) => Point;
  /** Kolun ucundaki net yarıçap. */
  tip: number;
  waist: number;
};

const HEAD_HEIGHT = 2.1;
const GLASS_MARGIN = 0.32;

export function createFrame(profile: TowerProfile, level: number, design: FloorDesign): FloorFrame {
  const y = profile.floorY(level);
  const height = FLOOR_HEIGHT - SLAB_THICKNESS;
  const core = profile.coreRadius(level);
  const axis = profile.lobeAngle(y + HEAD_HEIGHT / 2);
  const narrowest = (theta: number, top: number) => {
    let least = Infinity;
    for (let i = 0; i <= 6; i += 1) least = Math.min(least, profile.radius(theta, y + (top * i) / 6));
    return least;
  };
  const theta = (phi: number) => axis + design.hand * phi;
  const outer = (angle: number) => narrowest(angle, HEAD_HEIGHT) - GLASS_MARGIN;
  return {
    level, y, height, core, theta, outer,
    inner: core + SHELF_DEPTH + 0.05,
    plumb: (angle) => narrowest(angle, height) - 0.24,
    at: (phi, radius) => ({ x: Math.cos(theta(phi)) * radius, z: Math.sin(theta(phi)) * radius }),
    tip: outer(theta(0)),
    waist: outer(theta(deg(60))),
  };
}
