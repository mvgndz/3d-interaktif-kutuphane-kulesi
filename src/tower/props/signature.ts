import { Color, Vector3 } from "three";
import { circle } from "../scene/interior/build/architecture";
import { facing, rod } from "../scene/interior/build/solids";
import { SWITCH, type Kit } from "../scene/interior/kit";
import type { FloorPlan } from "../scene/interior/plan";
import { linear } from "../scene/palette";
import { SHELF_DEPTH } from "../scene/tower/profile";
import { revolve } from "./forms";

const TAU = Math.PI * 2;
const EMERALD = linear("#17694a", 0.55);

/** Zümrüt camlı pirinç banker lambası; başlığı `theta` yönüne dik uzanır. */
export function addBankerLamp(kit: Kit, x: number, y: number, z: number, theta: number) {
  revolve(kit.brass, { x, y, z }, [[0.085, 0], [0.085, 0.012], [0.05, 0.024], [0.014, 0.04], [0.011, 0.27], [0.02, 0.285], [0, 0.3]], { segments: 18 });
  const [out, side] = [new Vector3(Math.cos(theta), 0, Math.sin(theta)), new Vector3(Math.sin(theta), 0, -Math.cos(theta))];
  const centre = new Vector3(x, y + 0.262, z).addScaledVector(out, 0.03);
  const shell = (radius: number, sign: number) => (column: number, row: number, position: Vector3, normal: Vector3) => {
    const angle = (column / 12) * Math.PI;
    normal.copy(out).multiplyScalar(Math.cos(angle)).setY(Math.sin(angle)).multiplyScalar(sign);
    // Başlığın ağzı öne doğru genişler.
    position.copy(centre).addScaledVector(side, (row - 0.5) * 0.25).addScaledVector(out, Math.cos(angle) * radius * 1.25);
    position.y += Math.sin(angle) * radius;
    return [0, 0] as const;
  };
  kit.light.grid(12, 1, shell(0.062, 1), { kind: SWITCH.fixed, color: EMERALD });
  kit.light.grid(12, 1, shell(0.056, -1), { kind: SWITCH.fixed, color: linear("#ffdf9e", 1.1) });
  for (const end of [-1, 1]) kit.brass.add(rod(0.012, 0.012, 10), facing(centre.x + side.x * end * 0.126, centre.y + 0.03, centre.z + side.z * end * 0.126, theta));
}

/** Taş duvarın iki ucundaki yivli traverten yarım sütunlar ve başlıkları. */
export function addPilasters(kit: Kit, { frame, wall }: FloorPlan) {
  const radius = frame.inner - 0.05;
  for (const theta of [wall.stone.from, wall.stone.to]) {
    const at = { x: Math.cos(theta) * radius, y: frame.y, z: Math.sin(theta) * radius };
    revolve(kit.stone, at, [[0.21, 0], [0.21, 0.1], [0.18, 0.13], [0.19, 0.17], [0.165, 0.2]], { segments: 24 });
    revolve(kit.stone, { ...at, y: at.y + 0.2 }, [[0.155, 0], [0.138, 2.62]], { segments: 72, flutes: 18, depth: 0.014 });
    revolve(kit.brass, { ...at, y: at.y + 2.82 }, [[0.15, 0], [0.152, 0.03]], { segments: 28 });
    revolve(kit.stone, { ...at, y: at.y + 2.85 }, [[0.14, 0], [0.15, 0.1], [0.2, 0.2], [0.215, 0.24], [0.215, 0.3], [0, 0.3]], { segments: 24 });
  }
}

/** Kornişin altındaki oymalı diş sırası ve üst taç şeridi: Long Room'un ahşap işçiliği. */
export function addCrownMoulding(kit: Kit, { frame, wall }: FloorPlan) {
  const radius = frame.core + SHELF_DEPTH + 0.036;
  const [from, to] = [wall.stone.to + 0.05, wall.stone.from + TAU - 0.05];
  const count = Math.floor((to - from) / 0.032);
  const [low, high] = [frame.y + 3.42, frame.y + 3.5];
  for (let i = 0; i < count; i += 1) {
    const theta = from + ((i + 0.5) / count) * (to - from);
    const [out, side] = [new Vector3(Math.cos(theta), 0, Math.sin(theta)), new Vector3(-Math.sin(theta), 0, Math.cos(theta))];
    const at = (r: number, across: number, y: number) => out.clone().multiplyScalar(r).addScaledVector(side, across * 0.042).setY(y);
    kit.wood.quad(at(radius + 0.045, -1, low), at(radius + 0.045, 1, low), at(radius + 0.045, 1, high), at(radius + 0.045, -1, high), out);
    for (const across of [-1, 1]) kit.wood.quad(at(radius, across, low), at(radius + 0.045, across, low), at(radius + 0.045, across, high), at(radius, across, high), side.clone().multiplyScalar(across));
  }
  const strip = { segments: 84, from, to };
  kit.wood.band(circle(radius + 0.075, high), circle(radius + 0.075, high + 0.05), { ...strip, facing: "out" }).band(circle(radius - 0.03, high), circle(radius + 0.075, high), { ...strip, facing: "down" });
  kit.brass.band(circle(radius + 0.078, high + 0.018), circle(radius + 0.078, high + 0.028), { ...strip, facing: "out", color: new Color(0.9, 0.86, 0.8) });
}
