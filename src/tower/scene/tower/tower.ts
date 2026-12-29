import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import type { ThemeId } from "../../themes/registry";
import { createFloorPlan, type FloorPlan } from "../interior/plan";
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

export function createTower(themes: readonly ThemeId[], brand: string, uniforms: SceneUniforms, library: TextureLibrary): Tower {
  const floorCount = themes.length;
  const profile = createProfile(floorCount);
  const plans = themes.map((theme, index) => createFloorPlan(profile, index + 1, theme));
  const materials = createTowerMaterials(uniforms, library);
  const interiorMaterial = createInteriorMaterial(uniforms);
  interiorMaterial.side = DoubleSide;
  const entranceZ = profile.radius(ENTRANCE_ANGLE, PODIUM_HEIGHT) + 0.12;
  const sign = createSign(brand.toLocaleUpperCase("tr-TR"), entranceZ);

  const rooms = new Mesh(buildInteriorGeometry(profile, plans, createRandom(451), PODIUM_STEPS, entranceZ), interiorMaterial);
  const { geometry: metalGeometry, floorEnds } = buildMetalGeometry(profile, entranceZ);
  const metal = new Mesh(metalGeometry, materials.metal);
  const stone = new Mesh(buildStoneGeometry(profile, PODIUM_STEPS), materials.stone);
  const glass = new Mesh(buildGlassGeometry(profile, entranceZ), materials.glass);
  glass.renderOrder = 1;
  sign.mesh.renderOrder = 2;

  const hitMaterial = new MeshBasicMaterial();
  const hitAreas = Array.from({ length: floorCount }, (_, index) => {
    const mesh = new Mesh(buildHitGeometry(profile, index + 1), hitMaterial);
    mesh.visible = false;
    return mesh;
  });

  const group = new Group();
  group.add(rooms, metal, stone, glass, sign.mesh);
  return {
    group, profile, plans, hitAreas,
    setInside: (level) => {
      rooms.visible = level === null;
      glass.visible = level === null;
      sign.mesh.visible = level === null;
      // Kaide yalnızca lobinin camından görünür.
      stone.visible = level === null || level === 1;
      // Bulunulan kat ile altındaki döşemenin alnı.
      const [start, end] = level === null ? [0, Infinity] : [floorEnds[Math.max(0, level - 2)]!, floorEnds[level]!];
      metalGeometry.setDrawRange(start, end - start);
    },
    dispose: () => {
      [rooms, metal, stone, glass, ...hitAreas].forEach((mesh) => mesh.geometry.dispose());
      interiorMaterial.dispose();
      hitMaterial.dispose();
      materials.dispose();
      sign.dispose();
    },
  };
}
