import { CylinderGeometry, Matrix4, SphereGeometry, Vector3, type BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { MeshBuilder, Style } from "../../tower/mesh-builder";

/** Doku koordinatlarını metreye çevirir: her köşe, baktığı eksene göre düz izdüşüm alır. */
export function metric<T extends BufferGeometry>(geometry: T): T {
  const [position, normal, uv] = [geometry.getAttribute("position"), geometry.getAttribute("normal"), geometry.getAttribute("uv")];
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [nx, ny, nz] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    if (ny >= nx && ny >= nz) uv.setXY(i, x, z);
    else if (nx >= nz) uv.setXY(i, z, y);
    else uv.setXY(i, x, y);
  }
  return geometry;
}

/** Kenarı hafif kırık kutu; keskin köşe ışık tutmaz ve maket gibi görünür. */
export const slab = (width: number, height: number, depth: number, radius = 0.012, segments = 1) =>
  metric(new RoundedBoxGeometry(width, height, depth, segments, Math.min(radius, width / 2.01, height / 2.01, depth / 2.01)));

export const rod = (radius: number, height: number, sides = 8, top = radius) => metric(new CylinderGeometry(top, radius, height, sides));

/** Dolgun yastık: ortası şişkin, köşeleri çekik. */
export function pillow(width: number, height: number, thickness: number): BufferGeometry {
  const geometry = new SphereGeometry(1, 28, 16);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    // Süper elips: küreyi kareye yaklaştırır, köşeleri inceltir.
    const flat = Math.max(1e-4, (Math.abs(x) ** 7 + Math.abs(y) ** 7) ** (1 / 7));
    const round = Math.max(1e-4, Math.hypot(x, y));
    const stretch = round / flat;
    const pinch = 1 - 0.05 * (1 - (2 * Math.abs(x * y)) ** 2);
    position.setXYZ(i, x * stretch * width * 0.5 * pinch, y * stretch * height * 0.5 * pinch, Math.sign(z) * Math.abs(z) ** 1.35 * thickness * 0.5);
  }
  geometry.computeVertexNormals();
  return metric(geometry);
}

export type ArcSolid = {
  x?: number;
  z?: number;
  /** Alt kot. */
  y: number;
  radius: number;
  width: number;
  height: number;
  from: number;
  to: number;
  corner?: number;
  /** Uçlar yarım daire döner; kapalıysa düz kesilir. */
  isRounded?: boolean;
  /** Üst yüzeyin ortadaki kabarıklığı. */
  crown?: number;
};

type ProfilePoint = { a: number; b: number; na: number; nb: number; run: number };

function roundedProfile(width: number, height: number, corner: number, crown: number): ProfilePoint[] {
  const r = Math.min(corner, width / 2 - 0.001, height / 2 - 0.001);
  const points: ProfilePoint[] = [];
  const push = (a: number, b: number, na: number, nb: number) => {
    const last = points.at(-1);
    points.push({ a, b, na, nb, run: last ? last.run + Math.hypot(a - last.a, b - last.b) : 0 });
  };
  const steps = 4;
  const corners = [[width / 2 - r, r, -90], [width / 2 - r, height - r, 0], [-width / 2 + r, height - r, 90], [-width / 2 + r, r, 180]] as const;
  corners.forEach(([ca, cb, start], index) => {
    for (let i = 0; i <= steps; i += 1) {
      const angle = ((start + (90 * i) / steps) * Math.PI) / 180;
      push(ca + Math.cos(angle) * r, cb + Math.sin(angle) * r, Math.cos(angle), Math.sin(angle));
    }
    if (index === 1 && crown > 0) {
      for (let i = 1; i < 6; i += 1) {
        const t = i / 6;
        push((width / 2 - r) * (1 - 2 * t), height + crown * Math.sin(Math.PI * t), 0, 1);
      }
    }
  });
  const first = points[0]!;
  push(first.a, first.b, first.na, first.nb);
  return points;
}

