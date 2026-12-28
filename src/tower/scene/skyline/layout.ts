import type { Random } from "../random";

/** Şehir ızgarası. Zemin gölgelendiricisi sokakları aynı değerlerle çizer; binalar yola taşmaz. */
export const BLOCK = 44;
export const STREET = 11;
export const AVENUE_EVERY = 3;
export const CITY_ANGLE = 0.31;
export const PLAZA_RADIUS = 46;

/** Kameranın dolaşabildiği halka; buradaki yapılar bakışın altında kalır. */
const LOW_RISE_RADIUS = 172;
const CITY_RADIUS = 940;

export const BRIDGE = { from: { x: -113, z: -491 }, to: { x: 72, z: -509 }, deck: 21, pylon: 66 } as const;

export type Building = { x: number; z: number; width: number; depth: number; height: number; base: number; seed: number; windows: boolean };

const distanceToBridgeAxis = (x: number, z: number) => {
  const [dx, dz] = [BRIDGE.to.x - BRIDGE.from.x, BRIDGE.to.z - BRIDGE.from.z];
  const length = Math.hypot(dx, dz);
  const along = ((x - BRIDGE.from.x) * dx + (z - BRIDGE.from.z) * dz) / length;
  const across = Math.abs((x - BRIDGE.from.x) * -dz + (z - BRIDGE.from.z) * dx) / length;
  return { along: along / length, across };
};

/** Köprünün altındaki su: ayaklar arasındaki geniş koridor. */
const isWater = (x: number, z: number) => {
  const { along } = distanceToBridgeAxis(x, z);
  return along > 0.05 && along < 0.95 && z < -230;
};

/** Köprünün önündeki mahalle alçaktır; halatların ışığı kuleden görünür. */
const isBridgeView = (x: number, z: number) => {
  const angle = Math.atan2(x, -z);
  return z < 0 && angle > -0.3 && angle < 0.36;
};

function heightAt(x: number, z: number, radius: number, random: Random): number {
  if (radius < LOW_RISE_RADIUS) return Math.min(9, (radius - 30) * 0.19) * random.range(0.55, 1);
  if (radius < 400) {
    const tall = random.next() ** 2.1;
    const grown = 13 + tall * 60 * Math.min(1, (radius - 120) / 130);
    return isBridgeView(x, z) ? Math.min(grown, 7 + random.next() * 9) : grown;
  }
  return 22 + random.next() ** 2.4 * 108;
}

/** Boğazın karşı yakası: yapılar yamaca oturur. */
const hillAt = (x: number, z: number, radius: number) =>
  radius < 480 ? 0 : 34 * Math.min(1, (radius - 480) / 240) * (0.55 + 0.45 * Math.sin(x * 0.011 + 1.4) * Math.cos(z * 0.009));

