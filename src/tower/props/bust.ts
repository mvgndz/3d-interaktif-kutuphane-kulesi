import { SphereGeometry, type BufferGeometry } from "three";

const bell = (value: number, centre: number, width: number) => Math.exp(-(((value - centre) / width) ** 2));

function displaced(columns: number, rows: number, shape: (x: number, y: number, z: number) => readonly [number, number, number]): BufferGeometry {
  const geometry = new SphereGeometry(1, columns, rows);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i += 1) position.setXYZ(i, ...shape(position.getX(i), position.getY(i), position.getZ(i)));
  geometry.computeVertexNormals();
  // Kürenin dikişinde iki kenarın normali eşitlenir; mermerde çizgi görünmez.
  const normal = geometry.getAttribute("normal");
  for (let row = 0; row <= rows; row += 1) {
    const [a, b] = [row * (columns + 1), row * (columns + 1) + columns];
    const n = [normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)] as const;
    const length = Math.hypot(...n) || 1;
    for (const at of [a, b]) normal.setXYZ(at, n[0] / length, n[1] / length, n[2] / length);
  }
  return geometry;
}

export type BustForm = { beard: number; curl: number; turn: number };

/**
 * Soyut neoklasik silüet: göz ve ağız çizilmez, yalnızca alın, burun sırtı, saç ve sakal kütleleri ışık tutar.
 * Yüz +Z yönündedir, ölçü metredir ve tabanı sıfırdadır.
 */
export function bustGeometries({ beard, curl }: BustForm): BufferGeometry[] {
  const ramp = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
  const head = displaced(72, 54, (x, y, z) => {
    const front = Math.max(0, z);
    // Saç çizgisi alnın üstünden şakaklara, oradan enseye iner.
    const hair = Math.max(ramp(y, 0.42, 0.62), ramp(Math.abs(x), 0.62, 0.86) * ramp(y, -0.45, -0.2), ramp(-z, 0.05, 0.4) * ramp(y, -0.85, -0.55));
    const locks = Math.sin(Math.atan2(x, z) * curl + Math.sin(y * 9) * 1.3) * Math.cos(y * 13 + x * 3);
    let swell = 1 + hair * (0.12 + 0.035 * locks) - ramp(y, 0.55, 1) * 0.1;
    swell += front ** 3 * 0.24 * bell(x, 0, 0.12) * bell(y, -0.12, 0.2);
    swell += front ** 2 * 0.075 * bell(y, 0.2, 0.09) * bell(x, 0, 0.5);
    swell -= front ** 2 * 0.1 * bell(y, 0.05, 0.09) * (bell(x, 0.33, 0.17) + bell(x, -0.33, 0.17));
    swell += front ** 2 * 0.045 * bell(y, -0.12, 0.12) * (bell(x, 0.45, 0.16) + bell(x, -0.45, 0.16));
    const beardMask = beard * ramp(z, -0.25, 0.25) * Math.max(ramp(-y, 0.36, 0.6), ramp(Math.abs(x), 0.5, 0.75) * ramp(-y, 0.05, 0.3));
    swell += beardMask * (0.24 + 0.04 * Math.sin(x * 23 + Math.sin(y * 11) * 1.5));
    const jaw = 1 - 0.2 * ramp(-y, 0.25, 0.95) * (1 - beard);
    return [x * 0.088 * swell * jaw, 0.415 + y * 0.115 * swell, z * 0.1 * swell + 0.012];
  });
  const neck = displaced(28, 10, (x, y, z) => [x * 0.062 * (1.15 - y * 0.2), 0.27 + y * 0.09, z * 0.064 * (1.15 - y * 0.15)]);
  const drape = displaced(72, 34, (x, y, z) => {
    // Sağ omuzdan sola çapraz inen toga kıvrımları.
    const fold = Math.sin((x * 0.8 + y * 1.2) * 13 + Math.sin(x * 5) * 0.6) * 0.02 * ramp(z, -0.6, 0.3) * ramp(1 - Math.abs(y), 0.02, 0.35);
    const shoulder = y > 0 ? 1 - 0.62 * y ** 3 : 1 - 0.3 * y ** 2;
    return [x * 0.235 * shoulder * (1 + fold), Math.max(0, 0.15 + y * 0.145 - Math.abs(x) * 0.018), z * 0.125 * (1 + fold * 2.2)];
  });
  return [head, neck, drape];
}
