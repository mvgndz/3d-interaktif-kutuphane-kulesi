import { CatmullRomCurve3, Color, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material } from "three";
import type { Random } from "../scene/random";
import { MeshBuilder } from "../scene/tower/mesh-builder";

type OliveOptions = { leaves: number; leafLength: number; leafWidth: number; /** Gövde kesitindeki kenar sayısı. */ sides: number; /** Taş saksının yarıçapı; yoksa toprakta büyür. */ pot?: number };

/** aMeta.y: 0 kabuk, 1 yaprak, 2 taş saksı, 3 toprak. Gölgelendiricisi shaders/foliage.ts. */
const KIND = { bark: 0, leaf: 1, stone: 2, soil: 3 };
const UP = new Vector3(0, 1, 0);

/** Eğri boyunca incelen, hafif burulan dal. */
function limb(builder: MeshBuilder, points: Vector3[], from: number, to: number, sides: number) {
  const curve = new CatmullRomCurve3(points, false, "centripetal");
  const rows = Math.max(3, points.length * 3);
  const { normals, binormals } = curve.computeFrenetFrames(rows, false);
  builder.grid(sides, rows, (column, row, position, normal) => {
    const share = row / rows;
    const angle = (column / sides) * Math.PI * 2 + share * 1.4;
    // Yaşlı zeytin gövdesinin boğumları.
    const knot = 1 + 0.16 * Math.sin(angle * 2 + share * 9) + 0.1 * Math.sin(angle * 3 - share * 14);
    const radius = (from + (to - from) * share ** 0.8) * knot;
    normal.copy(normals[row]!).multiplyScalar(Math.cos(angle)).addScaledVector(binormals[row]!, Math.sin(angle));
    curve.getPoint(share, position).addScaledVector(normal, radius);
    return [column, share];
  }, { kind: KIND.bark });
  return curve;
}

/**
 * Heykelsi zeytin ağacı: çatallanan kıvrık gövde, uçlarda gümüşi yaprak kartları. Yaprakların normali taç
 * merkezinden dışa karışır; kartlar düz değil, hacimli bir kütle gibi ışık alır.
 */
