import { Color, Matrix4, Quaternion, Vector3 } from "three";
import type { Random } from "../../random";
import type { Task } from "../../tasks";
import { PLAQUE_ROWS } from "../../textures/lettering";
import { SHELF_BAYS, SHELF_DEPTH, SHELF_PITCH } from "../../tower/profile";
import { linear } from "../../palette";
import { SWITCH, type Kit } from "../kit";
import type { FloorPlan } from "../plan";
import { circle } from "./architecture";
import { facing, slab, strut } from "./solids";

const BAY = (Math.PI * 2) / SHELF_BAYS;
const STRIP = linear("#ffd7a0", 2.4);
/** Göz hizasındaki rafın alt yüzü tam kenardan görünür; çizgi orada kesik kesik kalırdı. */
const EYE_ROW = 3;
const CORNICE = { low: 3.2, high: 3.42 };

/** Kavisli gövde, raf tahtaları, dikmeler ve bölüm başlıklarını taşıyan korniş. */
export function* addShelving(kit: Kit, plan: FloorPlan, plaques: readonly string[]): Task {
  const { frame, shelfBays, wall } = plan;
  const { y, height, core } = frame;
  const front = core + SHELF_DEPTH;
  const rows = Math.floor(height / SHELF_PITCH);
  const upright = slab(0.05, height, SHELF_DEPTH + 0.03, 0.006);

  for (const { theta } of shelfBays) {
    const arc = { segments: 5, from: theta - BAY / 2, to: theta + BAY / 2 };
    kit.shelf.band(circle(core, y), circle(core, y + height), { ...arc, facing: "out", color: new Color(0.62, 0.6, 0.58) });
    for (let row = 0; row <= rows; row += 1) {
      const at = y + row * SHELF_PITCH;
      kit.shelf
        .band(circle(front, at - 0.018), circle(front, at + 0.018), { ...arc, facing: "out" })
        .band(circle(core, at + 0.018), circle(front, at + 0.018), { ...arc, facing: "up" })
        .band(circle(core, at - 0.018), circle(front, at - 0.018), { ...arc, facing: "down" });
      // Ön dudağın arkasına gizlenmiş çizgi ışık; yalnızca aşağıdan bakınca görünür.
      if (row > 0 && row !== EYE_ROW) kit.light.band(circle(front - 0.05, at - 0.0195), circle(front - 0.03, at - 0.0195), { ...arc, facing: "down", kind: SWITCH.shelves, color: STRIP });
    }
    for (const side of [-0.5, 0.5]) {
      const angle = theta + side * BAY;
      kit.shelf.add(upright, facing(Math.cos(angle) * (front - SHELF_DEPTH / 2), y + height / 2, Math.sin(angle) * (front - SHELF_DEPTH / 2), angle), { turn: true });
    }
    yield;
  }

  // Raf açılmayan gözler: düz ahşap kaplama.
  for (let i = 0; i < SHELF_BAYS; i += 1) {
    const theta = (i + 0.5) * BAY;
    if (shelfBays.some((bay) => Math.abs(bay.theta - theta) < 1e-6)) continue;
    // Taşla kaplı bölüme girmez; nişlerin arkası açık kalmalı.
    const shift = Math.round((theta - (wall.stone.from + wall.stone.to) / 2) / (Math.PI * 2)) * Math.PI * 2;
    const [stoneFrom, stoneTo] = [wall.stone.from + shift, wall.stone.to + shift];
    let [from, to] = [theta - BAY / 2, theta + BAY / 2];
    if (from >= stoneFrom && to <= stoneTo) continue;
    if (to > stoneFrom && to < stoneTo) to = stoneFrom;
    if (from < stoneTo && from > stoneFrom) from = stoneTo;
    kit.wood.band(circle(front - 0.03, y), circle(front - 0.03, y + height), { segments: 6, from, to, facing: "out", turn: true });
  }

  const cornice = { segments: 84, from: wall.stone.to, to: wall.stone.from + Math.PI * 2 };
  kit.wood
    .band(circle(front + 0.035, y + CORNICE.low), circle(front + 0.035, y + CORNICE.high), { ...cornice, facing: "out" })
    .band(circle(front - 0.05, y + CORNICE.low), circle(front + 0.035, y + CORNICE.low), { ...cornice, facing: "down" })
    .band(circle(front - 0.05, y + CORNICE.high), circle(front + 0.035, y + CORNICE.high), { ...cornice, facing: "up" });
  addPlaques(kit, plan, plaques);
}

/** Gözün üstündeki plaka: her plaka kendi gözünü ve sağındakini adlandırır. */
export const plaqueOfBay = (bay: number, plaques: readonly string[]): string | null => plaques[Math.floor(bay / 2) % Math.max(1, Math.min(plaques.length, PLAQUE_ROWS))] ?? null;

/** Gerçek bölüm adları raflara eşit aralıkla dağılır; ad azsa tekrar eder ki her açıdan biri okunsun. */
function addPlaques(kit: Kit, { frame, shelfBays }: FloorPlan, plaques: readonly string[]) {
  const names = plaques.slice(0, PLAQUE_ROWS);
  if (names.length === 0) return;
  const radius = frame.core + SHELF_DEPTH + 0.05;
  const [halfWidth, low, high] = [0.62, frame.y + CORNICE.low + 0.035, frame.y + CORNICE.high - 0.03];
  shelfBays.filter((_, index) => index % 2 === 0).forEach(({ theta }, index) => {
    const row = index % names.length;
    const [side, out] = [new Vector3(Math.sin(theta), 0, -Math.cos(theta)), new Vector3(Math.cos(theta), 0, Math.sin(theta))];
    const centre = out.clone().multiplyScalar(radius);
    kit.sign.grid(1, 1, (column, line, position, normal) => {
      position.copy(centre).addScaledVector(side, (column - 0.5) * 2 * halfWidth).setY(line ? high : low);
      normal.copy(out);
      return [column * 0.5, 1 - (row + 1 - line) / PLAQUE_ROWS];
    });
  });
}