/** Yuvarlak kesitli kavisli gövde: koltuk minderi, tezgâh, şömine taşı. */
export function arcSolid(builder: MeshBuilder, solid: ArcSolid, style: Style): void {
  const { x = 0, z = 0, y, radius, width, height, from, to, corner = 0.02, isRounded = false, crown = 0 } = solid;
  const profile = roundedProfile(width, height, corner, crown);
  const rows = profile.length - 1;
  // Büyük kavis uzunluğa, küçük kavis açıya göre bölünür; berjer de şömine de köşeli kalmaz.
  const columns = Math.max(3, Math.ceil(((to - from) * radius) / 0.14), Math.ceil(((to - from) / (Math.PI * 2)) * 52));
  builder.grid(columns, rows, (column, row, position, normal) => {
    const theta = from + ((to - from) * column) / columns;
    const { a, b, na, nb, run } = profile[row]!;
    const [cos, sin] = [Math.cos(theta), Math.sin(theta)];
    position.set(x + cos * (radius + a), y + b, z + sin * (radius + a));
    normal.set(cos * na, nb, sin * na);
    return [theta * radius, run];
  }, style);
  if (to - from > Math.PI * 1.99) return;

  for (const [theta, side] of [[from, -1], [to, 1]] as const) {
    const out = new Vector3(Math.cos(theta), 0, Math.sin(theta));
    const along = new Vector3(-Math.sin(theta), 0, Math.cos(theta)).multiplyScalar(side);
    const centre = out.clone().multiplyScalar(radius).add(new Vector3(x, y, z));
    const half = profile.slice(0, -1).filter((point) => point.a >= -1e-6 && !(point.b < height / 2 && point.a < 1e-6));
    if (isRounded) {
      // Kesitin dış yarısı, uçtaki düşey eksen etrafında yarım tur döner; tavan ve taban merkezde kapanır.
      const outline: ProfilePoint[] = [{ a: 0, b: 0, na: 0, nb: -1, run: 0 }, ...half.filter((point) => point.a > 1e-6 || point.b > height / 2), { a: 0, b: height + crown, na: 0, nb: 1, run: 1 }];
      builder.grid(16, outline.length - 1, (column, row, position, normal) => {
        const turn = (column / 16) * Math.PI;
        const direction = out.clone().multiplyScalar(Math.cos(turn)).addScaledVector(along, Math.sin(turn));
        const { a, b, na, nb } = outline[row]!;
        position.copy(centre).addScaledVector(direction, a).setY(y + b);
        normal.copy(direction).multiplyScalar(na).setY(nb);
        return nb > 0.6 ? [position.x, position.z] : [turn * width * 0.5, b];
      }, style);
    } else {
      builder.grid(rows, 1, (column, row, position, normal) => {
        const { a, b } = profile[column]!;
        position.copy(centre).addScaledVector(out, row ? 0 : a).setY(y + (row ? height / 2 : b));
        normal.copy(along);
        return row ? [0, height / 2] : [a, b];
      }, style);
    }
  }
}

const matrix = new Matrix4();
const lean = new Matrix4();
/** Yüzü `theta` yönüne bakacak biçimde konumlandırır; `pitch` geriye yatırır. */
export function facing(x: number, y: number, z: number, theta: number, pitch = 0): Matrix4 {
  matrix.makeRotationY(Math.PI / 2 - theta);
  if (pitch) matrix.multiply(lean.makeRotationX(pitch));
  return matrix.setPosition(x, y, z);
}

/** Yerel eksenlerinden biri iki nokta arasına uzanan çubuk. */
export function strut(builder: MeshBuilder, from: Vector3, to: Vector3, radius: number, style: Style, sides = 6) {
  const direction = to.clone().sub(from);
  const length = direction.length();
  const up = new Vector3(0, 1, 0);
  const turn = new Matrix4();
  const axis = up.clone().cross(direction).normalize();
  if (axis.lengthSq() > 0.5) turn.makeRotationAxis(axis, up.angleTo(direction));
  builder.add(rod(radius, length, sides), turn.setPosition(from.clone().add(to).multiplyScalar(0.5)), style);
}