export function layoutCity(random: Random): Building[] {
  const buildings: Building[] = [];
  const [cos, sin] = [Math.cos(CITY_ANGLE), Math.sin(CITY_ANGLE)];
  const reach = Math.ceil(CITY_RADIUS / BLOCK);
  const lot = BLOCK - STREET - 3;
  for (let gx = -reach; gx < reach; gx += 1) {
    for (let gz = -reach; gz < reach; gz += 1) {
      const [px, pz] = [(gx + 0.5) * BLOCK, (gz + 0.5) * BLOCK];
      const centre = Math.hypot(px, pz);
      if (centre > CITY_RADIUS || centre < PLAZA_RADIUS) continue;
      const split = centre > 420 ? 1 : random.chance(0.5) ? 2 : random.chance(0.4) ? 1 : 3;
      for (let i = 0; i < split; i += 1) {
        for (let j = 0; j < (split === 3 ? 2 : split); j += 1) {
          const [w, d] = [lot / split, lot / (split === 3 ? 2 : split)];
          const [lx, lz] = [px - lot / 2 + w * (i + 0.5), pz - lot / 2 + d * (j + 0.5)];
          const [x, z] = [cos * lx - sin * lz, sin * lx + cos * lz];
          const radius = Math.hypot(x, z);
          if (radius < PLAZA_RADIUS + 19 || isWater(x, z) || random.chance(0.07)) continue;
          const height = heightAt(x, z, radius, random);
          const base = hillAt(x, z, radius);
          const seed = random.next();
          const [width, depth] = [w * random.range(0.72, 0.96), d * random.range(0.72, 0.96)];
          const isStepped = height > 26 && random.chance(0.55);
          const lower = isStepped ? height * random.range(0.55, 0.8) : height;
          buildings.push({ x, z, width, depth, height: lower + base, base, seed, windows: true });
          if (isStepped) buildings.push({ x, z, width: width * random.range(0.55, 0.8), depth: depth * random.range(0.55, 0.8), height: height + base, base, seed: (seed + 0.37) % 1, windows: true });
          // Çatı ekipmanı ve asansör kulesi: düz kutu siluetini kırar.
          if (radius < 420) buildings.push({ x: x + random.range(-0.2, 0.2) * width, z: z + random.range(-0.2, 0.2) * depth, width: random.range(2, 4.5), depth: random.range(2, 4.5), height: height + base + random.range(0.9, 2.6), base, seed, windows: false });
          if (height > 62 && random.chance(0.6)) buildings.push({ x, z, width: 0.9, depth: 0.9, height: height + base + random.range(9, 22), base, seed, windows: false });
        }
      }
    }
  }
  return buildings;
}

export type CityLight = { x: number; y: number; z: number; color: [number, number, number]; size: number; blink: number };

/** Köprü halatları, güverte lambaları, uçak uyarı ışıkları ve karşı yamacın seyrek parıltısı. */
export function layoutLights(buildings: Building[], random: Random): CityLight[] {
  const lights: CityLight[] = [];
  const at = (t: number) => ({ x: BRIDGE.from.x + (BRIDGE.to.x - BRIDGE.from.x) * t, z: BRIDGE.from.z + (BRIDGE.to.z - BRIDGE.from.z) * t });
  const [left, right] = [0.17, 0.83];
  for (let i = 0; i <= 84; i += 1) {
    const t = i / 84;
    const main = (t - (left + right) / 2) / ((right - left) / 2);
    const side = t < left ? t / left : (1 - t) / (1 - right);
    const y = Math.abs(main) <= 1 ? BRIDGE.deck + 5 + (BRIDGE.pylon - BRIDGE.deck - 8) * main * main : BRIDGE.deck + (BRIDGE.pylon - BRIDGE.deck - 3) * side ** 1.35;
    lights.push({ ...at(t), y, color: [1, 0.74, 0.42], size: 1.5, blink: 0 });
    if (i % 3 === 0) lights.push({ ...at(t), y: BRIDGE.deck + 2, color: [1, 0.62, 0.28], size: 1.9, blink: 0 });
  }
  for (const t of [left, right]) lights.push({ ...at(t), y: BRIDGE.pylon + 3, color: [1, 0.1, 0.05], size: 3, blink: random.next() + 0.1 });
  for (const building of buildings) {
    if (building.width === 0.9) lights.push({ x: building.x, y: building.height + 0.6, z: building.z, color: [1, 0.1, 0.05], size: 2.4, blink: random.next() + 0.1 });
  }
  for (let i = 0; i < 900; i += 1) {
    const angle = random.range(0, Math.PI * 2);
    const radius = random.range(560, 930);
    const [x, z] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    if (isWater(x, z)) continue;
    lights.push({ x, y: hillAt(x, z, radius) + random.next() ** 2 * 46, z, color: random.chance(0.85) ? [1, 0.7, 0.38] : [0.75, 0.85, 1], size: random.range(0.8, 2), blink: 0 });
  }
  return lights;
}

export const bridgeParts = (): Building[] => {
  const angle = { x: BRIDGE.to.x - BRIDGE.from.x, z: BRIDGE.to.z - BRIDGE.from.z };
  return [0.17, 0.83].map((t) => ({ x: BRIDGE.from.x + angle.x * t, z: BRIDGE.from.z + angle.z * t, width: 5, depth: 13, height: BRIDGE.pylon, base: 0, seed: 0, windows: false }));
};