export function createOliveGeometry(random: Random, { leaves, leafLength, leafWidth, sides, pot }: OliveOptions): BufferGeometry {
  const builder = new MeshBuilder();
  const base = pot ? 0.62 : 0;
  if (pot) {
    const profile = [[pot * 0.72, 0], [pot * 0.95, 0.08], [pot * 1.02, 0.4], [pot, 0.6], [pot * 1.06, 0.62], [pot * 1.06, 0.68], [pot * 0.9, 0.68], [pot * 0.9, 0.6]] as const;
    for (let i = 0; i < profile.length - 1; i += 1) {
      const [[r0, h0], [r1, h1]] = [profile[i]!, profile[i + 1]!];
      builder.grid(20, 1, (column, row, position, normal) => {
        const angle = (column / 20) * Math.PI * 2;
        const r = row ? r1 : r0;
        position.set(Math.cos(angle) * r, row ? h1 : h0, Math.sin(angle) * r);
        const inward = i >= 6 ? -1 : 1;
        normal.set(Math.cos(angle) * (h1 - h0 || 0.001) * inward, (r0 - r1) * inward || 0, Math.sin(angle) * (h1 - h0 || 0.001) * inward).normalize();
        if (h0 === h1) normal.set(0, 1, 0);
        return [column, row];
      }, { kind: KIND.stone });
    }
    builder.grid(20, 1, (column, row, position, normal) => {
      const angle = (column / 20) * Math.PI * 2;
      position.set(Math.cos(angle) * pot * 0.9 * row, 0.6, Math.sin(angle) * pot * 0.9 * row);
      normal.copy(UP);
      return [column, row];
    }, { kind: KIND.soil });
  }

  const sway = random.range(-0.16, 0.16);
  const fork = new Vector3(sway, base + random.range(0.75, 0.95), random.range(-0.14, 0.14));
  limb(builder, [new Vector3(0, base - 0.05, 0), new Vector3(-sway * 0.7, base + 0.3, 0.05), new Vector3(sway * 0.5, base + 0.6, -0.04), fork], 0.12, 0.075, sides);
  const tips: { curve: CatmullRomCurve3; weight: number }[] = [];
  const limbs = 4;
  for (let i = 0; i < limbs; i += 1) {
    const angle = (i / limbs) * Math.PI * 2 + random.range(-0.35, 0.35);
    const reach = random.range(0.42, 0.78);
    const rise = random.range(0.75, 1.2);
    const end = fork.clone().add(new Vector3(Math.cos(angle) * reach, rise, Math.sin(angle) * reach));
    const bend = fork.clone().lerp(end, 0.5).add(new Vector3(Math.cos(angle + 1.2) * 0.14, -0.12, Math.sin(angle + 1.2) * 0.14));
    tips.push({ curve: limb(builder, [fork.clone().addScaledVector(UP, -0.05), bend, end], 0.055, 0.022, Math.max(4, sides - 2)), weight: 1 });
    for (let k = 0; k < 2; k += 1) {
      const turn = angle + random.range(-1.1, 1.1);
      const start = tips[i * 3]!.curve.getPoint(random.range(0.45, 0.8));
      const twig = start.clone().add(new Vector3(Math.cos(turn) * random.range(0.3, 0.5), random.range(0.18, 0.5), Math.sin(turn) * random.range(0.3, 0.5)));
      tips.push({ curve: limb(builder, [start, start.clone().lerp(twig, 0.5).add(new Vector3(0, 0.06, 0)), twig], 0.02, 0.008, 4), weight: 0.8 });
    }
  }

  const centre = fork.clone().add(new Vector3(0, 0.75, 0));
  const [direction, side, outward, at, normal] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < leaves; i += 1) {
    const { curve } = tips[i % tips.length]!;
    curve.getPoint(0.35 + 0.65 * Math.sqrt(random.next()), at);
    const spread = 0.3;
    at.add(outward.set(random.range(-spread, spread), random.range(-spread * 0.7, spread * 0.8), random.range(-spread, spread)));
    outward.copy(at).sub(centre).normalize();
    direction.copy(outward).add(new Vector3(random.range(-0.9, 0.9), random.range(-0.55, 0.75), random.range(-0.9, 0.9))).normalize();
    side.copy(direction).cross(new Vector3(random.range(-1, 1), 1, random.range(-1, 1))).normalize();
    normal.copy(side).cross(direction).normalize();
    if (normal.dot(outward) < 0) normal.negate();
    normal.lerp(outward, 0.55).normalize();
    const [length, width] = [leafLength * random.range(0.75, 1.25), leafWidth * random.range(0.8, 1.2)];
    // Yaprağın üstü koyu, altı gümüşi; ton vertex renginde taşınır.
    const tone = random.range(0.7, 1.3);
    const silver = random.chance(0.3) ? 1 : 0;
    const color = new Color(tone, silver, 0);
    const start = at.clone();
    const [along, across, facing] = [direction.clone(), side.clone(), normal.clone()];
    // Baklava biçimli tek dörtgen: uçlar sivri, ortası geniş.
    builder.grid(1, 1, (column, row, position, n) => {
      const [reach, half] = column === row ? [column, 0] : [0.46, column ? 0.62 : -0.62];
      position.copy(start).addScaledVector(along, reach * length).addScaledVector(across, half * width).addScaledVector(facing, column === row ? -length * 0.05 : 0);
      n.copy(facing);
      return [column, row];
    }, { kind: KIND.leaf, color });
  }
  return builder.build();
}

export type TreeSpot = { x: number; y: number; z: number; scale: number; turn: number };

export function plantTrees(geometry: BufferGeometry, material: Material, spots: readonly TreeSpot[]): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, spots.length);
  const [matrix, turn] = [new Matrix4(), new Quaternion()];
  spots.forEach(({ x, y, z, scale, turn: angle }, i) => mesh.setMatrixAt(i, matrix.compose(new Vector3(x, y, z), turn.setFromAxisAngle(UP, angle), new Vector3(scale, scale, scale))));
  mesh.frustumCulled = false;
  return mesh;
}
