import { BoxGeometry, Color, ConeGeometry, CylinderGeometry, Matrix4, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry } from "three";
import type { FloorPlan } from "../interior/plan";
import { PAVILION } from "../interior/roof-plan";
import { linear } from "../palette";
import type { Random } from "../random";
import { KIND } from "../shaders/interior";
import { MeshBuilder, type RingFn } from "./mesh-builder";
import { CROWN_HEIGHT, ENTRANCE_ANGLE, FLOOR_HEIGHT, GALLERY_HEIGHT, PODIUM_HEIGHT, SHELF_BAYS, SHELF_DEPTH, SHELF_PITCH, SLAB_THICKNESS, type TowerProfile } from "./profile";

const STRIP = linear("#ffd396", 3.1);
const STRIP_SOFT = linear("#ffd396", 1.35);
const BULB = linear("#ffc67a", 4.2);
const SHADE = linear("#ffbe74", 1.7);

/** Katların karakteri: ışığın sıcaklığı ve döşeme rengi birbirinden ayrılır. */
const CHARACTERS = [
  { tint: new Color(1.12, 1.08, 1.0), seat: new Color(0.62, 0.55, 0.44) },
  { tint: new Color(1.0, 0.93, 0.84), seat: new Color(0.48, 0.17, 0.09) },
  { tint: new Color(0.92, 0.92, 0.96), seat: new Color(0.17, 0.22, 0.28) },
  { tint: new Color(1.0, 0.98, 0.98), seat: new Color(0.55, 0.50, 0.42) },
  { tint: new Color(1.08, 1.0, 0.86), seat: new Color(0.45, 0.24, 0.10) },
  { tint: new Color(1.04, 0.96, 0.86), seat: new Color(0.58, 0.52, 0.42) },
] as const;

type Level = { level: number; y: number; ceiling: number; core: number; edge: number; character: (typeof CHARACTERS)[number]; plan: FloorPlan };

const circle = (radius: number, y: number): RingFn => (theta, out) => out.set(Math.cos(theta) * radius, y, Math.sin(theta) * radius);
const matrix = new Matrix4();
/** (açı, yarıçap, yükseklik) konumuna, yüzü dışarı bakacak biçimde yerleştirir. */
const place = (theta: number, radius: number, y: number, turn = 0) =>
  matrix.makeRotationY(Math.PI / 2 - theta + turn).setPosition(Math.cos(theta) * radius, y, Math.sin(theta) * radius);

function addShell(builder: MeshBuilder, profile: TowerProfile, { level, y, ceiling, core, character, plan }: Level) {
  const { from, to } = plan.wall.stone;
  const facade = (at: number, offset = -0.05): RingFn => (theta, out) => profile.point(theta, at, 1, offset, out);
  const base = { floor: level, color: character.tint, segments: 96 };
  builder
    .band(circle(core, y + 0.02), facade(y + 0.02), { ...base, facing: "up", kind: KIND.floor })
    .band(circle(core, ceiling), facade(ceiling), { ...base, facing: "down", kind: KIND.ceiling })
    .band(circle(core, y), circle(core, ceiling), { ...base, facing: "out", kind: KIND.books, from: to, to: from + Math.PI * 2 })
    .band(circle(core + SHELF_DEPTH, y), circle(core + SHELF_DEPTH, ceiling), { ...base, segments: 24, facing: "out", kind: KIND.plain, color: new Color(0.46, 0.41, 0.34), from, to })
    // Tavan kovası: duvarla cephe arasındaki ışık halkası.
    .band(circle(core + 1.15, ceiling - 0.03), circle(core + 1.27, ceiling - 0.03), { ...base, color: STRIP_SOFT, facing: "down", kind: KIND.light });
}

function addShelves(builder: MeshBuilder, { level, y, ceiling, core, character, plan }: Level) {
  const wood = { floor: level, kind: KIND.wood, color: character.tint, segments: 64, from: plan.wall.stone.to, to: plan.wall.stone.from + Math.PI * 2 };
  const outer = core + SHELF_DEPTH;
  const rows = Math.floor((ceiling - y) / SHELF_PITCH);
  for (let row = 0; row <= rows; row += 1) {
    const at = y + row * SHELF_PITCH;
    builder
      .band(circle(outer, at - 0.022), circle(outer, at + 0.022), { ...wood, facing: "out" })
      .band(circle(core, at + 0.022), circle(outer, at + 0.022), { ...wood, facing: "up" })
      .band(circle(core, at - 0.022), circle(outer, at - 0.022), { ...wood, facing: "down" });
  }
  const upright = new BoxGeometry(0.07, ceiling - y, SHELF_DEPTH + 0.05);
  for (let i = 0; i < SHELF_BAYS; i += 1) builder.add(upright, place((i / SHELF_BAYS) * Math.PI * 2, core + SHELF_DEPTH / 2, (y + ceiling) / 2), wood);
}

