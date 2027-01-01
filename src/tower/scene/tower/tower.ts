import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Material } from "three";
import { createOliveGeometry, plantTrees, type TreeSpot } from "../../props/olive";
import type { ThemeId } from "../../themes/registry";
import { createFloorPlan, type FloorPlan } from "../interior/plan";
import { createRoofPlan } from "../interior/roof-plan";
import { createFoliageMaterial } from "../shaders/foliage";
import { linear } from "../palette";
import { createRandom } from "../random";
import type { SceneUniforms } from "../shaders/common";
import { createInteriorMaterial } from "../shaders/interior";
import { createSignTexture, loadFonts } from "../textures/lettering";
import type { TextureLibrary } from "../textures/library";
import { buildInteriorGeometry } from "./interior-geometry";
import { createTowerMaterials } from "./materials";
import { createProfile, ENTRANCE_ANGLE, PODIUM_HEIGHT, type TowerProfile } from "./profile";
import { buildGlassGeometry, buildHitGeometry, buildMetalGeometry, buildStoneGeometry } from "./shell-geometry";

const PODIUM_STEPS = [12.9, 13.45, 14, 14.55] as const;

export type Tower = {
  group: Group;
  profile: TowerProfile;
  plans: readonly FloorPlan[];
  /** Kat başına görünmez algı kabuğu; dizin 0 lobidir. */
  hitAreas: Mesh[];
  /** İçerideyken camdan görünmeyen her şeyi çizimden çıkarır; null dış görünüşe döner. */
  setInside: (level: number | null) => void;
  /** Kesiti tam açık katın üstündeki katları çizimden çıkarır; null hepsini geri getirir. */
  setOpen: (level: number | null) => void;
  dispose: () => void;
};

function createSign(brand: string, z: number): { mesh: Mesh; dispose: () => void } {
  const material = new MeshBasicMaterial({ color: linear("#ffdca8", 1.25), transparent: true, depthWrite: false, visible: false });
  const mesh = new Mesh(new PlaneGeometry(1, 1), material);
  mesh.position.set(0, PODIUM_HEIGHT + 4.53, z + 2.43);
  void loadFonts(brand).then(() => {
    const { texture, aspect } = createSignTexture(brand);
    material.map = texture;
    material.visible = true;
    material.needsUpdate = true;
    const width = Math.min(4.7, 0.62 * aspect);
    mesh.scale.set(width, width / aspect, 1);
  });
  return { mesh, dispose: () => { material.map?.dispose(); material.dispose(); mesh.geometry.dispose(); } };
}

export function createTower(themes: readonly ThemeId[], /** Çatı katı listede varsa kulenin tacı da bir kattır. */ hasRoof: boolean, brand: string, uniforms: SceneUniforms, library: TextureLibrary): Tower {
  const floorCount = themes.length - (hasRoof ? 1 : 0);
  const profile = createProfile(floorCount);
  const plans = themes.slice(0, floorCount).map((theme, index) => createFloorPlan(profile, index + 1, theme));
  const roofPlan = hasRoof ? createRoofPlan(profile) : null;
  const materials = createTowerMaterials(uniforms, library);
  const interiorMaterial = createInteriorMaterial(uniforms);
  interiorMaterial.side = DoubleSide;
  const entranceZ = profile.radius(ENTRANCE_ANGLE, PODIUM_HEIGHT) + 0.12;
  const sign = createSign(brand.toLocaleUpperCase("tr-TR"), entranceZ);

  const { geometry: roomGeometry, floorEnds: roomEnds } = buildInteriorGeometry(profile, plans, createRandom(451), PODIUM_STEPS, entranceZ);
  const rooms = new Mesh(roomGeometry, interiorMaterial);
  const { geometry: metalGeometry, floorEnds } = buildMetalGeometry(profile, entranceZ);
  const metal = new Mesh(metalGeometry, materials.metal);
  const stone = new Mesh(buildStoneGeometry(profile, PODIUM_STEPS), materials.stone);
  const glass = new Mesh(buildGlassGeometry(profile, entranceZ), materials.glass);
  glass.renderOrder = 1;
  sign.mesh.renderOrder = 2;

  const hitMaterial = new MeshBasicMaterial();
  // Girişin iki yanında ve terasta taş saksıda zeytinler.
  const random = createRandom(77);
  const spots: TreeSpot[] = [[0.36, 11.95, PODIUM_HEIGHT], [-0.36, 11.95, PODIUM_HEIGHT], [0.66, 11.9, PODIUM_HEIGHT], [-0.66, 11.9, PODIUM_HEIGHT], [0.094, 37.1, 0], [-0.094, 37.1, 0], [0.19, 37.4, 0], [-0.19, 37.4, 0]].map(([angle, radius, y]) => ({ x: Math.sin(angle!) * radius!, y: y!, z: Math.cos(angle!) * radius!, scale: random.range(1, 1.22), turn: random.range(0, 6.28) }));
  for (const { x, z } of roofPlan?.roof?.olives ?? []) spots.push({ x, y: roofPlan!.frame.y, z, scale: random.range(0.86, 1), turn: random.range(0, 6.28) });
  const olives = plantTrees(createOliveGeometry(createRandom(5), { leaves: 640, leafLength: 0.165, leafWidth: 0.046, sides: 9, pot: 0.4 }), createFoliageMaterial(uniforms), spots);
  olives.name = "zeytinler";

  const hitAreas = Array.from({ length: themes.length }, (_, index) => {
    const mesh = new Mesh(buildHitGeometry(profile, index + 1), hitMaterial);
    mesh.visible = false;
    return mesh;
  });

  let opened: number | null = null;
  const group = new Group();
  group.add(rooms, metal, stone, glass, olives, sign.mesh);
  return {
    group, profile, plans: roofPlan ? [...plans, roofPlan] : plans, hitAreas,
    setInside: (level) => {
      const isRoof = level !== null && level > floorCount;
      opened = null;
      roomGeometry.setDrawRange(0, Infinity);
      // Terasta taç ışığı, korkuluk camı ve taş döşeme görünür kalır.
      rooms.visible = level === null || isRoof;
      glass.visible = level === null || isRoof;
      sign.mesh.visible = level === null;
      // Kaide ve giriş saksıları yalnızca lobinin camından görünür.
      stone.visible = level === null || level === 1 || isRoof;
      olives.visible = stone.visible;
      // Bulunulan kat ile altındaki döşemenin alnı.
      const [start, end] = level === null ? [0, Infinity] : [floorEnds[Math.max(0, level - 2)]!, floorEnds[level] ?? Infinity];
      metalGeometry.setDrawRange(start, end - start);
    },
    setOpen: (level) => {
      if (level === opened) return;
      opened = level;
      const isCut = level !== null && level <= floorCount;
      // Kesilen katın dikmeleri kendi aralığındadır; üstündeki her kat sondadır.
      roomGeometry.setDrawRange(0, isCut ? roomEnds[level - 1]! : Infinity);
      metalGeometry.setDrawRange(0, isCut ? floorEnds[level]! : Infinity);
    },
    dispose: () => {
      [rooms, metal, stone, glass, ...hitAreas].forEach((mesh) => mesh.geometry.dispose());
      interiorMaterial.dispose();
      hitMaterial.dispose();
      materials.dispose();
      olives.geometry.dispose();
      (olives.material as Material).dispose();
      olives.dispose();
      sign.dispose();
    },
  };
}
