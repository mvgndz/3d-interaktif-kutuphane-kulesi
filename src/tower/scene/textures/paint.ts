import { CanvasTexture, LinearFilter, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import type { Task } from "../tasks";

export type Put = (map: number, r: number, g?: number, b?: number) => void;
export type SurfaceTextures = { map: Texture | null; roughnessMap: Texture; bumpMap: Texture };

const ROWS_PER_SLICE = 12;

/**
 * Aynı gürültüden türeyen haritaları tek geçişte boyar; `write`, harita sırasına göre 0-1 aralığında renk yazar.
 * Birkaç satırda bir durur, böylece doku üretimi kareleri düşürmez.
 */
export function* paintMaps(size: number, count: number, write: (u: number, v: number, put: Put) => void): Task<CanvasTexture[]> {
  const images = Array.from({ length: count }, () => new ImageData(size, size));
  let offset = 0;
  const put: Put = (map, r, g = r, b = r) => {
    const { data } = images[map]!;
    data[offset] = r * 255;
    data[offset + 1] = g * 255;
    data[offset + 2] = b * 255;
    data[offset + 3] = 255;
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1, offset += 4) write(x / size, y / size, put);
    if (y % ROWS_PER_SLICE === 0) yield;
  }
  const textures: CanvasTexture[] = [];
  for (const image of images) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    canvas.getContext("2d")!.putImageData(image, 0, 0);
    const texture = new CanvasTexture(canvas);
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.anisotropy = 8;
    textures.push(texture);
    yield;
  }
  return textures;
}

/** Renk, pürüzlülük ve kabartma haritası sırasıyla 0, 1, 2 numaradır. `metres`: bir döşemenin kapladığı uzunluk. */
export function* paintSurface(size: number, metres: number, write: (u: number, v: number, put: Put) => void): Task<SurfaceTextures> {
  const [map, roughnessMap, bumpMap] = (yield* paintMaps(size, 3, write)) as [CanvasTexture, CanvasTexture, CanvasTexture];
  map.colorSpace = SRGBColorSpace;
  for (const texture of [map, roughnessMap, bumpMap]) texture.repeat.setScalar(1 / metres);
  return { map, roughnessMap, bumpMap };
}

/** Mipmap istemeyen, tekrarlanmayan yazı ve veri dokuları. */
export function plainTexture(canvas: HTMLCanvasElement, isColor: boolean): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.anisotropy = 8;
  if (isColor) texture.colorSpace = SRGBColorSpace;
  return texture;
}
