import { BoxGeometry, Color, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, Mesh, PlaneGeometry, type BufferGeometry, type Material, type MeshStandardMaterial } from "three";
import { createArtTexture } from "../../props/art";
import { addDome, createLightShaft } from "../../props/dome";
import { addNook, addParcels, type Spinner } from "../../props/nook";
import { addBasin, addPavilion, addPiano, addRoofGround, addRoofSofa, addTerraceBar, createWater } from "../../props/penthouse";
import { addCrownMoulding, addPilasters } from "../../props/signature";
import type { ThemeId } from "../../themes/registry";
import { createWalkGrid, type WalkGrid } from "../../walk/grid";
import { createRandom, type Random } from "../random";
import type { SceneUniforms } from "../shaders/common";
import type { Task } from "../tasks";
import { createWayfindingTexture, type FloorLabel } from "../textures/lettering";
import type { TextureLibrary } from "../textures/library";
import type { TowerProfile } from "../tower/profile";
import { buildFloorGlass } from "../tower/shell-geometry";
import { addCeiling, addFacadeFrame, addGround, addMezzanine, addOnyxWall, addSectionCap } from "./build/architecture";
import { addBar } from "./build/bar";
import { addPedestals, addStoneWall } from "./build/gallery";
import { addCurtainRail, addDaybed, addLamps, addLift, addPlants, addTelescope } from "./build/loggia";
import { addChairs, addChandelier, addFireTable, addSofa } from "./build/salon";
import { addLadder, addShelving, layoutBooks, type BookCrowd } from "./build/shelving";
import { createCurtains, type Curtain } from "./curtains";
import { createFire, type Fire } from "./fire";
import { createFloorShade } from "./floor-shade";
import { createKit, KIT_MATERIALS, type Kit } from "./kit";
import { createRoomLighting, type RoomLighting } from "./lighting";
import { createRoomMaterials, type RoomMaterials } from "./materials";
import { LADDER_TRAVEL, type FloorPlan } from "./plan";

/** Kata yazılacak gerçek adlar: raf plakaları ve asansör rehberi. */
export type FloorContent = { plaques: readonly string[]; directory: readonly FloorLabel[]; theme: ThemeId; /** Çatı katı listenin sonundadır. */ isRoof?: boolean };

export type FloorInterior = {
  plan: FloorPlan;
  group: Group;
  lighting: RoomLighting;
  materials: RoomMaterials;
  /** Faz 5: `gather` canlandırılır. */
  curtains: Curtain[];
  /** Faz 5: `power` canlandırılır. */
  fire: Fire;
  /** Raftaki ciltler. Gerçek kitaplar bunların yerine geçer (bkz. books/book-display.ts). Çatı katında raf yoktur. */
  books: InstancedMesh | null;
  crowd: BookCrowd;
  /** Ön kapaklar; kitap listesi gelene dek boştur. */
  covers: InstancedMesh;
  /** Tavan, kubbe ve avizeler; kat kesiti görünümünde tek hamlede gizlenir. */
  roofGroup: Group;
  /** Kesit kapağı; yalnızca kesit açılırken çizilir. */
  cap: Mesh | null;
  ladder: Ladder;
  walkGrid: WalkGrid;
  update: (time: number, pixelScale: number) => void;
  dispose: () => void;
};

/** Kayar merdivenin raydaki yeri (radyan, dinlenme açısına göre). */
export type Ladder = { value: number; goal: number };

const LADDER_SPEED = 1.7;

