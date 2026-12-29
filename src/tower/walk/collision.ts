import { distanceTo, type Collider, type Point } from "../scene/interior/colliders";
import { CURTAIN_DEPTH, type FloorPlan } from "../scene/interior/plan";

/** Yürüyen okurun omuz yarıçapı (m). */
export const BODY = 0.26;
const TAU = Math.PI * 2;

/** Bu yönde ayak basılabilen en iç ve en dış yarıçap: raflar içte, cam ve perde rayı dıştadır. */
export function walkLimits({ frame, furniture }: FloorPlan, theta: number): { inner: number; outer: number } {
  const { from, to } = furniture.curtains;
  const isAtCurtain = (((theta - from) % TAU) + TAU) % TAU < to - from;
  const outer = frame.outer(theta);
  return { inner: frame.inner + BODY, outer: isAtCurtain ? Math.min(outer, frame.plumb(theta) - CURTAIN_DEPTH - BODY / 2) : outer };
}

/** Bedenin en yakın engele payı; eksiyse orada durulamaz. */
export function room(plan: FloorPlan, extra: readonly Collider[], point: Point): number {
  const radius = Math.hypot(point.x, point.z);
  const { inner, outer } = walkLimits(plan, Math.atan2(point.z, point.x));
  let least = Math.min(radius - inner, outer - radius);
  for (const list of [plan.colliders, extra]) for (const collider of list) least = Math.min(least, distanceTo(collider, point) - BODY);
  return least;
}

const EPSILON = 1e-3;

/** Noktayı engellerin dışına iter. Teğet hareket korunur: okur duvara çarpıp durmaz, kenarından kayar. */
export function resolve(plan: FloorPlan, extra: readonly Collider[], point: Point): Point {
  let { x, z } = point;
  for (let round = 0; round < 6; round += 1) {
    let isClear = true;
    for (const list of [plan.colliders, extra]) for (const collider of list) {
      const depth = BODY - distanceTo(collider, { x, z });
      if (depth <= 0) continue;
      isClear = false;
      const gx = distanceTo(collider, { x: x + EPSILON, z }) - distanceTo(collider, { x: x - EPSILON, z });
      const gz = distanceTo(collider, { x, z: z + EPSILON }) - distanceTo(collider, { x, z: z - EPSILON });
      const length = Math.hypot(gx, gz) || 1;
      x += (gx / length) * (depth + EPSILON);
      z += (gz / length) * (depth + EPSILON);
    }
    const radius = Math.hypot(x, z);
    const { inner, outer } = walkLimits(plan, Math.atan2(z, x));
    const held = Math.min(outer, Math.max(inner, radius));
    if (held !== radius) {
      isClear = false;
      x *= held / radius;
      z *= held / radius;
    }
    if (isClear) break;
  }
  return { x, z };
}

/** Hareketi kısa adımlara böler; hızlı yürürken ince bir engelin içinden geçilmez. Sıkışan adım geri alınır. */
export function move(plan: FloorPlan, extra: readonly Collider[], from: Point, dx: number, dz: number): Point {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
  let at = from;
  for (let i = 0; i < steps; i += 1) {
    const next = resolve(plan, extra, { x: at.x + dx / steps, z: at.z + dz / steps });
    if (room(plan, extra, next) < -0.02 && room(plan, extra, at) >= -0.02) return at;
    at = next;
  }
  return at;
}
