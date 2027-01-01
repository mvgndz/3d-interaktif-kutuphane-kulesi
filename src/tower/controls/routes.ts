import { MathUtils, Vector3 } from "three";
import type { FloorPlan } from "../scene/interior/plan";

const TAU = Math.PI * 2;
const turnTo = (from: number, to: number) => MathUtils.euclideanModulo(to - from + Math.PI, TAU) - Math.PI;
const angleOf = ({ x, z }: { x: number; z: number }) => Math.atan2(z, x);
const polar = (theta: number, radius: number, y: number) => new Vector3(Math.cos(theta) * radius, y, Math.sin(theta) * radius);

/** Oda içinde yer değiştirirken gözün yüksekliği: kaidelerin üstünde, bar sarkıtlarının altında. */
const CRUISE_HEIGHT = 1.9;
/** Uçuş, giriş camının önünde bu uzaklıkta düzleşir ve cama dik girer. */
const APPROACH = 9;

/** Halkada güvenli yarıçap: genelde orta hat, salonda şömine ile raflar arası. */
function clearRadius({ frame, design, pavilion }: FloorPlan, theta: number): number {
  // Çatıda köşkün içinden değil, saçağın hemen dışındaki terastan dolaşılır.
  if (pavilion) return Math.min(pavilion + 0.75, frame.outer(theta) - 0.4);
  const phi = turnTo(0, design.hand * (theta - frame.theta(0)));
  const inSalon = MathUtils.smoothstep(0.75 - Math.abs(phi - 0.05), 0, 0.3);
  const width = frame.outer(theta) - frame.inner;
  return frame.inner + MathUtils.lerp(width * 0.52, 0.8, inSalon);
}

/** Çekirdeğin çevresinden dolaşan iç yol; uçlar dâhildir. */
export function insideRoute(plan: FloorPlan, from: Vector3, to: Vector3): Vector3[] {
  const start = angleOf(from);
  const turn = turnTo(start, angleOf(to));
  const count = Math.max(1, Math.ceil(Math.abs(turn) / 0.42));
  const middle = Array.from({ length: count - 1 }, (_, i) => {
    const t = (i + 1) / count;
    const theta = start + turn * t;
    return polar(theta, clearRadius(plan, theta), plan.frame.y + CRUISE_HEIGHT);
  });
  return [from.clone(), ...middle, to.clone()];
}

/** Cam levhanın dışındaki, tam içindeki ve arkasındaki noktalar; dıştan içe sıralı. */
export function portalPoints({ portal }: FloorPlan): Vector3[] {
  const at = (distance: number, lift: number) => new Vector3(portal.x + portal.normal.x * distance, portal.y + lift, portal.z + portal.normal.z * distance);
  return [at(APPROACH, 0.55), at(2.6, 0.06), at(0, 0), at(-1.25, -0.02)];
}

/** Dışarıdaki bir noktadan giriş camının önüne: kulenin çevresinden, cepheye değmeden dolanır. */
export function outsideRoute(from: Vector3, gate: Vector3): Vector3[] {
  const [start, startRadius, endRadius] = [angleOf(from), Math.hypot(from.x, from.z), Math.hypot(gate.x, gate.z)];
  const turn = turnTo(start, angleOf(gate));
  const count = Math.max(2, Math.ceil(Math.abs(turn) / 0.5));
  const middle = Array.from({ length: count - 1 }, (_, i) => {
    const t = (i + 1) / count;
    // Dönüş bitmeden kuleye fazla yaklaşılmaz.
    const radius = Math.max(endRadius + (startRadius - endRadius) * (1 - t) ** 1.5, endRadius + Math.abs(turn) * (1 - t) * 5);
    return polar(start + turn * t, radius, MathUtils.lerp(from.y, gate.y, MathUtils.smoothstep(t, 0, 1)));
  });
  return [from.clone(), ...middle];
}
