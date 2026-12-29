import { Vector3 } from "three";
import type { Kit } from "../scene/interior/kit";
import type { MeshBuilder, Style } from "../scene/tower/mesh-builder";

type Centre = { x: number; y: number; z: number };

/** Tornadan çıkmış gövde: [yarıçap, yükseklik] çiftleri alttan üste. `flutes` yiv sayısıdır. */
export function revolve(builder: MeshBuilder, { x, y, z }: Centre, profile: readonly (readonly [number, number])[], { segments = 28, flutes = 0, depth = 0.012, ...style }: Style & { segments?: number; flutes?: number; depth?: number } = {}) {
  let run = 0;
  const runs = profile.map(([r, h], i) => (run += i ? Math.hypot(r - profile[i - 1]![0], h - profile[i - 1]![1]) : 0));
  for (let i = 0; i < profile.length - 1; i += 1) {
    const [[r0, h0], [r1, h1]] = [profile[i]!, profile[i + 1]!];
    const length = Math.hypot(r1 - r0, h1 - h0) || 1;
    // Alttan üste giden kenarın dışa bakan dikmesi.
    const [out, up] = [(h1 - h0) / length, -(r1 - r0) / length];
    builder.grid(segments, 1, (column, row, position, normal) => {
      const theta = (column / segments) * Math.PI * 2;
      const wave = flutes ? Math.abs(Math.sin((theta * flutes) / 2)) : 1;
      const r = (row ? r1 : r0) - (1 - wave) * depth;
      const slope = flutes ? Math.cos((theta * flutes) / 2) * Math.sign(Math.sin((theta * flutes) / 2)) * 0.6 : 0;
      position.set(x + Math.cos(theta) * r, y + (row ? h1 : h0), z + Math.sin(theta) * r);
      normal.set(Math.cos(theta) * out + Math.sin(theta) * slope, up, Math.sin(theta) * out - Math.cos(theta) * slope).normalize();
      return [theta * Math.max(r0, r1), runs[i + row]!];
    }, style);
  }
}

/** Sanat atlasındaki alanlar (piksel, 1024 x 1024, sol üstten). */
export const ART = {
  main: [0, 0, 1024, 512],
  plaque: [[0, 512, 340, 256], [342, 512, 340, 256], [684, 512, 340, 256]],
  tag: [0, 772, 256, 250],
  dossier: [260, 772, 256, 250],
} as const;
export const ART_SIZE = 1024;
type Rect = readonly [number, number, number, number];

/** Atlastan bir alanı, yüzü `facing` yönüne bakan düz levhaya basar. `pitch` geriye yatırır. */
export function artPanel(kit: Kit, { x, y, z }: Centre, facing: number, width: number, height: number, [left, top, w, h]: Rect, pitch = 0) {
  const [out, side] = [new Vector3(Math.cos(facing), 0, Math.sin(facing)), new Vector3(Math.sin(facing), 0, -Math.cos(facing))];
  const up = new Vector3(0, Math.cos(pitch), 0).addScaledVector(out, -Math.sin(pitch));
  const normal = out.clone().multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch));
  kit.art.grid(1, 1, (column, row, position, n) => {
    position.set(x, y, z).addScaledVector(side, (column - 0.5) * width).addScaledVector(up, (row - 0.5) * height);
    n.copy(normal);
    return [(left + 2 + column * (w - 4)) / ART_SIZE, 1 - (top + 2 + (1 - row) * (h - 4)) / ART_SIZE];
  });
}
