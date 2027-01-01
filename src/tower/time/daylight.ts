import { Color, MathUtils, Vector3 } from "three";
import { graded, HEX, linear } from "../scene/palette";

/**
 * Günün dört karesi. Gökyüzü renkleri ton eşlemeden sonra görünecek onaltılık değerlerdir; ışıklar doğrusaldır.
 * Yeni bir ışık eklerken sahneye three.js lambası değil buraya bir alan ekleyin.
 */
type Frame = {
  at: number;
  /** Ufuk çizgisi ve uzak pus; gökyüzünün orta bandı; tepe. */
  haze: Color;
  horizon: Color;
  zenith: Color;
  hazeDensity: number;
  /** Güneşin (gece ayın) yönü: pusula açısı ve yüksekliği (derece). */
  azimuth: number;
  elevation: number;
  /** Doğrudan ışık. */
  sun: Color;
  /** Güneşin ufukta yaydığı parıltı ve karşı göğün soğuması. */
  glow: Color;
  cool: Color;
  /** Gölgeleri dolduran gök ışığı. */
  sky: Color;
  /** 0 gündüz, 1 gece: şehir pencereleri, sokaklar, köprü, yıldızlar. */
  night: number;
  /** İç mekân lambalarının payı. */
  lamp: number;
  /** Oniks duvarın arkasındaki ışık. */
  onyx: number;
  /** Parlama eşiği: gündüz göğü parlamaz, yalnızca ışık kaynakları parlar. */
  bloom: number;
};

const rgb = (r: number, g: number, b: number, gain = 1) => new Color(r * gain, g * gain, b * gain);

const FRAMES: readonly [Frame, Frame, Frame, Frame] = [
  {
    at: 0, haze: graded("#e6eef6", 0.72), horizon: graded("#b9d3ec", 0.8), zenith: graded("#6a9bd0", 0.85), hazeDensity: 0.00105, azimuth: 236, elevation: 41,
    sun: rgb(1, 0.92, 0.79, 1.5), glow: rgb(1, 0.95, 0.85, 0.16), cool: rgb(0.96, 0.98, 1), sky: rgb(0.48, 0.6, 0.78, 0.62), night: 0, lamp: 0.42, onyx: 0.5, bloom: 3.4,
  },
  {
    at: 0.5, haze: graded("#f4b878", 0.72), horizon: graded("#cfae9c", 0.74), zenith: graded("#4f78b0", 0.84), hazeDensity: 0.0012, azimuth: 268, elevation: 15,
    sun: rgb(1, 0.62, 0.29, 2.15), glow: rgb(1, 0.5, 0.16, 1.05), cool: rgb(0.5, 0.67, 1), sky: rgb(0.33, 0.44, 0.7, 0.58), night: 0.16, lamp: 0.74, onyx: 0.78, bloom: 2.1,
  },
  {
    at: 0.72, haze: graded("#cf8548", 0.62), horizon: graded("#5d4c66", 0.8), zenith: graded("#13203a", 1.05), hazeDensity: 0.00165, azimuth: 283, elevation: 1.6,
    sun: rgb(1, 0.4, 0.14, 0.5), glow: rgb(1, 0.4, 0.1, 0.85), cool: rgb(0.3, 0.42, 0.72), sky: rgb(0.16, 0.2, 0.36, 0.5), night: 0.74, lamp: 0.95, onyx: 1, bloom: 1.25,
  },
  {
    at: 1, haze: graded(HEX.haze), horizon: graded(HEX.horizon), zenith: graded("#090f1e"), hazeDensity: 0.00205, azimuth: 304, elevation: 36,
    sun: rgb(0.62, 0.72, 0.9, 0.16), glow: rgb(0, 0, 0), cool: rgb(1, 1, 1), sky: graded("#1a2538", 1.55), night: 1, lamp: 1, onyx: 1.25, bloom: 1,
  },
];

export type Daylight = {
  haze: Vector3; horizon: Vector3; zenith: Vector3; sun: Vector3; glow: Vector3; cool: Vector3; sky: Vector3; direction: Vector3;
  /** Gökte görünen diskin yönü ve rengi; batınca ay devralır. */
  hazeDensity: number; night: number; lamp: number; onyx: number; bloom: number; isMoon: boolean;
};

/** Güneş batınca ışık söner, ay aynı uniform üzerinden yavaşça doğar. */
const MOONRISE = 0.83;

export const createDaylight = (): Daylight => ({
  haze: new Vector3(), horizon: new Vector3(), zenith: new Vector3(), sun: new Vector3(), glow: new Vector3(), cool: new Vector3(), sky: new Vector3(), direction: new Vector3(0, 1, 0),
  hazeDensity: 0, night: 0, lamp: 1, onyx: 1, bloom: 1, isMoon: false,
});

/** Pusula açısı kuzeyden (-Z) saat yönündedir. */
export const directionOf = (azimuth: number, elevation: number, out: Vector3) => {
  const [a, e] = [MathUtils.degToRad(azimuth), MathUtils.degToRad(elevation)];
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};

/** Verilen anın ışığını `out` üzerine yazar; her karede çağrılabilir, bellek ayırmaz. */
export function sampleDaylight(time: number, out: Daylight): Daylight {
  const t = MathUtils.clamp(time, 0, 1);
  const index = t >= FRAMES[2].at ? 2 : t >= FRAMES[1].at ? 1 : 0;
  const [a, b] = [FRAMES[index]!, FRAMES[index + 1]!];
  const share = (t - a.at) / (b.at - a.at);
  const mix = (from: number, to: number) => from + (to - from) * share;
  const color = (name: "haze" | "horizon" | "zenith" | "sun" | "glow" | "cool" | "sky", target: Vector3) => target.set(mix(a[name].r, b[name].r), mix(a[name].g, b[name].g), mix(a[name].b, b[name].b));
  for (const name of ["haze", "horizon", "zenith", "glow", "cool", "sky"] as const) color(name, out[name]);
  out.hazeDensity = mix(a.hazeDensity, b.hazeDensity);
  out.night = mix(a.night, b.night);
  out.lamp = mix(a.lamp, b.lamp);
  out.onyx = mix(a.onyx, b.onyx);
  out.bloom = mix(a.bloom, b.bloom);
  out.isMoon = t > MOONRISE;
  if (index < 2) {
    color("sun", out.sun);
    directionOf(mix(a.azimuth, b.azimuth), mix(a.elevation, b.elevation), out.direction);
  } else if (!out.isMoon) {
    const fade = (t - a.at) / (MOONRISE - a.at);
    out.sun.set(a.sun.r, a.sun.g, a.sun.b).multiplyScalar(1 - fade);
    directionOf(a.azimuth + fade * 4, a.elevation - fade * 6, out.direction);
  } else {
    const rise = (t - MOONRISE) / (1 - MOONRISE);
    out.sun.set(b.sun.r, b.sun.g, b.sun.b).multiplyScalar(rise);
    directionOf(b.azimuth, b.elevation * (0.55 + 0.45 * rise), out.direction);
  }
  return out;
}

/** Sokak ve pencere ışığının tam gecedeki rengi. */
export const STREET_LIGHT = linear(HEX.windowAmber);