/** Pirinç rayda kayan ceviz kitaplık merdiveni. Ray duvarda kalır, merdivenin kendisi ayrı ağdır ki kayabilsin. */
export function addLadder(kit: Kit, rolling: Kit, { frame, furniture, design }: FloorPlan) {
  const { ladder: theta } = furniture;
  const [out, side] = [new Vector3(Math.cos(theta), 0, Math.sin(theta)), new Vector3(-Math.sin(theta), 0, Math.cos(theta))];
  const top = design.isLobby ? 3.75 : 3.28;
  const at = (across: number, up: number) => {
    const t = up / top;
    return out.clone().multiplyScalar(frame.inner + 0.66 - t * 0.56).addScaledVector(side, across).setY(frame.y + up);
  };
  for (const across of [-0.23, 0.23]) {
    strut(rolling.wood, at(across, 0.05), at(across, top), 0.026, {}, 8);
    rolling.brass.add(slab(0.05, 0.09, 0.05, 0.02), facing(at(across, 0.05).x, frame.y + 0.045, at(across, 0.05).z, theta));
  }
  for (let up = 0.32; up < top - 0.1; up += 0.3) strut(rolling.wood, at(-0.23, up), at(0.23, up), 0.016, {}, 6);
  const rail = { segments: 20, from: theta - 0.42, to: theta + 0.42, facing: "out" } as const;
  kit.brass.band(circle(frame.inner + 0.09, frame.y + top - 0.07), circle(frame.inner + 0.09, frame.y + top - 0.035), rail);
}

const CLOTHS = ["#5a2c1c", "#74322a", "#2f4236", "#263648", "#8a6a3c", "#d9c8a4", "#3a2f2a", "#6b4a2b", "#a88a5c", "#47323a", "#51604f", "#c9b48a"] as const;

export type BookCrowd = {
  count: number;
  matrices: Float32Array;
  colors: Float32Array;
  /** x: tohum, y: sırt yazısının atlastaki sırası (1'den başlar, 0 yazısız). */
  details: Float32Array;
  /** Kanca kimliği → örneklerin dizindeki yeri. Gerçek kapak konunca bu kitaplar gizlenir. */
  slots: Record<string, number[]>;
  /** Örneğin durduğu göz ve raf sırası. */
  bays: number[];
  rows: number[];
};

/** Raf kalabalığı: başlık taşımayan, boyu ve cildi değişen sırtlar. Gerçek kitaplar sonra bunların yerine geçer (bkz. books/). */
export function* layoutBooks(plan: FloorPlan, random: Random): Task<BookCrowd> {
  const { frame, shelfBays, furniture } = plan;
  const front = frame.core + SHELF_DEPTH;
  const rows = Math.floor(frame.height / SHELF_PITCH);
  const matrices: number[] = [];
  const colors: number[] = [];
  const details: number[] = [];
  const slots: Record<string, number[]> = {};
  const [bays, lines]: [number[], number[]] = [[], []];
  const [matrix, turn, position, scale, up, color] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(), new Vector3(0, 1, 0), new Color()];
  const lean = new Quaternion();
  const forward = new Vector3(0, 0, 1);

  for (const [bay, { theta }] of shelfBays.entries()) {
    for (let row = 0; row < rows; row += 1) {
      const isBehindBar = row < 2 && theta > furniture.bar.from - 0.05 && theta < furniture.bar.to + 0.05;
      if (isBehindBar) continue;
      const half = (BAY / 2) * front - 0.045;
      let x = -half + random.range(0, 0.02);
      let cloth = random.pick(CLOTHS);
      let run = 0;
      while (x < half - 0.02) {
        if (run <= 0) {
          cloth = random.pick(CLOTHS);
          run = random.chance(0.34) ? random.int(4, 9) : 1;
          if (random.chance(0.06)) x += random.range(0.04, 0.16);
        }
        run -= 1;
        const thickness = random.range(0.021, 0.052);
        if (x + thickness > half) break;
        const tall = random.range(0.27, 0.42) * (run > 0 ? 0.96 : 1);
        const depth = random.range(0.17, 0.23);
        const centre = x + thickness / 2;
        const angle = theta - centre / front;
        const tilt = random.chance(0.035) ? random.range(0.06, 0.16) : 0;
        turn.setFromAxisAngle(up, Math.PI / 2 - angle);
        if (tilt) turn.multiply(lean.setFromAxisAngle(forward, tilt));
        const radius = front - 0.035 - random.range(0, 0.02);
        position.set(Math.cos(angle) * radius, frame.y + row * SHELF_PITCH + 0.02, Math.sin(angle) * radius);
        matrix.compose(position, turn, scale.set(thickness, tall, depth));
        const index = matrices.length / 16;
        for (const value of matrix.elements) matrices.push(value);
        color.set(cloth).multiplyScalar(random.range(0.75, 1.15));
        colors.push(color.r, color.g, color.b);
        const anchor = (row === 2 || row === 3) && Math.abs(centre) < 0.19 ? `raf-${bay + 1}-${row + 1}` : null;
        if (anchor) (slots[anchor] ??= []).push(index);
        details.push(random.next(), 0);
        bays.push(bay);
        lines.push(row);
        x += thickness + random.range(0.0005, 0.003) + tilt * 0.2;
      }
    }
    yield;
  }
  return { count: matrices.length / 16, matrices: new Float32Array(matrices), colors: new Float32Array(colors), details: new Float32Array(details), slots, bays, rows: lines };
}
