import { Color, SphereGeometry, Vector3 } from "three";
import type { Random } from "../../random";
import { BRIDGE } from "../../skyline/layout";
import { SWITCH, type Kit } from "../kit";
import type { FloorPlan } from "../plan";
import { circle } from "./architecture";
import { addCup, addFloorLamp } from "./salon";
import { arcSolid, facing, metric, pillow, rod, slab, strut } from "./solids";

/** Cam kenarında kavisli divan. */
export function addDaybed(kit: Kit, { frame, furniture, design }: FloorPlan) {
  const { from, to, radius, depth } = furniture.daybed;
  const { y } = frame;
  const seat = new Color(design.seat);
  arcSolid(kit.wood, { y: y + 0.02, radius, width: depth - 0.1, height: 0.12, from: from + 0.015, to: to - 0.015, corner: 0.012 }, {});
  arcSolid(kit.boucle, { y: y + 0.13, radius, width: depth, height: 0.27, from, to, corner: 0.08, isRounded: true, crown: 0.02 }, { color: seat });
  for (const [share, tone, size, inset] of [[0.05, 0, 0.5, 0.1], [0.17, 2, 0.42, 0.02], [0.93, 1, 0.48, 0.08]] as const) {
    const theta = from + (to - from) * share;
    const r = radius + inset;
    const towards = share < 0.5 ? theta + Math.PI / 2 : theta - Math.PI / 2;
    kit.boucle.add(pillow(size, size, 0.18), facing(Math.cos(theta) * r, y + 0.4 + size * 0.45, Math.sin(theta) * r, towards - 0.5 * (share < 0.5 ? -1 : 1), -0.32), { color: new Color(design.pillows[tone]) });
  }
  const [, table] = furniture.tables;
  kit.stone.add(rod(0.2, 0.03, 28), facing(table.x, y + 0.47, table.z, 0));
  kit.brass.add(rod(0.016, 0.45, 10), facing(table.x, y + 0.23, table.z, 0));
  kit.brass.add(rod(0.13, 0.012, 28), facing(table.x, y + 0.006, table.z, 0));
  addCup(kit, new Vector3(table.x, y + 0.486, table.z));
}

/** Üç ayaklı pirinç teleskop; köprüye bakar. */
export function addTelescope(kit: Kit, { frame, furniture }: FloorPlan) {
  const { x, z } = furniture.telescope;
  const { y } = frame;
  const head = new Vector3(x, y + 1.28, z);
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI * 2 + 0.4;
    const foot = new Vector3(x + Math.cos(angle) * 0.4, y + 0.01, z + Math.sin(angle) * 0.4);
    strut(kit.wood, foot, head.clone().add(new Vector3(Math.cos(angle) * 0.03, -0.06, Math.sin(angle) * 0.03)), 0.015, {}, 8);
    kit.brass.add(rod(0.02, 0.03, 10), facing(foot.x, y + 0.015, foot.z, 0));
  }
  kit.brass.add(metric(new SphereGeometry(0.045, 16, 12)), facing(head.x, head.y - 0.02, head.z, 0));
  const bridge = new Vector3((BRIDGE.from.x + BRIDGE.to.x) / 2, BRIDGE.pylon * 0.5, (BRIDGE.from.z + BRIDGE.to.z) / 2);
  const aim = bridge.sub(head).normalize();
  // Cam öbür yöndeyse teleskop yine de dışarı bakar.
  const outward = new Vector3(x, 0, z).normalize();
  const direction = aim.dot(outward) > 0.35 ? aim : outward.clone().setY(0.06).normalize();
  const tube = (from: number, to: number, radius: number) => strut(kit.brass, head.clone().addScaledVector(direction, from).setY(head.y + 0.07 + direction.y * from), head.clone().addScaledVector(direction, to).setY(head.y + 0.07 + direction.y * to), radius, {}, 24);
  tube(-0.4, 0.34, 0.036);
  tube(0.3, 0.52, 0.045);
  tube(-0.5, -0.38, 0.024);
  tube(-0.54, -0.5, 0.031);
}

/** Perde rayı; perdelerin kendisi ayrı ağlardır (bkz. curtains.ts). */
export function addCurtainRail(kit: Kit, { frame, furniture }: FloorPlan) {
  const { from, to } = furniture.curtains;
  const y = frame.y + frame.height - 0.36;
  const rail = (offset: number, lift: number) => (theta: number, out: Vector3) => out.set(Math.cos(theta) * (frame.plumb(theta) + offset), y + lift, Math.sin(theta) * (frame.plumb(theta) + offset));
  kit.brass.band(rail(-0.02, 0), rail(-0.02, 0.035), { segments: 48, facing: "in", from, to }).band(rail(-0.02, 0), rail(0.02, 0), { segments: 48, facing: "down", from, to });
}