/** Asma kat: rafların önünden dolaşan yürüme yolu ve altındaki ışık çizgisi. */
function addGallery(builder: MeshBuilder, { level, y, core, character, plan }: Level) {
  if (plan.design.isLobby) return;
  const [inner, outer, at] = [core + SHELF_DEPTH, core + 1.75, y + GALLERY_HEIGHT];
  const style = { floor: level, color: character.tint, segments: 80 };
  builder
    .band(circle(inner, at), circle(outer, at), { ...style, facing: "up", kind: KIND.floor })
    .band(circle(inner, at - 0.2), circle(outer, at - 0.2), { ...style, facing: "down", kind: KIND.ceiling })
    .band(circle(outer, at - 0.2), circle(outer, at), { ...style, facing: "out", kind: KIND.wood })
    .band(circle(outer - 0.02, at - 0.26), circle(outer - 0.02, at - 0.2), { ...style, facing: "out", kind: KIND.light, color: STRIP_SOFT });
}

function addPendants(builder: MeshBuilder, { level, ceiling, core, edge, plan }: Level, random: Random) {
  const { pendant } = plan.design;
  const light = { floor: level, kind: KIND.light };
  const cable = { floor: level, kind: KIND.plain, color: new Color(0.05, 0.04, 0.03) };
  const middle = (core + 1.75 + edge) / 2;
  if (pendant === "ring") {
    for (const [radius, drop] of [[middle + 0.35, 1.5], [middle - 0.55, 2.2]] as const) {
      builder.add(new TorusGeometry(radius, 0.045, 6, 96), matrix.makeRotationX(Math.PI / 2).setPosition(0, ceiling - drop, 0), { ...light, color: SHADE });
      for (let i = 0; i < 9; i += 1) builder.add(new CylinderGeometry(0.012, 0.012, drop, 4), place((i / 9) * Math.PI * 2, radius, ceiling - drop / 2), cable);
    }
    return;
  }
  const isTube = pendant === "tubes";
  const lamp = isTube ? new CylinderGeometry(0.05, 0.05, 0.85, 8) : new SphereGeometry(0.15, 12, 8);
  const count = isTube ? 30 : 26;
  for (let i = 0; i < count; i += 1) {
    const theta = (i / count) * Math.PI * 2 + random.range(-0.06, 0.06);
    const [radius, drop] = [middle + random.range(-0.75, 0.75), random.range(0.7, 2.7)];
    builder.add(lamp, place(theta, radius, ceiling - drop), { ...light, color: isTube ? SHADE : BULB });
    builder.add(new CylinderGeometry(0.01, 0.01, drop, 3), place(theta, radius, ceiling - drop / 2), cable);
  }
}

function addFurniture(builder: MeshBuilder, { level, y, core, edge, character }: Level, random: Random) {
  const plain = { floor: level, kind: KIND.plain };
  const [seat, arm] = [new CylinderGeometry(0.46, 0.4, 0.42, 14), new TorusGeometry(0.44, 0.13, 7, 14, Math.PI * 1.25)];
  const settings = 7;
  for (let i = 0; i < settings; i += 1) {
    const theta = ((i + 0.5) / settings) * Math.PI * 2 + level * 0.7 + random.range(-0.1, 0.1);
    if (level === 1 && Math.abs(theta % (Math.PI * 2) - ENTRANCE_ANGLE) < 0.42) continue;
    if (i % 2 === 0) {
      // Cepheye dik, iki yüzü kitap dolu ada kitaplık.
      const [length, height, thickness] = [Math.min(1.9, edge - core - 2.5), 2.35, 0.42];
      const radius = core + 2.15 + length / 2;
      const [forward, side] = [new Vector3(Math.cos(theta), 0, Math.sin(theta)), new Vector3(-Math.sin(theta), 0, Math.cos(theta))];
      const at = (along: number, across: number, up: number) => forward.clone().multiplyScalar(radius + along * length * 0.5).addScaledVector(side, across * thickness * 0.5).setY(y + up);
      for (const across of [-1, 1]) builder.quad(at(-1, across, 0), at(1, across, 0), at(1, across, height), at(-1, across, height), side.clone().multiplyScalar(across), { floor: level, kind: KIND.books, color: character.tint });
      builder.add(new BoxGeometry(thickness + 0.1, 0.07, length + 0.1), place(theta, radius, y + height), { floor: level, kind: KIND.wood });
      for (const end of [-1, 1]) builder.add(new BoxGeometry(thickness + 0.06, height, 0.05), place(theta, radius + (end * length) / 2, y + height / 2), { floor: level, kind: KIND.wood });
      continue;
    }
    const radius = edge - 1.55;
    for (const offset of [-0.1, 0.1]) {
      builder.add(seat, place(theta + offset, radius, y + 0.24), { ...plain, color: character.seat });
      builder.add(arm, place(theta + offset, radius, y + 0.66, offset * 6).multiply(new Matrix4().makeRotationX(Math.PI / 2)), { ...plain, color: character.seat });
    }
    builder.add(new CylinderGeometry(0.3, 0.3, 0.05, 14), place(theta, radius + 0.25, y + 0.48), { floor: level, kind: KIND.wood });
    builder.add(new CylinderGeometry(0.018, 0.018, 1.65, 5), place(theta + 0.19, radius, y + 0.82), { ...plain, color: new Color(0.3, 0.2, 0.09) });
    builder.add(new ConeGeometry(0.27, 0.34, 14, 1, true), place(theta + 0.19, radius, y + 1.7), { floor: level, kind: KIND.light, color: SHADE });
  }
}

