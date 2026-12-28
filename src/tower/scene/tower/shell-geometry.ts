import { BoxGeometry, CylinderGeometry, Matrix4, TorusGeometry, Vector3, type BufferGeometry } from "three";
import { designFor } from "../interior/design";
import { crownTop } from "./interior-geometry";
import { MeshBuilder, type RingFn } from "./mesh-builder";
import { BAYS, FLOOR_HEIGHT, GALLERY_HEIGHT, PODIUM_HEIGHT, SLAB_THICKNESS, type TowerProfile } from "./profile";

const TAU = Math.PI * 2;
const SEGMENTS = BAYS * 4;
/** aMeta.y: 1 kulenin arka yüzünde çizilmeyen kanatlar, 2 ayrıntılı kat açılınca yerini ona bırakan iç parçalar. */
const FIN = 1;
const INSIDE = 2;
const ring = (profile: TowerProfile, y: number, offset: number): RingFn => (theta, out) => profile.point(theta, y, 1, offset, out);

/** Dikey bronz kanat: kesiti sabit, ekseni kuleyle birlikte döner. */
function addFin(builder: MeshBuilder, profile: TowerProfile, theta: number, from: number, to: number, floor: number, depth: number) {
  const steps = Math.max(2, Math.ceil((to - from) / 1.8));
  const thickness = 0.062;
  const corner = (y: number, offset: number, side: number) => {
    const angle = theta + profile.twist(y);
    const point = profile.point(angle, y, 1, offset, new Vector3());
    return point.add(new Vector3(-Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(side * thickness * 0.5));
  };
  for (let i = 0; i < steps; i += 1) {
    const [low, high] = [from + ((to - from) * i) / steps, from + ((to - from) * (i + 1)) / steps];
    const angle = theta + profile.twist((low + high) / 2);
    const out = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    const along = new Vector3(-Math.sin(angle), 0, Math.cos(angle));
    builder.quad(corner(low, depth, -1), corner(low, depth, 1), corner(high, depth, 1), corner(high, depth, -1), out, { floor, kind: FIN });
    for (const side of [-1, 1]) builder.quad(corner(low, 0, side), corner(low, depth, side), corner(high, depth, side), corner(high, 0, side), along.clone().multiplyScalar(side), { floor, kind: FIN });
  }
}

function addSlab(builder: MeshBuilder, profile: TowerProfile, bottom: number, top: number, floor: number) {
  const base = { segments: SEGMENTS, floor };
  const mid = (bottom + top) / 2;
  builder
    // İki kademeli alın: üst yarısı geri çekilir, gölge çizgisi bırakır.
    .band(ring(profile, bottom, 0.78), ring(profile, mid, 0.86), { ...base, facing: "out" })
    .band(ring(profile, mid, 0.66), ring(profile, mid, 0.86), { ...base, facing: "up" })
    .band(ring(profile, mid, 0.66), ring(profile, top, 0.6), { ...base, facing: "out" })
    .band(ring(profile, top, -0.05), ring(profile, top, 0.6), { ...base, facing: "up" })
    .band(ring(profile, bottom, -0.05), ring(profile, bottom, 0.78), { ...base, facing: "down" });
}

function addRailing(builder: MeshBuilder, radius: number, y: number, floor: number) {
  const matrix = new Matrix4();
  builder.add(new TorusGeometry(radius, 0.032, 5, 96), matrix.makeRotationX(Math.PI / 2).setPosition(0, y + 1.02, 0), { floor, kind: INSIDE });
  const post = new CylinderGeometry(0.018, 0.018, 1.02, 4);
  for (let i = 0; i < 48; i += 1) {
    const theta = (i / 48) * TAU;
    builder.add(post, matrix.makeTranslation(Math.cos(theta) * radius, y + 0.51, Math.sin(theta) * radius), { floor, kind: INSIDE });
  }
}

/** Cephenin önüne çıkan cam rüzgârlık. */
const PORTAL = { y: PODIUM_HEIGHT, depth: 2.4, height: 4.9, halfWidth: 2.5 } as const;

/** Rüzgârlığın ince bronz çerçevesi, tabela kirişi ve saçağı. */
function addPortal(builder: MeshBuilder, z: number) {
  const matrix = new Matrix4();
  const { y, depth, height, halfWidth } = PORTAL;
  const front = z + depth;
  for (const side of [-1, 1]) {
    for (const at of [z + 0.1, front - 0.12]) builder.add(new BoxGeometry(0.2, height, 0.24), matrix.makeTranslation(side * halfWidth, y + height / 2, at), { floor: 1 });
    builder.add(new BoxGeometry(0.12, 0.12, depth), matrix.makeTranslation(side * halfWidth, y + 2.75, z + depth / 2), { floor: 1 });
  }
  builder.add(new BoxGeometry(halfWidth * 2 + 0.2, 0.74, 0.2), matrix.makeTranslation(0, y + height - 0.37, front - 0.1), { floor: 1 });
  builder.add(new BoxGeometry(halfWidth * 2 + 1.5, 0.12, depth + 1.3), matrix.makeTranslation(0, y + height + 0.06, z + depth / 2 + 0.55), { floor: 1 });
}

/** Fırçalı bronz taşıyıcılar: döşeme alınları, kanatlar, korkuluklar, taç ve giriş. */
export function buildMetalGeometry(profile: TowerProfile, entranceZ: number): { geometry: BufferGeometry; /** `floorEnds[k]`: k. kata kadarki dizin sayısı. */ floorEnds: number[] } {
  const builder = new MeshBuilder();
  const floorEnds = [0];
  // Kaideyle aynı kotta kalan yüzeyler titrer; döşeme bir eşik payı yüksektir.
  addSlab(builder, profile, PODIUM_HEIGHT - 0.3, PODIUM_HEIGHT + 0.05, 1);
  for (let level = 1; level <= profile.floorCount; level += 1) {
    const y = profile.floorY(level);
    const ceiling = y + FLOOR_HEIGHT - SLAB_THICKNESS;
    addSlab(builder, profile, ceiling, y + FLOOR_HEIGHT, level);
    for (let bay = 0; bay < BAYS; bay += 1) addFin(builder, profile, (bay / BAYS) * TAU, y, ceiling, level, bay % 3 === 0 ? 0.3 : 0.12);
    const transom = y + GALLERY_HEIGHT;
    builder
      .band(ring(profile, transom, 0.1), ring(profile, transom + 0.11, 0.1), { segments: SEGMENTS, facing: "out", floor: level })
      .band(ring(profile, transom + 0.11, 0), ring(profile, transom + 0.11, 0.1), { segments: SEGMENTS, facing: "up", floor: level });
    if (!designFor(level).isLobby) addRailing(builder, profile.coreRadius(level) + 1.72, transom, level);
    if (level === 1) addPortal(builder, entranceZ);
    floorEnds.push(builder.mark);
  }

  for (let bay = 0; bay < BAYS; bay += 1) {
    const theta = (bay / BAYS) * TAU;
    // Dikmenin ucu taç eğrisine değene kadar aranır; dönüş nedeniyle açı yükseklikle değişir.
    let top = crownTop(profile, theta + profile.twist(profile.roofY));
    for (let i = 0; i < 6; i += 1) top = crownTop(profile, theta + profile.twist(top));
    addFin(builder, profile, theta, profile.roofY, top, 0, 0.3);
  }
  const crest = (lift: number, offset: number): RingFn => (theta, out) => profile.point(theta, crownTop(profile, theta) + lift, 1, offset, out);
  builder
    .band(crest(0.03, 0.34), crest(0.3, 0.34), { segments: SEGMENTS, facing: "out" })
    .band(crest(0.3, -0.04), crest(0.3, 0.34), { segments: SEGMENTS, facing: "up" })
    .band(crest(0.03, -0.04), crest(0.3, -0.04), { segments: SEGMENTS, facing: "in" });
  return { geometry: builder.build(), floorEnds };
}

function addPanes(builder: MeshBuilder, profile: TowerProfile, from: number, to: number, floor: number) {
  const [start, turn] = [profile.twist(from), profile.twist(to) - profile.twist(from)];
  builder.band(ring(profile, from, 0.02), (theta, out) => profile.point(theta + turn, to, 1, 0.02, out), { segments: BAYS, from: start, to: start + TAU, facing: "out", faceted: true, floor });
}

function addFloorPanes(builder: MeshBuilder, profile: TowerProfile, level: number) {
  const y = profile.floorY(level);
  addPanes(builder, profile, y, y + GALLERY_HEIGHT, level);
  addPanes(builder, profile, y + GALLERY_HEIGHT, y + FLOOR_HEIGHT - SLAB_THICKNESS, level);
}

/** Tek katın camı; dış cepheyle aynı işlevden çıkar, içeriden bakınca birebir aynı yerdedir. */
export function buildFloorGlass(profile: TowerProfile, level: number): BufferGeometry {
  const builder = new MeshBuilder();
  addFloorPanes(builder, profile, level);
  return builder.build();
}

/** İki kanat arasındaki düz cam levhalar; her biri kendi açısını taşır, yansıma levhadan levhaya kırılır. */
export function buildGlassGeometry(profile: TowerProfile, entranceZ: number): BufferGeometry {
  const builder = new MeshBuilder();
  for (let level = 1; level <= profile.floorCount; level += 1) addFloorPanes(builder, profile, level);
  addPanes(builder, profile, profile.roofY, profile.roofY + 1.25, 0);
  const { y, depth, height, halfWidth } = PORTAL;
  for (const side of [-1, 1]) {
    const at = (z: number, up: number) => new Vector3(side * halfWidth, y + up, z);
    builder.quad(at(entranceZ, 0), at(entranceZ + depth, 0), at(entranceZ + depth, height), at(entranceZ, height), new Vector3(side, 0, 0), { floor: 1 });
  }
  return builder.build();
}

/** Traverten kaide basamakları, teras döşemesi. Yarıçaplar yukarıdan aşağıya. */
export function buildStoneGeometry(profile: TowerProfile, steps: readonly number[]): BufferGeometry {
  const builder = new MeshBuilder();
  const circle = (radius: number, y: number): RingFn => (theta, out) => out.set(Math.cos(theta) * radius, y, Math.sin(theta) * radius);
  const rise = PODIUM_HEIGHT / steps.length;
  steps.forEach((radius, index) => {
    const top = PODIUM_HEIGHT - rise * index;
    builder
      .band(circle(index === 0 ? 7 : steps[index - 1]! - 0.02, top), circle(radius, top), { segments: 144, facing: "up" })
      .band(circle(radius, top - 0.1), circle(radius, top), { segments: 144, facing: "out" })
      .band(circle(radius - 0.05, top - rise), circle(radius - 0.05, top - 0.1), { segments: 144, facing: "out" });
  });
  builder.band(circle(0.01, profile.roofY + 0.02), ring(profile, profile.roofY + 0.02, 0), { segments: 96, facing: "up" });
  return builder.build();
}

/** Yalnızca fare/dokunma algısı için sade kat kabukları. */
export function buildHitGeometry(profile: TowerProfile, level: number): BufferGeometry {
  const y = profile.floorY(level);
  return new MeshBuilder().band(ring(profile, y - SLAB_THICKNESS / 2, 0.6), ring(profile, y + FLOOR_HEIGHT - SLAB_THICKNESS / 2, 0.6), { segments: 36, facing: "out" }).build();
}
