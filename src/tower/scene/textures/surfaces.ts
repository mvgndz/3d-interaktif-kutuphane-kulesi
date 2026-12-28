import type { Task } from "../tasks";
import { hash2, tileCells, tileNoise } from "./noise";
import { paintMaps, paintSurface, type SurfaceTextures } from "./paint";

/** Traverten: yatay damarlar, açık koyu katmanlar ve küçük gözenekler. */
export function travertine(): Task<SurfaceTextures> {
  const [wide, vein, fine, pores, warp] = [tileNoise(3, 14, 11), tileNoise(5, 46, 12), tileNoise(64, 128, 13), tileNoise(70, 150, 14), tileNoise(4, 4, 15)];
  return paintSurface(512, 2.4, (u, v, put) => {
    const bent = v + (warp(u, v) - 0.5) * 0.05;
    const layer = vein(u, bent);
    const strata = wide(u, bent) * 0.55 + layer * 0.45;
    const pit = layer > 0.52 && pores(u, bent) > 0.83 ? 1 : 0;
    const grain = fine(u, v);
    const tone = 0.9 + strata * 0.13 + (grain - 0.5) * 0.03 - pit * 0.13;
    put(0, 0.86 * tone, 0.8 * tone * (0.985 + strata * 0.02), 0.71 * tone * (0.95 + strata * 0.06));
    put(1, Math.min(1, 0.5 + strata * 0.2 + pit * 0.3));
    put(2, 0.6 + strata * 0.08 + grain * 0.05 - pit * 0.3);
  });
}

/** Balıksırtı parke. Döşeme 2n x 2n hücrede kendini tekrarlar; her çıtanın tonu ve damarı ayrıdır. */
export function parquet(): Task<SurfaceTextures> {
  const n = 5;
  const span = 2 * n;
  const [grain, streak, knot] = [tileNoise(160, 160, 31), tileNoise(40, 40, 32), tileNoise(12, 12, 33)];
  return paintSurface(1024, 1.3, (u, v, put) => {
    const x = u * span;
    const y = v * span;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const k = (((i - j) % span) + span) % span;
    const isAcross = k < n;
    const along = isAcross ? k + (x - i) : (((j - (i - span + 1)) % span) + span) % span + (y - j);
    const across = isAcross ? y - j : x - i;
    const id = isAcross ? hash2((((i - k) % span) + span) % span, j) : hash2(i + 40, (((j - Math.floor(along)) % span) + span) % span);
    const shift = id * 7.31;
    const fibre = grain(along * 0.045 + shift, across * 0.34 + shift * 3.1);
    const wave = streak(along * 0.05 + shift * 2.7, across * 0.16 + shift + knot(along * 0.06 + shift, across * 0.05) * 0.06);
    const edge = Math.min(across, 1 - across, along, n - along);
    const joint = Math.min(1, Math.max(0, edge / 0.028));
    const tone = (0.8 + id * 0.3) * (0.84 + wave * 0.24 + (fibre - 0.5) * 0.2) * (0.42 + 0.58 * joint);
    const warmth = hash2(Math.floor(id * 997), 5) * 0.06;
    put(0, 0.74 * tone, (0.585 - warmth * 0.4) * tone, (0.435 - warmth) * tone);
    put(1, 0.5 + (1 - wave) * 0.16 + (fibre - 0.5) * 0.12 + (1 - joint) * 0.3);
    put(2, joint * 0.72 + fibre * 0.16 + wave * 0.08);
  });
}

/** Ceviz kaplama: damar u boyunca akar. */
export function walnut(): Task<SurfaceTextures> {
  const [flow, drift, fibre, pore, cloud] = [tileNoise(3, 5, 41), tileNoise(2, 3, 42), tileNoise(14, 220, 43), tileNoise(30, 256, 44), tileNoise(4, 4, 45)];
  return paintSurface(512, 1.1, (u, v, put) => {
    const bend = flow(u, v) * 1.5 + drift(u, v) * 2.1;
    const ring = 0.5 + 0.5 * Math.sin((v * 13 + bend) * Math.PI * 2);
    const line = ring ** 3;
    const hair = fibre(u, v);
    const open = pore(u, v) > 0.8 ? 1 : 0;
    const tone = 0.72 + cloud(u, v) * 0.16 + (1 - line) * 0.2 + (hair - 0.5) * 0.24 - open * 0.12;
    put(0, 0.66 * tone, 0.51 * tone, 0.375 * tone);
    put(1, 0.5 + line * 0.12 + (hair - 0.5) * 0.14 + open * 0.16);
    put(2, 0.6 + (hair - 0.5) * 0.28 - open * 0.3 - line * 0.05);
  });
}