/** Kat kenarındaki doğrusal ışık şeritleri: üst üste gelen katları gece siluetinde ayırır. */
function addEdgeStrips(builder: MeshBuilder, profile: TowerProfile, { level, y, ceiling }: Level) {
  const ring = (at: number, offset: number): RingFn => (theta, out) => profile.point(theta, at, 1, offset, out);
  builder
    .band(ring(ceiling - 0.075, 0.72), ring(ceiling + 0.015, 0.775), { segments: 162, facing: "out", floor: level, kind: KIND.light, color: STRIP })
    .band(ring(y + 0.02, 0.11), ring(y + 0.07, 0.11), { segments: 162, facing: "out", floor: level, kind: KIND.light, color: STRIP_SOFT });
}

/** Teras köşkünün uzaktan görünen hâli; ayrıntılısı props/penthouse.ts içindedir. */
function addPavilion(builder: MeshBuilder, profile: TowerProfile) {
  const [y, floor] = [profile.roofY + 0.06, profile.floorCount + 1];
  const { radius, height, core } = PAVILION;
  const [top, axis] = [y + height, profile.lobeAngle(profile.roofY + 1)];
  const style = { floor, segments: 48 };
  builder
    .band(circle(core, y), circle(radius, y), { ...style, facing: "up", kind: KIND.floor })
    .band(circle(core, y), circle(core, top), { ...style, facing: "out", kind: KIND.plain, color: new Color(0.42, 0.37, 0.31) })
    .band(circle(core + 0.05, y + 0.16), circle(core + 0.05, top - 0.14), { ...style, segments: 20, facing: "out", kind: KIND.light, color: linear("#e08f34", 0.85), from: axis - 1.05, to: axis + 1.05 })
    .band(circle(core, top), circle(radius + 0.28, top), { ...style, facing: "down", kind: KIND.ceiling })
    .band(circle(radius + 0.28, top - 0.05), circle(radius + 0.31, top + 0.26), { ...style, facing: "out", kind: KIND.plain, color: new Color(0.16, 0.12, 0.07) })
    .band(circle(radius + 0.05, top - 0.015), circle(radius + 0.12, top - 0.015), { ...style, facing: "down", kind: KIND.light, color: STRIP_SOFT })
    .band(circle(0.01, top + 0.3), circle(radius + 0.31, top + 0.26), { ...style, facing: "up", kind: KIND.plain, color: new Color(0.05, 0.045, 0.04) })
    .band(circle(3.5, y + 0.44), circle(4.45, y + 0.44), { ...style, segments: 16, facing: "up", kind: KIND.plain, color: new Color(0.6, 0.55, 0.46), from: axis - 0.73, to: axis + 0.73 })
    .band(circle(4.45, y), circle(4.45, y + 0.76), { ...style, segments: 16, facing: "out", kind: KIND.plain, color: new Color(0.6, 0.55, 0.46), from: axis - 0.73, to: axis + 0.73 });
}

/** Taç çizgisi: dikmelerin ucunu birleştiren, bir yanda yükselen ışık halkası. */
export const crownTop = (profile: TowerProfile, theta: number) => profile.roofY + 2.5 + (CROWN_HEIGHT - 2.5) * (0.5 + 0.5 * Math.cos(theta - profile.twist(profile.roofY) - 0.55)) ** 1.35;

