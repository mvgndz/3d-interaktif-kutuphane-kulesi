import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Mesh, Points, Quaternion, SphereGeometry, Vector3, type Material, type ShaderMaterial } from "three";
import { createOliveGeometry, plantTrees, type TreeSpot } from "../../props/olive";
import { createRandom, type Random } from "../random";
import { createCityLightMaterial, createCityMaterial } from "../shaders/city";
import type { SceneUniforms } from "../shaders/common";
import { createFoliageMaterial } from "../shaders/foliage";
import { createGroundMaterial } from "../shaders/ground";
import { createSkyMaterial } from "../shaders/sky";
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

/** Meydanı çevreleyen zeytinler; giriş yolunun ağzı açık kalır. */
function createTrees(uniforms: SceneUniforms, random: Random): InstancedMesh {
  const spots: TreeSpot[] = [];
  for (let i = 0; i < 40; i += 1) {
    const angle = (i / 40) * Math.PI * 2 + random.range(-0.05, 0.05);
    if (random.chance(0.22)) continue;
    if (Math.abs(((angle - Math.PI / 2 + Math.PI) % (Math.PI * 2)) - Math.PI) < 0.2) continue;
    const radius = random.range(38.5, 43.5);
    spots.push({ x: Math.cos(angle) * radius, y: 0, z: Math.sin(angle) * radius, scale: random.range(1.25, 1.75), turn: random.range(0, Math.PI * 2) });
  }
  return plantTrees(createOliveGeometry(random, { leaves: 300, leafLength: 0.34, leafWidth: 0.15, sides: 5 }), createFoliageMaterial(uniforms), spots);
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
