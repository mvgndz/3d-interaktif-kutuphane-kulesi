import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Mesh, Points, Quaternion, SphereGeometry, Vector3, type Material, type ShaderMaterial } from "three";
import { createRandom, type Random } from "../random";
import { createCityLightMaterial, createCityMaterial } from "../shaders/city";
import type { SceneUniforms } from "../shaders/common";
import { createFoliageMaterial } from "../shaders/foliage";
import { createGroundMaterial } from "../shaders/ground";
import { createSkyMaterial } from "../shaders/sky";
import { MeshBuilder } from "../tower/mesh-builder";
import { BRIDGE, bridgeParts, CITY_ANGLE, layoutCity, layoutLights, type Building, type CityLight } from "./layout";

const UP = new Vector3(0, 1, 0);

function createBuildings(buildings: Building[], uniforms: SceneUniforms): InstancedMesh {
  const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  // Alt yüz hiç görünmez.
  const index = [...box.getIndex()!.array];
  box.setIndex([...index.slice(0, 18), ...index.slice(24)]);
  const mesh = new InstancedMesh(box, createCityMaterial(uniforms), buildings.length);
  const [matrix, turn, bridgeTurn] = [new Matrix4(), new Quaternion().setFromAxisAngle(UP, -CITY_ANGLE), new Quaternion().setFromAxisAngle(UP, -Math.atan2(BRIDGE.to.z - BRIDGE.from.z, BRIDGE.to.x - BRIDGE.from.x))];
  const [position, scale] = [new Vector3(), new Vector3()];
  const style = new Float32Array(buildings.length * 2);
  buildings.forEach((item, i) => {
    matrix.compose(position.set(item.x, item.height < 0 ? BRIDGE.deck : 0, item.z), item.depth === 13 ? bridgeTurn : turn, scale.set(item.width, Math.abs(item.height), item.depth));
    mesh.setMatrixAt(i, matrix);
    style.set([Math.floor(item.seed * 997) / 1000, item.windows ? 1 : 0], i * 2);
  });
  mesh.geometry.setAttribute("aStyle", new InstancedBufferAttribute(style, 2));
  mesh.frustumCulled = false;
  return mesh;
}

/** Güverte tek uzun kutudur; eksi yükseklik güverte kotundan başlatır. */
const bridgeDeck = (): Building => {
  const [dx, dz] = [BRIDGE.to.x - BRIDGE.from.x, BRIDGE.to.z - BRIDGE.from.z];
  return { x: BRIDGE.from.x + dx / 2, z: BRIDGE.from.z + dz / 2, width: Math.hypot(dx, dz), depth: 13, height: -1.6, base: 0, seed: 0, windows: false };
};

function createLights(lights: CityLight[], material: ShaderMaterial): Points {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(lights.flatMap(({ x, y, z }) => [x, y, z]), 3));
  geometry.setAttribute("aColor", new Float32BufferAttribute(lights.flatMap(({ color }) => color), 3));
  geometry.setAttribute("aLight", new Float32BufferAttribute(lights.flatMap(({ size, blink }) => [size, blink]), 2));
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

/** Çınar benzeri, birkaç öbekten oluşan yaprak kütlesi. */
function createTreeGeometry(random: Random): BufferGeometry {
  const builder = new MeshBuilder();
  const matrix = new Matrix4();
  builder.add(new CylinderGeometry(0.07, 0.13, 1.9, 6).translate(0, 0.95, 0), matrix.identity(), { kind: 0 });
  for (let i = 0; i < 7; i += 1) {
    const blob = new IcosahedronGeometry(random.range(0.62, 0.95), 1);
    const position = blob.getAttribute("position");
    const p = new Vector3();
    for (let v = 0; v < position.count; v += 1) {
      p.fromBufferAttribute(position, v);
      const bump = 1 + 0.13 * Math.sin(p.x * 7.1 + i) * Math.sin(p.y * 6.3 + i * 2) + 0.07 * Math.sin(p.z * 11.7 + p.x * 9);
      position.setXYZ(v, p.x * bump, p.y * bump * 0.86, p.z * bump);
    }
    const angle = (i / 6) * Math.PI * 2;
    const reach = i === 6 ? 0 : random.range(0.5, 0.85);
    matrix.makeTranslation(Math.cos(angle) * reach, 2.35 + (i === 6 ? 0.75 : random.range(-0.2, 0.45)), Math.sin(angle) * reach);
    builder.add(blob, matrix, { kind: 1 });
  }
  return builder.build();
}

function createTrees(uniforms: SceneUniforms, random: Random): InstancedMesh {
  const spots: { x: number; z: number; scale: number }[] = [];
  for (let i = 0; i < 40; i += 1) {
    const angle = (i / 40) * Math.PI * 2 + random.range(-0.05, 0.05);
    if (random.chance(0.22)) continue;
    // Giriş yolunun ağzı açık kalır.
    if (Math.abs(((angle - Math.PI / 2 + Math.PI) % (Math.PI * 2)) - Math.PI) < 0.2) continue;
    const radius = random.range(38.5, 43.5);
    spots.push({ x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, scale: random.range(0.75, 1.15) });
  }
  const mesh = new InstancedMesh(createTreeGeometry(random), createFoliageMaterial(uniforms), spots.length);
  const [matrix, turn, position, scale] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3()];
  spots.forEach((spot, i) => {
    turn.setFromAxisAngle(UP, random.range(0, Math.PI * 2));
    mesh.setMatrixAt(i, matrix.compose(position.set(spot.x, 0, spot.z), turn, scale.setScalar(spot.scale).multiply(new Vector3(1, random.range(0.92, 1.15), 1))));
  });
  mesh.frustumCulled = false;
  return mesh;
}

export type Skyline = { group: Group; setPixelScale: (scale: number) => void; dispose: () => void };

export function createSkyline(uniforms: SceneUniforms, floorCount: number, roofY: number): Skyline {
  const random = createRandom(1923);
  const buildings = layoutCity(random);
  const lightMaterial = createCityLightMaterial(uniforms);

  const sky = new Mesh(new SphereGeometry(10, 48, 24), createSkyMaterial(uniforms));
  sky.frustumCulled = false;
  sky.renderOrder = 10;
  const ground = new Mesh(new PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), createGroundMaterial(uniforms, floorCount, roofY));
  const lights = createLights(layoutLights(buildings, random), lightMaterial);
  lights.renderOrder = 11;

  const city = createBuildings([...buildings, ...bridgeParts(), bridgeDeck()], uniforms);
  const trees = createTrees(uniforms, random);
  const group = new Group();
  group.add(city, trees, ground, sky, lights);
  return {
    group,
    setPixelScale: (scale) => { lightMaterial.uniforms.uPixelScale!.value = scale; },
    dispose: () => {
      for (const object of [city, trees, ground, sky, lights]) {
        object.geometry.dispose();
        (object.material as Material).dispose();
      }
      city.dispose();
      trees.dispose();
    },
  };
}
