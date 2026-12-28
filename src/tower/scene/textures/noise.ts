import { createRandom } from "../random";

export type Sampler = (u: number, v: number) => number;

const ease = (t: number) => t * t * (3 - 2 * t);

/** Kenarları birleşen değer gürültüsü; doku tekrarlandığında dikiş görünmez. */
export function tileNoise(cellsX: number, cellsY: number, seed: number): Sampler {
  const random = createRandom(seed);
  const grid = Float32Array.from({ length: cellsX * cellsY }, () => random.next());
  return (u, v) => {
    const x = u * cellsX;
    const y = v * cellsY;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = ease(x - ix);
    const fy = ease(y - iy);
    const x0 = ((ix % cellsX) + cellsX) % cellsX;
    const x1 = (x0 + 1) % cellsX;
    const row0 = (((iy % cellsY) + cellsY) % cellsY) * cellsX;
    const row1 = (((iy + 1) % cellsY) + cellsY) % cellsY * cellsX;
    const top = grid[row0 + x0]! + (grid[row0 + x1]! - grid[row0 + x0]!) * fx;
    const bottom = grid[row1 + x0]! + (grid[row1 + x1]! - grid[row1 + x0]!) * fx;
    return top + (bottom - top) * fy;
  };
}

/** Tamsayı çiftinden 0-1 arası kararlı değer. */
export function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374_761_393) ^ Math.imul(y | 0, 668_265_263);
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
}

/** Rastgele dağılmış öbeklerin en yakınına uzaklık (0-1); bukle ve halı ilmekleri için. */
export function tileCells(cells: number, seed: number): Sampler {
  const random = createRandom(seed);
  const points = Float32Array.from({ length: cells * cells * 2 }, () => random.next());
  return (u, v) => {
    const x = u * cells;
    const y = v * cells;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    let best = 4;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const at = (((iy + dy + cells) % cells) * cells + ((ix + dx + cells) % cells)) * 2;
        const px = ix + dx + points[at]! - x;
        const py = iy + dy + points[at + 1]! - y;
        best = Math.min(best, px * px + py * py);
      }
    }
    return Math.min(1, Math.sqrt(best));
  };
}