/** Sırt ortası hafif bombeli kitap. Yerel ölçü 1 birimdir; arka ve alt yüz hiç görünmediği için yoktur. */
function createBookGeometry(): BufferGeometry {
  const geometry = new PlaneGeometry(1, 1, 4, 1).translate(0, 0.5, 0);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i += 1) position.setZ(i, 0.06 * (1 - (position.getX(i) * 2) ** 2) - 0.06);
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute("normal");
  const [p, n, index] = [[...position.array], [...normal.array], [...geometry.getIndex()!.array]];
  const face = (corners: [number, number, number][], direction: [number, number, number]) => {
    const start = p.length / 3;
    for (const corner of corners) { p.push(...corner); n.push(...direction); }
    index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  face([[0.5, 0, -0.06], [0.5, 0, -1], [0.5, 1, -1], [0.5, 1, -0.06]], [1, 0, 0]);
  face([[-0.5, 0, -1], [-0.5, 0, -0.06], [-0.5, 1, -0.06], [-0.5, 1, -1]], [-1, 0, 0]);
  face([[-0.5, 1, -0.06], [0.5, 1, -0.06], [0.5, 1, -1], [-0.5, 1, -1]], [0, 1, 0]);
  geometry.setIndex(index);
  geometry.setAttribute("position", new Float32BufferAttribute(p, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(n, 3));
  geometry.deleteAttribute("uv");
  return geometry;
}

/** Ciltli kitap, ön yüzü okura dönük: 0 kapak, 1 bez (sırt ve arka), 2 sayfa kenarı. */
function createCoverGeometry(capacity: number): BufferGeometry {
  const geometry = new BoxGeometry(1, 1, 1).translate(0, 0.5, -0.5);
  // BoxGeometry yüzleri: +x, -x, +y, -y, +z, -z; her biri dört köşe.
  const parts = [2, 1, 2, 2, 0, 1].flatMap((part) => [part, part, part, part]);
  geometry.setAttribute("aPart", new Float32BufferAttribute(parts, 1));
  geometry.setAttribute("aCover", new InstancedBufferAttribute(new Float32Array(capacity * 2), 2));
  geometry.clearGroups();
  return geometry;
}

function* furnishFloor(kit: Kit, roof: Kit, rolling: Kit, plan: FloorPlan, profile: TowerProfile, content: FloorContent, random: Random): Task<Spinner[]> {
  addGround(kit, profile, plan);
  yield;
  yield* addCeiling(roof, profile, plan);
  yield;
  addFacadeFrame(kit, profile, plan);
  addSectionCap(kit, profile, plan);
  yield;
  yield* addMezzanine(kit, plan);
  addStoneWall(kit, plan);
  addOnyxWall(kit, plan);
  yield;
  yield* addShelving(kit, plan, content.plaques);
  yield;
  addLadder(kit, rolling, plan);
  addPilasters(kit, plan);
  addCrownMoulding(kit, plan);
  yield;
  yield* addPedestals(kit, plan);
  yield;
  addFireTable(kit, plan);
  addSofa(kit, plan, random);
  yield;
  addChairs(kit, plan);
  yield;
  addChandelier(roof, plan, random);
  yield;
  yield* addBar(kit, plan, random);
  yield;
  addDaybed(kit, plan);
  yield;
  addTelescope(kit, plan);
  addCurtainRail(kit, plan);
  addLamps(kit, plan);
  yield;
  addPlants(kit, plan, random);
  yield;
  addLift(kit, plan);
  yield;
  const spinners = addNook(kit, plan);
  yield;
  addParcels(kit, plan);
  if (plan.design.isLobby) addDome(roof, plan);
  yield;
  return spinners;
}

function* furnishRoof(kit: Kit, roof: Kit, plan: FloorPlan, profile: TowerProfile, random: Random): Task<Spinner[]> {
  addRoofGround(kit, profile, plan);
  yield;
  addPavilion(kit, roof, plan);
  addOnyxWall(kit, plan);
  yield;
  addFireTable(kit, plan);
  addRoofSofa(kit, plan, random);
  yield;
  addChairs(kit, plan);
  addPiano(kit, plan);
  yield;
  yield* addPedestals(kit, plan);
  addDaybed(kit, plan);
  yield;
  addTelescope(kit, plan);
  addCurtainRail(kit, plan);
  addLamps(kit, plan);
  yield;
  addTerraceBar(kit, plan, random);
  addBasin(kit, plan);
  yield;
  addLift(kit, plan);
  addParcels(kit, plan);
  yield;
  return [];
}

/**
 * Bir katı parça parça kurar; her `yield` arasında birkaç milisaniyelik iş vardır. Dokular ve yazı tipi
 * önceden yüklenmiş olmalıdır (bkz. interiors.ts).
 */
export function* buildFloorInterior(plan: FloorPlan, profile: TowerProfile, library: TextureLibrary, content: FloorContent, scene: SceneUniforms): Task<FloorInterior> {
  const random = createRandom(9000 + plan.level * 37);
  const [kit, roof, rolling] = [createKit(), createKit(), createKit()];
  const spinners = plan.design.isRoof ? yield* furnishRoof(kit, roof, plan, profile, random) : yield* furnishFloor(kit, roof, rolling, plan, profile, content, random);
  const walkGrid = yield* createWalkGrid(plan);

  const lighting = createRoomLighting(plan, scene, profile);
  lighting.uniforms.uShade.value = createFloorShade(plan);
  yield;
  const materials = createRoomMaterials(library, plan.design, lighting.uniforms);
  materials.setSign(createWayfindingTexture(content.plaques, content.directory, plan.level));
  materials.setArt(createArtTexture(plan.theme));
  yield;

  const group = new Group();
  group.name = `kat-${plan.level}`;
  const meshes: Mesh[] = [];
  function* assemble(source: Kit, parent: Group): Task {
    for (const name of KIT_MATERIALS) {
      if (source[name].isEmpty) continue;
      const mesh = new Mesh(source[name].build(), materials[name]);
      mesh.name = name;
      meshes.push(mesh);
      parent.add(mesh);
      yield;
    }
  }
  const [roofGroup, ladderGroup] = [new Group(), new Group()];
  roofGroup.name = "roofGroup";
  yield* assemble(kit, group);
  yield* assemble(roof, roofGroup);
  yield* assemble(rolling, ladderGroup);
  const turning: { object: Group; speed: number }[] = [];
  for (const { kit: part, position, tilt, speed } of spinners) {
    const [holder, object] = [new Group(), new Group()];
    yield* assemble(part, object);
    holder.position.copy(position);
    holder.rotation.z = tilt;
    holder.add(object);
    group.add(holder);
    turning.push({ object, speed });
  }
  // Lobide ışık huzmesi, çatıda su: kendi gölgelendiricisi olan tek ek parça.
  const special = plan.design.isLobby ? createLightShaft(plan, lighting.uniforms) : plan.design.isRoof ? createWater(plan, lighting.uniforms) : null;
  if (special) (plan.design.isRoof ? group : roofGroup).add(special);
  const cap = (group.getObjectByName("cap") ?? null) as Mesh | null;
  if (cap) cap.visible = false;
  group.add(roofGroup, ladderGroup);
  if (!plan.design.isRoof) {
    const glass = new Mesh(buildFloorGlass(profile, plan.level), materials.glass);
    glass.name = "cam";
    glass.renderOrder = 2;
    meshes.push(glass);
    group.add(glass);
  }
  yield;

  const crowd = yield* layoutBooks(plan, random);
  let books: InstancedMesh | null = null;
  if (crowd.count > 0) {
    const geometry = createBookGeometry();
    geometry.setAttribute("aBook", new InstancedBufferAttribute(crowd.details, 2));
    books = new InstancedMesh(geometry, materials.books, crowd.count);
    books.instanceMatrix = new InstancedBufferAttribute(crowd.matrices, 16);
    books.instanceColor = new InstancedBufferAttribute(crowd.colors, 3);
    books.name = "kitaplar";
    books.frustumCulled = false;
    group.add(books);
  }
  const covers = new InstancedMesh(createCoverGeometry(plan.anchors.length), materials.covers, plan.anchors.length);
  covers.name = "kapaklar";
  covers.setColorAt(0, new Color());
  covers.count = 0;
  covers.frustumCulled = false;
  group.add(covers);
  yield;

  const drapes = createCurtains(plan, materials.linen as MeshStandardMaterial);
  const fire = createFire(plan, lighting.uniforms.uDissolve);
  group.add(...drapes.curtains.map((curtain) => curtain.mesh), fire.group);
  group.matrixAutoUpdate = false;
  group.updateMatrixWorld(true);

  const ladder: Ladder = { value: 0, goal: 0 };
  let clock: number | null = null;

  return {
    plan, group, roofGroup, cap, ladder, walkGrid, lighting, materials, fire, books, covers, crowd,
    curtains: drapes.curtains,
    update: (time, pixelScale) => {
      lighting.update(time);
      fire.update(time, pixelScale);
      drapes.update(time);
      const delta = clock === null ? 0 : Math.min(0.1, time - clock);
      clock = time;
      for (const { object, speed } of turning) object.rotation.y = time * speed;
      ladder.goal = Math.min(LADDER_TRAVEL, Math.max(-LADDER_TRAVEL, ladder.goal));
      ladder.value += (ladder.goal - ladder.value) * (1 - Math.exp(-delta * LADDER_SPEED));
      ladderGroup.rotation.y = -ladder.value;
    },
    dispose: () => {
      meshes.forEach((mesh) => mesh.geometry.dispose());
      special?.geometry.dispose();
      (special?.material as Material | undefined)?.dispose();
      books?.geometry.dispose();
      books?.dispose();
      covers.geometry.dispose();
      covers.dispose();
      lighting.uniforms.uShade.value?.dispose();
      drapes.dispose();
      fire.dispose();
      materials.dispose();
    },
  };
}