/** Bukle: üst üste binen küçük ilmekler. */
export function boucle(): Task<SurfaceTextures> {
  const [large, small, fuzz, wear] = [tileCells(30, 51), tileCells(58, 52), tileNoise(200, 200, 53), tileNoise(5, 5, 54)];
  return paintSurface(512, 0.3, (u, v, put) => {
    const loop = 1 - large(u, v);
    const curl = 1 - small(u + loop * 0.012, v - loop * 0.009);
    const height = loop * 0.62 + curl * 0.38;
    const tone = 0.74 + height * 0.27 + (fuzz(u, v) - 0.5) * 0.05 + (wear(u, v) - 0.5) * 0.03;
    put(0, tone, tone * 0.985, tone * 0.955);
    put(1, 0.94);
    put(2, height);
  });
}

/** Keten: düzensiz kalınlıkta dik ve yatay iplikler. */
export function linen(): Task<SurfaceTextures> {
  const threads = 96;
  const [slubX, slubY, tone] = [tileNoise(8, threads, 61), tileNoise(threads, 8, 62), tileNoise(7, 7, 63)];
  return paintSurface(512, 0.34, (u, v, put) => {
    const warp = Math.abs(Math.sin(u * threads * Math.PI)) * (0.7 + slubY(u, v) * 0.5);
    const weft = Math.abs(Math.sin(v * threads * Math.PI)) * (0.7 + slubX(u, v) * 0.5);
    const isWarpUp = (Math.floor(u * threads) + Math.floor(v * threads)) % 2 === 0;
    const height = isWarpUp ? warp : weft;
    const value = 0.82 + height * 0.14 + (slubX(u, v) - 0.5) * 0.07 + (tone(u, v) - 0.5) * 0.03;
    put(0, value, value * 0.982, value * 0.94);
    put(1, 0.9);
    put(2, height * 0.8);
  });
}

/** Dokuma halı: sık düğüm sıraları, el işi ton farkları. */
export function carpet(): Task<SurfaceTextures> {
  const knots = 72;
  const [row, abrash, fibre] = [tileNoise(4, knots, 71), tileNoise(3, 24, 72), tileNoise(220, 220, 73)];
  return paintSurface(512, 0.6, (u, v, put) => {
    const line = v * knots;
    const slant = Math.floor(line) % 2 === 0 ? 0.35 : -0.35;
    const knot = Math.abs(Math.sin((u * knots * 0.5 + (line - Math.floor(line)) * slant) * Math.PI * 2)) ** 0.7 * Math.sin((line - Math.floor(line)) * Math.PI) ** 0.6;
    const tone = 0.7 + knot * 0.22 + (abrash(u, v) - 0.5) * 0.13 + (row(u, v) - 0.5) * 0.08 + (fibre(u, v) - 0.5) * 0.12;
    put(0, tone, tone * 0.985, tone * 0.96);
    put(1, 0.96);
    put(2, knot * 0.8 + fibre(u, v) * 0.2);
  });
}

/** Fırçalanmış metal: boydan boya ince çizikler ve parmak izi ölçeğinde matlık farkı. Rengi malzeme verir. */
export function* brushedMetal(): Task<SurfaceTextures> {
  const [brush, streak, cloud] = [tileNoise(128, 3, 21), tileNoise(45, 5, 22), tileNoise(5, 5, 23)];
  const [roughnessMap, bumpMap] = yield* paintMaps(256, 2, (u, v, put) => {
    const scratch = brush(u, v) * 0.6 + streak(u, v) * 0.4;
    put(0, 0.62 + scratch * 0.3 + cloud(u, v) * 0.18);
    put(1, scratch);
  });
  for (const texture of [roughnessMap!, bumpMap!]) texture.repeat.setScalar(0.6);
  return { map: null, roughnessMap: roughnessMap!, bumpMap: bumpMap! };
}
