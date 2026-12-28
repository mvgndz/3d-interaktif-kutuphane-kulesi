import type { FloorFrame } from "./frame";

export type Point = { x: number; z: number };

/**
 * Zemindeki engeller (metre, kule merkezine göre). Faz 3 yürüyüşü bunlarla çarpışır, zemindeki temas
 * gölgeleri de aynı listeden boyanır; görünen mobilya ile çarpılan mobilya hep aynıdır.
 */
export type Collider = { id: string } & (
  | ({ shape: "circle"; radius: number } & Point)
  | ({ shape: "box"; halfWidth: number; halfDepth: number; /** Y ekseni etrafında dönüş. */ rotation: number } & Point)
  /** Merkezi verilen halka dilimi: kavisli koltuk ve tezgâhlar. Açılar dünya açısıdır, `to` > `from`. */
  | ({ shape: "arc"; inner: number; outer: number; from: number; to: number } & Point)
);

const TAU = Math.PI * 2;
const wrap = (angle: number) => ((angle % TAU) + TAU) % TAU;

/** Noktanın engel kenarına işaretli uzaklığı; içerideyse eksi. */
export function distanceTo(collider: Collider, { x, z }: Point): number {
  const [dx, dz] = [x - collider.x, z - collider.z];
  if (collider.shape === "circle") return Math.hypot(dx, dz) - collider.radius;
  if (collider.shape === "box") {
    const [cos, sin] = [Math.cos(collider.rotation), Math.sin(collider.rotation)];
    const qx = Math.abs(dx * cos - dz * sin) - collider.halfWidth;
    const qz = Math.abs(dx * sin + dz * cos) - collider.halfDepth;
    return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
  }
  const middle = (collider.inner + collider.outer) / 2;
  const half = (collider.outer - collider.inner) / 2;
  const span = collider.to - collider.from;
  const angle = wrap(Math.atan2(dz, dx) - collider.from);
  if (angle <= span) return Math.abs(Math.hypot(dx, dz) - middle) - half;
  // Uçlar yuvarlaktır.
  const end = angle - span < TAU - angle ? collider.to : collider.from;
  return Math.hypot(dx - Math.cos(end) * middle, dz - Math.sin(end) * middle) - half;
}

/** Yürünebilir halkanın iç ve dış sınırı ile en yakın engele olan pay (m). Eksi değer: oraya basılamaz. */
export function clearance(frame: FloorFrame, colliders: readonly Collider[], point: Point): number {
  const radius = Math.hypot(point.x, point.z);
  const theta = Math.atan2(point.z, point.x);
  return colliders.reduce((least, collider) => Math.min(least, distanceTo(collider, point)), Math.min(radius - frame.inner, frame.outer(theta) - radius));
}