/** İri yapraklı salon bitkisi: taş saksı, kıvrık saplar. */
export function addPlants(kit: Kit, { frame, furniture }: FloorPlan, random: Random) {
  const { y } = frame;
  furniture.plants.forEach(({ x, z }, index) => {
    const tall = index === 1 ? 0.85 : 1;
    kit.stone.add(rod(0.2, 0.42, 28, 0.26), facing(x, y + 0.21, z, 0));
    kit.matte.add(rod(0.235, 0.01, 24), facing(x, y + 0.405, z, 0), { color: new Color(0.03, 0.02, 0.014) });
    const stems = 13;
    for (let i = 0; i < stems; i += 1) {
      const angle = i * 2.39996 + random.range(-0.2, 0.2);
      const reach = random.range(0.18, 0.5) * (0.5 + i / stems / 2);
      const rise = (random.range(0.95, 1.65) - reach * 0.35) * tall;
      const [out, side] = [new Vector3(Math.cos(angle), 0, Math.sin(angle)), new Vector3(-Math.sin(angle), 0, Math.cos(angle))];
      const base = new Vector3(x, y + 0.4, z).addScaledVector(out, 0.05);
      const neck = base.clone().addScaledVector(out, reach * 0.55).add(new Vector3(0, rise * 0.72, 0));
      strut(kit.leaf, base, neck, 0.007, { color: new Color(0.07, 0.11, 0.04) }, 4);
      const [length, width] = [random.range(0.36, 0.56), random.range(0.075, 0.12)];
      const tone = new Color(0.035, 0.085, 0.03).multiplyScalar(random.range(0.7, 1.35));
      const twist = random.range(-0.5, 0.5);
      // Yaprak: sapın ucundan dışa kıvrılan, orta damarı çökük bir yüzey.
      kit.leaf.grid(4, 7, (column, row, position, normal) => {
        const t = row / 7;
        const across = column / 2 - 1;
        const spread = Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)) ** 0.75 * width;
        const bend = t * 1.5;
        position.copy(neck).addScaledVector(out, Math.sin(bend) * length * 0.62).add(new Vector3(0, (Math.sin(bend + 0.9) - Math.sin(0.9)) * length * 0.75, 0));
        position.addScaledVector(side, across * spread).y += Math.abs(across) * spread * 0.35 + across * twist * spread;
        normal.set(0, Math.cos(bend * 0.8), 0).addScaledVector(out, -Math.sin(bend * 0.6) * 0.6).addScaledVector(side, -across * 0.35).normalize();
        return [across, t];
      }, { color: tone });
    }
  });
}

export function addLamps(kit: Kit, { frame, furniture }: FloorPlan) {
  furniture.lamps.forEach(({ x, z }, index) => addFloorLamp(kit, x, frame.y, z, index === 0 ? SWITCH.salon : SWITCH.loggia));
}

/** Asansör kapısı ve önündeki kat rehberi. */
export function addLift(kit: Kit, { frame, wall, furniture }: FloorPlan) {
  const { y, inner } = frame;
  const theta = (wall.lift.from + wall.lift.to) / 2;
  const [half, height, face] = [0.62, 2.45, inner + 0.02];
  const [out, side] = [new Vector3(Math.cos(theta), 0, Math.sin(theta)), new Vector3(-Math.sin(theta), 0, Math.cos(theta))];
  const at = (across: number, up: number, depth: number) => { const p = out.clone().multiplyScalar(face + depth).addScaledVector(side, across); return facing(p.x, y + up, p.z, theta); };
  for (const across of [-1, 1]) kit.brass.add(slab(0.11, height + 0.1, 0.16, 0.012), at(across * (half + 0.055), (height + 0.1) / 2, 0));
  kit.brass.add(slab(half * 2 + 0.22, 0.13, 0.16, 0.012), at(0, height + 0.12, 0));
  const door = new Color(0.62, 0.58, 0.52);
  for (const across of [-1, 1]) {
    kit.brass.add(slab(half - 0.006, height, 0.03, 0.004), at((across * half) / 2, height / 2, -0.03), { color: door, turn: true });
    for (const inset of [0.12, 0.26, 0.4]) kit.brass.add(slab(0.012, height - 0.24, 0.012, 0.003), at(across * inset, height / 2, -0.008));
  }
  kit.light.add(slab(0.3, 0.02, 0.012, 0.004), at(0, height + 0.12, 0.085), { kind: SWITCH.fixed, color: new Color(1.5, 1.02, 0.55) });

  // Rehber levhası: pirinç ayak üstünde geriye yatık cam pano; yazısı ortak atlasın sağ yarısıdır.
  const stand = furniture.console;
  const look = stand.theta;
  const front = new Vector3(Math.cos(look), 0, Math.sin(look));
  kit.brass.add(rod(0.2, 0.02, 32), facing(stand.x, y + 0.01, stand.z, 0));
  kit.brass.add(rod(0.028, 0.98, 14), facing(stand.x, y + 0.5, stand.z, 0));
  const pitch = -0.62;
  const centre = new Vector3(stand.x, y + 1.12, stand.z);
  kit.brass.add(slab(0.52, 0.52, 0.026, 0.01, 2), facing(centre.x, centre.y, centre.z, look, pitch));
  const up = new Vector3(0, Math.cos(pitch), 0).addScaledVector(front, Math.sin(pitch));
  const right = new Vector3(Math.sin(look), 0, -Math.cos(look));
  const normal = right.clone().cross(up).normalize();
  if (normal.dot(front) < 0) normal.negate();
  kit.sign.grid(1, 1, (column, row, position, n) => {
    position.copy(centre).addScaledVector(normal, 0.0145).addScaledVector(right, (column - 0.5) * 0.48).addScaledVector(up, (row - 0.5) * 0.48);
    n.copy(normal);
    return [0.5 + column * 0.5, row];
  });
  kit.brass.band(circle(face + 0.001, y), circle(face + 0.001, y + 0.02), { segments: 8, facing: "out", from: wall.lift.from, to: wall.lift.to });
}
