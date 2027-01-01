import { Vector3 } from "three";

/** Ölçüler metredir; kule merkezdedir, giriş +Z yönüne bakar. */
export const PODIUM_HEIGHT = 1.8;
export const FLOOR_HEIGHT = 7.4;
export const SLAB_THICKNESS = 0.62;
export const BAYS = 42;
/** Asma kat galerisinin kat tabanından yüksekliği. */
export const GALLERY_HEIGHT = 3.62;
/** Raf aralığı ve derinliği; dış görünüş ile iç mekân aynı rafı çizer. */
export const SHELF_PITCH = 0.52;
export const SHELF_DEPTH = 0.36;
export const SHELF_BAYS = 24;
/** Kat kesitinin geçtiği yükseklik: altıncı raf tahtasının hemen üstü; raflar tahtada biter, içi görünmez. */
export const SECTION_HEIGHT = 6 * SHELF_PITCH + 0.022;
export const CROWN_HEIGHT = 8.6;
export const ENTRANCE_ANGLE = Math.PI / 2;

const BASE_RADIUS = 9.1;
const TOTAL_TWIST = 1.25;

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export type TowerProfile = {
  floorCount: number;
  /** Son katın tavanı, teras döşemesi. */
  roofY: number;
  topY: number;
  floorY: (level: number) => number;
  /** Cephe çizgisi: yuvarlatılmış üç kollu plan, yükseldikçe daralır ve döner. */
  radius: (theta: number, y: number) => number;
  /** Bu yükseklikteki dönüş (radyan). Dikmeler ve cam paneller bunu izler. */
  twist: (y: number) => number;
  /** Salon kolunun baktığı yön; kule döndükçe her katta değişir. */
  lobeAngle: (y: number) => number;
  /** Merkezdeki kitaplık duvarının yarıçapı; kat boyunca düzdür, kitaplar eğilmez. */
  coreRadius: (level: number) => number;
  point: (theta: number, y: number, scale: number, offset: number, out: Vector3) => Vector3;
};

export function createProfile(floorCount: number): TowerProfile {
  const roofY = PODIUM_HEIGHT + floorCount * FLOOR_HEIGHT;
  const topY = roofY + CROWN_HEIGHT;
  const rise = (y: number) => clamp01((y - PODIUM_HEIGHT) / (topY - PODIUM_HEIGHT));

  const twist = (y: number) => smooth(rise(y)) * TOTAL_TWIST;
  const belly = (y: number) => BASE_RADIUS * (1 - 0.2 * rise(y) ** 1.6 + 0.045 * Math.sin(Math.PI * rise(y)));
  const floorY = (level: number) => PODIUM_HEIGHT + (level - 1) * FLOOR_HEIGHT;

  const radius = (theta: number, y: number) => {
    const phi = theta - ENTRANCE_ANGLE - twist(y);
    return belly(y) * (1 + 0.13 * Math.cos(3 * phi) - 0.022 * Math.cos(6 * phi));
  };

  return {
    floorCount,
    roofY,
    topY,
    floorY,
    radius,
    twist,
    lobeAngle: (y) => ENTRANCE_ANGLE + twist(y),
    coreRadius: (level) => belly(floorY(level) + FLOOR_HEIGHT / 2) * 0.45,
    point: (theta, y, scale, offset, out) => {
      const r = radius(theta, y) * scale + offset;
      return out.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
    },
  };
}