function addCrownStrip(builder: MeshBuilder, profile: TowerProfile) {
  const ring = (lift: number, offset: number): RingFn => (theta, out) => profile.point(theta, crownTop(profile, theta) + lift, 1, offset, out);
  builder.band(ring(-0.05, 0.3), ring(0.03, 0.34), { segments: 162, facing: "out", floor: 0, kind: KIND.light, color: STRIP });
}

/** Giriş yolu aydınlatması ve kaide basamaklarının altındaki çizgiler. */
function addGroundLights(builder: MeshBuilder, steps: readonly number[]) {
  steps.forEach((radius, index) => {
    const top = PODIUM_HEIGHT - (index * PODIUM_HEIGHT) / steps.length;
    builder.band(circle(radius - 0.02, top - 0.16), circle(radius - 0.02, top - 0.11), { segments: 144, facing: "out", kind: KIND.light, color: linear("#ffcf8d", 1.5) });
  });
  for (let z = 15.8; z < 45; z += 3.6) {
    for (const x of [-2.5, 2.5]) {
      builder.add(new CylinderGeometry(0.075, 0.09, 0.78, 8), matrix.makeTranslation(x, 0.39, z), { kind: KIND.plain, color: new Color(0.12, 0.09, 0.05) });
      builder.add(new CylinderGeometry(0.1, 0.1, 0.13, 10), matrix.makeTranslation(x, 0.84, z), { kind: KIND.light, color: BULB });
    }
  }
}

/** Girişin arkasındaki aydınlık hol ve kapı kasaları. */
function addEntranceGlow(builder: MeshBuilder, z: number) {
  const y = PODIUM_HEIGHT;
  builder.quad(new Vector3(-2.2, y, z), new Vector3(2.2, y, z), new Vector3(2.2, y + 4.05, z), new Vector3(-2.2, y + 4.05, z), new Vector3(0, 0, 1), { floor: 1, kind: KIND.light, color: linear("#ffbf78", 0.62) });
  const lobby = { floor: 1, kind: KIND.light };
  builder.quad(new Vector3(-2.4, y + 4.8, z), new Vector3(2.4, y + 4.8, z), new Vector3(2.4, y + 4.8, z + 2.3), new Vector3(-2.4, y + 4.8, z + 2.3), new Vector3(0, -1, 0), { ...lobby, color: linear("#ffcf95", 0.8) });
  builder.quad(new Vector3(-2.4, y + 0.02, z), new Vector3(2.4, y + 0.02, z), new Vector3(2.4, y + 0.02, z + 3.6), new Vector3(-2.4, y + 0.02, z + 3.6), new Vector3(0, 1, 0), { ...lobby, color: linear("#a8743f", 0.42) });
  for (const x of [-2.16, -1.08, 0, 1.08, 2.16]) builder.add(new BoxGeometry(0.07, 4.05, 0.1), matrix.makeTranslation(x, y + 2.02, z + 0.06), { floor: 1, kind: KIND.plain, color: new Color(0.1, 0.06, 0.03) });
  builder.add(new BoxGeometry(4.4, 0.07, 0.1), matrix.makeTranslation(0, y + 2.75, z + 0.06), { floor: 1, kind: KIND.plain, color: new Color(0.1, 0.06, 0.03) });
}

export function buildInteriorGeometry(profile: TowerProfile, plans: readonly FloorPlan[], random: Random, steps: readonly number[], entranceZ: number): { geometry: BufferGeometry; /** `floorEnds[k]`: k. kata kadarki dizin sayısı; yer ışıkları en başta. */ floorEnds: number[] } {
  const builder = new MeshBuilder();
  addGroundLights(builder, steps);
  addEntranceGlow(builder, entranceZ);
  const floorEnds = [builder.mark];
  for (let level = 1; level <= profile.floorCount; level += 1) {
    const y = profile.floorY(level);
    // Üç kollu planın en dar yeri; mobilya hiçbir açıda camı delmez.
    const edge = Math.min(...Array.from({ length: 24 }, (_, i) => profile.radius((i / 24) * Math.PI * 2, y + 1)));
    const data: Level = { level, y, ceiling: y + FLOOR_HEIGHT - SLAB_THICKNESS, core: profile.coreRadius(level), edge, character: CHARACTERS[(level - 1) % CHARACTERS.length]!, plan: plans[level - 1]! };
    addShell(builder, profile, data);
    addShelves(builder, data);
    addGallery(builder, data);
    addPendants(builder, data, random);
    addFurniture(builder, data, random);
    addEdgeStrips(builder, profile, data);
    floorEnds.push(builder.mark);
  }
  addPavilion(builder, profile);
  addCrownStrip(builder, profile);
  return { geometry: builder.build(), floorEnds };
}
