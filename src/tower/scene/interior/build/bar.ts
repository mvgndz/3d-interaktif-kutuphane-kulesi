import { Color, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { linear } from "../../palette";
import type { Random } from "../../random";
import { GALLERY_HEIGHT } from "../../tower/profile";
import { SWITCH, type Kit } from "../kit";
import type { Task } from "../../tasks";
import type { FloorPlan } from "../plan";
import { addCup } from "./salon";
import { arcSolid, facing, metric, rod, slab, strut } from "./solids";

const BLACK = new Color(0.03, 0.029, 0.028);
const COUNTER = 1.02;

/** Tezgâhın üstünde açı ve derinlikle konum veren yerel çerçeve. */
function counterTop({ frame, furniture }: FloorPlan) {
  const { bar } = furniture;
  return (share: number, depth: number, up: number) => {
    const theta = bar.from + (bar.to - bar.from) * share;
    const radius = bar.inner + (bar.outer - bar.inner) * depth;
    return { theta, x: Math.cos(theta) * radius, y: frame.y + COUNTER + up, z: Math.sin(theta) * radius };
  };
}

/** Yivli koyu ahşap tezgâh, taş tabla, pirinç ayak borusu. */
function addCounter(kit: Kit, { frame, furniture }: FloorPlan) {
  const { from, to, inner, outer } = furniture.bar;
  const { y } = frame;
  const dark = { color: new Color(0.62, 0.58, 0.55) };
  const radius = (inner + outer) / 2;
  arcSolid(kit.wood, { y, radius, width: outer - inner - 0.05, height: COUNTER - 0.04, from, to, corner: 0.008 }, { ...dark, turn: true });
  const flutes = Math.round(((to - from) * outer) / 0.055);
  kit.wood.grid(flutes * 6, 1, (column, row, position, normal) => {
    const theta = from + ((to - from) * column) / (flutes * 6);
    const phase = (column / 6) * Math.PI;
    const r = outer - 0.022 + Math.abs(Math.sin(phase)) * 0.018;
    const slope = Math.cos(phase) * Math.sign(Math.sin(phase + 1e-6)) * 0.75;
    position.set(Math.cos(theta) * r, y + (row ? COUNTER - 0.1 : 0.12), Math.sin(theta) * r);
    normal.set(Math.cos(theta) + Math.sin(theta) * slope, 0, Math.sin(theta) - Math.cos(theta) * slope).normalize();
    return [row * 0.8, theta * r];
  }, dark);
  arcSolid(kit.stone, { y: y + COUNTER - 0.04, radius: radius + 0.02, width: outer - inner + 0.06, height: 0.045, from: from - 0.006, to: to + 0.006, corner: 0.01 }, {});
  arcSolid(kit.brass, { y: y + 0.17, radius: outer + 0.1, width: 0.035, height: 0.035, from: from + 0.02, to: to - 0.02, corner: 0.017 }, {});
  kit.light.band((theta, out) => out.set(Math.cos(theta) * (outer - 0.01), y + COUNTER - 0.055, Math.sin(theta) * (outer - 0.01)), (theta, out) => out.set(Math.cos(theta) * (outer - 0.01), y + COUNTER - 0.045, Math.sin(theta) * (outer - 0.01)), { segments: 24, facing: "out", from, to, kind: SWITCH.bar, color: linear("#ffd29a", 1.2) });
}

/** Pirinç espresso makinesi, değirmen ve fincanlar. */
function addEspresso(kit: Kit, at: ReturnType<typeof counterTop>) {
  const part = (share: number, depth: number, up: number) => { const p = at(share, depth, up); return facing(p.x, p.y, p.z, p.theta); };
  kit.brass.add(slab(0.56, 0.3, 0.36, 0.06, 4), part(0.24, 0.42, 0.29));
  kit.matte.add(slab(0.5, 0.06, 0.38, 0.012), part(0.24, 0.42, 0.035), { color: BLACK });
  kit.brass.add(slab(0.5, 0.016, 0.3, 0.004), part(0.24, 0.42, 0.45));
  kit.brass.add(slab(0.5, 0.12, 0.17, 0.015), part(0.24, 0.24, 0.12));
  for (const offset of [-0.022, 0.022]) {
    kit.matte.add(rod(0.036, 0.07, 18), part(0.24 + offset * 3.2, 0.8, 0.165), { color: BLACK });
    const grip = at(0.24 + offset * 3.2, 0.8, 0.14);
    const out = new Vector3(Math.cos(grip.theta), 0, Math.sin(grip.theta));
    const start = new Vector3(grip.x, grip.y, grip.z);
    strut(kit.wood, start, start.clone().addScaledVector(out, 0.15), 0.013, {}, 8);
  }
  for (const share of [0.17, 0.21, 0.25, 0.29]) {
    const cup = at(share, 0.34, 0.458);
    addCup(kit, new Vector3(cup.x, cup.y, cup.z));
  }
  kit.brass.add(rod(0.075, 0.2, 20, 0.06), part(0.44, 0.4, 0.105));
  kit.matte.add(rod(0.05, 0.16, 20, 0.085), part(0.44, 0.4, 0.29), { color: new Color(0.1, 0.055, 0.03) });
  const served = at(0.36, 0.78, 0.005);
  addCup(kit, new Vector3(served.x, served.y, served.z));
}

/** Ahşap gövdeli pikap, pirinç kol ve yanında dizili plaklar. */
function addTurntable(kit: Kit, at: ReturnType<typeof counterTop>, random: Random) {
  const deck = at(0.76, 0.5, 0);
  const put = (up: number) => facing(deck.x, deck.y + up, deck.z, deck.theta);
  const side = new Vector3(-Math.sin(deck.theta), 0, Math.cos(deck.theta));
  const out = new Vector3(Math.cos(deck.theta), 0, Math.sin(deck.theta));
  kit.wood.add(slab(0.5, 0.1, 0.38, 0.02, 3), put(0.062));
  const centre = new Vector3(deck.x, deck.y, deck.z).addScaledVector(side, 0.05);
  const spin = (geometry: Parameters<Kit["brass"]["add"]>[0], up: number) => [geometry, facing(centre.x, centre.y + up, centre.z, 0)] as const;
  kit.brass.add(...spin(rod(0.158, 0.02, 48), 0.124));
  kit.matte.add(...spin(rod(0.15, 0.005, 48), 0.137), { color: BLACK });
  for (const r of [0.07, 0.1, 0.13]) kit.matte.add(metric(new TorusGeometry(r, 0.0014, 4, 48)).rotateX(Math.PI / 2), facing(centre.x, centre.y + 0.14, centre.z, 0), { color: new Color(0.1, 0.1, 0.1) });
  kit.matte.add(...spin(rod(0.045, 0.002, 28), 0.141), { color: new Color(0.5, 0.17, 0.08) });
  const pivot = centre.clone().addScaledVector(side, -0.22).addScaledVector(out, -0.1);
  kit.brass.add(rod(0.022, 0.07, 16), facing(pivot.x, deck.y + 0.147, pivot.z, 0));
  strut(kit.brass, pivot.clone().setY(deck.y + 0.175), centre.clone().addScaledVector(side, -0.075).addScaledVector(out, 0.075).setY(deck.y + 0.152), 0.005, {}, 6);
  for (let i = 0; i < 14; i += 1) {
    const sleeve = at(0.9 + i * 0.0045, 0.42, 0.165);
    kit.matte.add(slab(0.004, 0.32, 0.32, 0.001), facing(sleeve.x, sleeve.y, sleeve.z, sleeve.theta + random.range(-0.02, 0.02)), { color: new Color().setHSL(random.pick([0.05, 0.08, 0.1, 0.58, 0.02]), random.range(0.2, 0.45), random.range(0.14, 0.42)) });
  }
}

function addBarPendants(kit: Kit, plan: FloorPlan, at: ReturnType<typeof counterTop>) {
  const ceiling = plan.frame.y + (plan.design.isLobby ? plan.frame.height - 0.24 : GALLERY_HEIGHT - 0.2);
  const dome = metric(new SphereGeometry(0.13, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2));
  for (const share of [0.16, 0.5, 0.84]) {
    const { x, z } = at(share, 0.85, 0);
    const low = plan.frame.y + 2.06;
    kit.brass.add(dome, facing(x, low, z, 0));
    kit.light.add(rod(0.118, 0.004, 24), facing(x, low + 0.004, z, 0), { kind: SWITCH.bar, color: linear("#ffcf90", 2.1) });
    kit.matte.add(rod(0.004, ceiling - low - 0.12, 4), facing(x, (ceiling + low + 0.12) / 2, z, 0), { color: BLACK });
  }
}

export function* addBar(kit: Kit, plan: FloorPlan, random: Random): Task {
  const at = counterTop(plan);
  addCounter(kit, plan);
  yield;
  addEspresso(kit, at);
  yield;
  addTurntable(kit, at, random);
  yield;
  addBarPendants(kit, plan, at);
}
