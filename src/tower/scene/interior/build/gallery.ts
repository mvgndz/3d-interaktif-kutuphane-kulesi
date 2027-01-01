import { Color, Vector3 } from "three";
import { linear } from "../../palette";
import { SWITCH, type Kit } from "../kit";
import { deg } from "../frame";
import type { Task } from "../../tasks";
import type { FloorPlan, Range } from "../plan";
import { circle } from "./architecture";
import { facing, rod, slab } from "./solids";

const NICHE = { low: 1.25, high: 2.05, half: 0.3, depth: 0.3 };

/** Çekirdeği saran traverten duvar; üç nişi ve alttan yıkayan ışığı vardır. */
export function addStoneWall(kit: Kit, { frame, wall, design }: FloorPlan) {
  const { y, height, inner } = frame;
  const face = inner - 0.03;
  const { from, to } = wall.stone;
  const niches = [-22, 0, 22].map((offset) => frame.theta(deg(120 + offset))).toSorted((a, b) => a - b);
  const half = NICHE.half / face;
  const panel = (range: Range, low: number, high: number) => kit.stone.band(circle(face, y + low), circle(face, y + high), { segments: Math.max(3, Math.ceil((range.to - range.from) * 20)), facing: "out", ...range });

  panel({ from, to }, 0, NICHE.low);
  panel({ from, to }, NICHE.high, height);
  let start = from;
  for (const theta of [...niches, null]) {
    panel({ from: start, to: theta === null ? to : theta - half }, NICHE.low, NICHE.high);
    if (theta !== null) start = theta + half;
  }

  for (const theta of niches) {
    const arc = { segments: 4, from: theta - half, to: theta + half };
    const back = face - NICHE.depth;
    const shadow = new Color(0.8, 0.78, 0.75);
    kit.stone
      .band(circle(back, y + NICHE.low), circle(back, y + NICHE.high), { ...arc, facing: "out", color: shadow })
      .band(circle(back, y + NICHE.low), circle(face, y + NICHE.low), { ...arc, facing: "up" })
      .band(circle(back, y + NICHE.high), circle(face, y + NICHE.high), { ...arc, facing: "down", color: shadow });
    for (const side of [-1, 1]) {
      const angle = theta + side * half;
      const at = (radius: number, up: number) => new Vector3(Math.cos(angle) * radius, y + up, Math.sin(angle) * radius);
      kit.stone.quad(at(back, NICHE.low), at(face, NICHE.low), at(face, NICHE.high), at(back, NICHE.high), new Vector3(Math.sin(angle), 0, -Math.cos(angle)).multiplyScalar(side), { color: shadow });
    }
    kit.light.band(circle(back + 0.03, y + NICHE.high - 0.012), circle(back + 0.07, y + NICHE.high - 0.012), { ...arc, facing: "down", kind: SWITCH.gallery, color: linear("#ffdcae", 1.9) });
    kit.brass.add(slab(NICHE.half * 2 - 0.06, 0.014, 0.17, 0.004), facing(Math.cos(theta) * (face - 0.13), y + NICHE.low + 0.008, Math.sin(theta) * (face - 0.13), theta));
  }

  // Duvarın dibinde ve kornişinde pirinç çizgi.
  for (const at of [0.02, design.isLobby ? 3.3 : 3.36]) kit.brass.band(circle(face + 0.012, y + at), circle(face + 0.012, y + at + 0.035), { segments: 40, facing: "out", from, to });
  // Taş ile ahşabın buluştuğu iki düşey kenar.
  for (const theta of [from, to]) kit.brass.add(slab(0.03, height, 0.08, 0.004), facing(Math.cos(theta) * (face - 0.02), y + height / 2, Math.sin(theta) * (face - 0.02), theta));
}

/** Boş sergi kaideleri: traverten gövde, pirinç tabla ve kitabı dik tutan ayak. */
export function* addPedestals(kit: Kit, { frame, furniture }: FloorPlan): Task {
  const { y } = frame;
  const cable = { color: new Color(0.05, 0.045, 0.04) };
  for (const { x, z, theta, facing: front, height } of furniture.pedestals) {
    kit.matte.add(slab(0.4, 0.06, 0.4, 0.004), facing(x, y + 0.03, z, theta), { color: new Color(0.04, 0.036, 0.032) });
    kit.stone.add(slab(0.48, height - 0.08, 0.48, 0.012, 2), facing(x, y + 0.05 + (height - 0.08) / 2, z, theta), { turn: true });
    kit.brass.add(slab(0.5, 0.022, 0.5, 0.005), facing(x, y + height - 0.018, z, theta));
    // Ayak: geriye yatık levha ve önde alçak dudak.
    const [out, base] = [new Vector3(Math.cos(front), 0, Math.sin(front)), y + height - 0.007];
    kit.brass.add(slab(0.2, 0.3, 0.008, 0.003), facing(x - out.x * 0.05, base + 0.15, z - out.z * 0.05, front, -0.2));
    kit.brass.add(slab(0.24, 0.016, 0.1, 0.004), facing(x + out.x * 0.01, base + 0.008, z + out.z * 0.01, front));
    kit.brass.add(slab(0.24, 0.034, 0.008, 0.003), facing(x + out.x * 0.062, base + 0.017, z + out.z * 0.062, front));
    // Kaidenin üstündeki dar açılı spot.
    const top = y + frame.height - 0.16;
    const drop = Math.min(1.58, frame.height - 2.45);
    kit.matte.add(rod(0.005, drop - 0.08, 4), facing(x, top - (drop - 0.08) / 2, z, 0), cable);
    kit.brass.add(rod(0.05, 0.17, 18), facing(x, top - drop, z, 0));
    kit.light.add(rod(0.038, 0.006, 18), facing(x, top - drop - 0.088, z, 0), { kind: SWITCH.gallery, color: linear("#ffe0b4", 3.4) });
    yield;
  }
}
