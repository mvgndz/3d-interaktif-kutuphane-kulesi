import type { Point } from "../scene/interior/colliders";
import { ladderCollider, LADDER_TRAVEL, type FloorPlan } from "../scene/interior/plan";
import type { Task } from "../scene/tasks";
import { room } from "./collision";

const CELL = 0.2;
const HALF = 52;
const SIDE = HALF * 2 + 1;
/** Yol, engellere sürtünmeden geçsin. */
const MARGIN = 0.04;

export type WalkGrid = { plan: FloorPlan; free: Uint8Array };

const cellOf = ({ x, z }: Point) => (Math.round(z / CELL) + HALF) * SIDE + Math.round(x / CELL) + HALF;
const pointOf = (cell: number): Point => ({ x: ((cell % SIDE) - HALF) * CELL, z: (Math.floor(cell / SIDE) - HALF) * CELL });

/** Basılabilen hücreler. Merdivenin rayı boyunca gidebildiği her yer dolu sayılır; kayınca yol bozulmaz. */
export function* createWalkGrid(plan: FloorPlan): Task<WalkGrid> {
  const free = new Uint8Array(SIDE * SIDE);
  const sweep = plan.design.isRoof ? [] : [ladderCollider(plan, 0, LADDER_TRAVEL)];
  for (let row = 0; row < SIDE; row += 1) {
    for (let column = 0; column < SIDE; column += 1) {
      const cell = row * SIDE + column;
      const point = pointOf(cell);
      if (Math.hypot(point.x, point.z) > plan.frame.inner && room(plan, sweep, point) > MARGIN) free[cell] = 1;
    }
    if (row % 6 === 5) yield;
  }
  return { plan, free };
}

const STEPS = [-1, 0, 1].flatMap((dz) => [-1, 0, 1].map((dx) => ({ offset: dz * SIDE + dx, cost: Math.hypot(dx, dz), dx, dz }))).filter(({ cost }) => cost > 0);

/** İki nokta arasında düz yürünebilir mi? */
function isOpen({ plan, free }: WalkGrid, a: Point, b: Point): boolean {
  const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
  for (let i = 1; i < count; i += 1) {
    const point = { x: a.x + ((b.x - a.x) * i) / count, z: a.z + ((b.z - a.z) * i) / count };
    if (!free[cellOf(point)] || room(plan, [], point) < 0) return false;
  }
  return true;
}

/** Tıklanan yer doluysa ona en yakın boş yere, engellerin çevresinden dolanan en kısa yol. Boş dizi: yol yok. */
export function findPath(grid: WalkGrid, from: Point, to: Point): Point[] {
  const { free } = grid;
  const nearest = (point: Point) => {
    let best = -1;
    let least = Infinity;
    for (let cell = 0; cell < free.length; cell += 1) {
      if (!free[cell]) continue;
      const { x, z } = pointOf(cell);
      const distance = (x - point.x) ** 2 + (z - point.z) ** 2;
      if (distance < least) { least = distance; best = cell; }
    }
    return best;
  };
  const [start, goal] = [nearest(from), nearest(to)];
  if (start < 0 || goal < 0) return [];
  const end = pointOf(goal);
  const cost = new Map([[start, 0]]);
  const parent = new Map<number, number>();
  const done = new Set<number>();
  const open = [{ cell: start, score: 0 }];
  while (open.length > 0) {
    let index = 0;
    for (let i = 1; i < open.length; i += 1) if (open[i]!.score < open[index]!.score) index = i;
    const { cell } = open.splice(index, 1)[0]!;
    if (cell === goal) break;
    if (done.has(cell)) continue;
    done.add(cell);
    for (const { offset, cost: step, dx, dz } of STEPS) {
      const next = cell + offset;
      // Çaprazda iki komşu da boş olmalı; köşe kesilmez.
      if (!free[next] || done.has(next) || !free[cell + dx] || !free[cell + dz * SIDE]) continue;
      const total = cost.get(cell)! + step;
      if (total >= (cost.get(next) ?? Infinity)) continue;
      cost.set(next, total);
      parent.set(next, cell);
      const { x, z } = pointOf(next);
      open.push({ cell: next, score: total + Math.hypot(end.x - x, end.z - z) / CELL });
    }
  }
  if (goal !== start && !parent.has(goal)) return [];
  const cells: Point[] = [];
  for (let cell: number | undefined = goal; cell !== undefined; cell = parent.get(cell)) cells.unshift(pointOf(cell));
  // Kırık çizgiyi gerer: görünen en uzak köşeye doğrudan yürünür.
  const path: Point[] = [];
  let at = 0;
  while (at < cells.length - 1) {
    let next = cells.length - 1;
    while (next > at + 1 && !isOpen(grid, cells[at]!, cells[next]!)) next -= 1;
    path.push(cells[next]!);
    at = next;
  }
  return path.length > 0 ? path : [end];
}
