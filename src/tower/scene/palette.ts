import { Color, Vector3 } from "three";

export const EXPOSURE = 1.08;

export const HEX = {
  zenith: "#090f1d",
  horizon: "#141f33",
  haze: "#1d273a",
  windowWarm: "#f4c886",
  windowAmber: "#e8a85a",
  bronze: "#b89b62",
  strip: "#ffd396",
  brass: "#c5a467",
  travertine: "#cfc5b4",
  walnut: "#3b2618",
  walnutLight: "#513624",
  boucle: "#efe8da",
} as const;

/** three.js'teki ACESFilmicToneMapping'in birebir karşılığı (doğrusal girdi, doğrusal çıktı). */
function aces([r, g, b]: [number, number, number]): [number, number, number] {
  const k = EXPOSURE / 0.6;
  const fit = (v: number) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const x = fit((0.59719 * r + 0.35458 * g + 0.04823 * b) * k);
  const y = fit((0.076 * r + 0.90834 * g + 0.01566 * b) * k);
  const z = fit((0.0284 * r + 0.13383 * g + 0.83777 * b) * k);
  return [1.60475 * x - 0.53108 * y - 0.07367 * z, -0.10208 * x + 1.10813 * y - 0.00605 * z, -0.00327 * x - 0.07276 * y + 1.07602 * z];
}

/**
 * ACES karanlık tonları belirgin biçimde ezer; paleti olduğu gibi vermek geceyi siyaha boğar.
 * Bu işlev, ton eşlemeden SONRA verilen onaltılık renge denk düşecek sahne rengini bulur.
 */
export function graded(hex: string, gain = 1): Color {
  const target = new Color(hex).toArray() as [number, number, number];
  const value: [number, number, number] = [...target];
  for (let step = 0; step < 48; step += 1) {
    const out = aces(value);
    for (let i = 0; i < 3; i += 1) value[i] = Math.min(8, Math.max(1e-5, value[i]! * (Math.max(target[i]!, 1e-5) / Math.max(out[i]!, 1e-5)) ** 0.7));
  }
  return new Color(value[0] * gain, value[1] * gain, value[2] * gain);
}

export const toVector = (color: Color) => new Vector3(color.r, color.g, color.b);
export const linear = (hex: string, gain = 1) => new Color(hex).multiplyScalar(gain);
