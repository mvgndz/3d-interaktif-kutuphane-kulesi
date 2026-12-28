import { Color, SphereGeometry, Vector3 } from "three";
import { linear } from "../../palette";
import type { Random } from "../../random";
import { SWITCH, type Kit } from "../kit";
import type { FloorPlan } from "../plan";
import { arcSolid, facing, metric, pillow, rod, strut } from "./solids";

const TAU = Math.PI * 2;
const BASE = new Color(0.55, 0.5, 0.47);

/** Alçak traverten şömine: taş halka, koyu ocak çanağı ve pirinç ağız. */
export function addFireTable(kit: Kit, { frame, furniture }: FloorPlan) {
  const { x, z, outer } = furniture.fire;
  const ring = { x, z, from: 0, to: TAU };
  arcSolid(kit.stone, { ...ring, y: frame.y + 0.07, radius: outer - 0.17, width: 0.34, height: 0.34, corner: 0.03 }, {});
  arcSolid(kit.matte, { ...ring, y: frame.y, radius: outer - 0.24, width: 0.26, height: 0.09, corner: 0.01 }, { color: new Color(0.03, 0.028, 0.026) });
  arcSolid(kit.brass, { ...ring, y: frame.y + 0.385, radius: outer - 0.365, width: 0.045, height: 0.045, corner: 0.012 }, {});
  kit.matte.band((theta, out) => out.set(x + Math.cos(theta) * 0.01, frame.y + 0.27, z + Math.sin(theta) * 0.01), (theta, out) => out.set(x + Math.cos(theta) * (outer - 0.33), frame.y + 0.37, z + Math.sin(theta) * (outer - 0.33)), { segments: 40, facing: "up", color: new Color(0.02, 0.018, 0.016) });
}

/** Kavisli bukle koltuk: oturma minderi, tek parça sırt, koyu ahşap kaide. */
export function addSofa(kit: Kit, { frame, furniture, design }: FloorPlan, random: Random) {
  const { fire, sofa } = furniture;
  const { x, z } = fire;
  const seat = new Color(design.seat);
  const { from, to, radius, depth } = sofa;
  const y = frame.y + 0.016;
  arcSolid(kit.wood, { x, z, y, radius, width: depth - 0.16, height: 0.09, from: from + 0.03, to: to - 0.03, corner: 0.01, isRounded: true }, { color: BASE });
  arcSolid(kit.boucle, { x, z, y: y + 0.08, radius, width: depth, height: 0.2, from, to, corner: 0.07, isRounded: true }, { color: seat });
  arcSolid(kit.boucle, { x, z, y: y + 0.265, radius: radius - 0.1, width: depth - 0.24, height: 0.165, from, to, corner: 0.07, crown: 0.02, isRounded: true }, { color: seat });
  arcSolid(kit.boucle, { x, z, y: y + 0.26, radius: radius + depth / 2 - 0.13, width: 0.27, height: 0.49, from: from + 0.01, to: to - 0.01, corner: 0.12, isRounded: true }, { color: seat });

  for (const [share, tone, size, twist] of [[0.08, 0, 0.5, 0.2], [0.2, 1, 0.44, -0.25], [0.52, 2, 0.46, 0.12], [0.82, 1, 0.5, 0.22], [0.93, 0, 0.42, -0.18]] as const) {
    const theta = from + (to - from) * share;
    const r = radius + depth / 2 - 0.36;
    kit.boucle.add(pillow(size, size, 0.19), facing(x + Math.cos(theta) * r, y + 0.43 + size * 0.47, z + Math.sin(theta) * r, theta + Math.PI + twist + random.range(-0.05, 0.05), -0.26), { color: new Color(design.pillows[tone]) });
  }
}

/** Ateşe dönük iki tek kişilik koltuk ve aralarındaki sehpa. */
export function addChairs(kit: Kit, { frame, furniture, design }: FloorPlan) {
  const { fire, chairs } = furniture;
  const tone = new Color(design.pillows[1]).lerp(new Color(design.seat), 0.25);
  const y = frame.y + 0.016;
  chairs.forEach(({ x, z }, index) => {
    const toFire = Math.atan2(fire.z - z, fire.x - x);
    const ring = { x, z };
    kit.brass.add(rod(0.03, 0.12, 10), facing(x, y + 0.06, z, 0));
    kit.brass.add(rod(0.24, 0.016, 28), facing(x, y + 0.008, z, 0));
    arcSolid(kit.boucle, { ...ring, y: y + 0.13, radius: 0.2, width: 0.4, height: 0.29, from: 0, to: TAU, corner: 0.09, crown: 0.012 }, { color: tone });
    arcSolid(kit.boucle, { ...ring, y: y + 0.2, radius: 0.37, width: 0.17, height: 0.5, from: toFire + 1.02, to: toFire + TAU - 1.02, corner: 0.08, isRounded: true }, { color: tone });
    if (index === 0) kit.boucle.add(pillow(0.36, 0.3, 0.14), facing(x - Math.cos(toFire) * 0.17, y + 0.57, z - Math.sin(toFire) * 0.17, toFire, -0.3), { color: new Color(design.pillows[0]) });
  });
  const [{ x: tx, z: tz }] = furniture.tables;
  kit.stone.add(rod(0.23, 0.035, 32), facing(tx, y + 0.47, tz, 0));
  kit.brass.add(rod(0.022, 0.45, 12), facing(tx, y + 0.23, tz, 0));
  kit.brass.add(rod(0.15, 0.014, 28), facing(tx, y + 0.007, tz, 0));
  addCup(kit, new Vector3(tx + 0.07, y + 0.488, tz - 0.03));
}

export function addCup(kit: Kit, at: Vector3) {
  const china = { color: new Color(0.78, 0.75, 0.69) };
  kit.matte.add(rod(0.062, 0.008, 20, 0.07), facing(at.x, at.y + 0.004, at.z, 0), china);
  kit.matte.add(rod(0.026, 0.055, 18, 0.04), facing(at.x, at.y + 0.036, at.z, 0), china);
  kit.matte.add(rod(0.034, 0.002, 18), facing(at.x, at.y + 0.0605, at.z, 0), { color: new Color(0.035, 0.015, 0.006) });
}

/** Ayaklı okuma lambası: pirinç gövde, kumaş başlık. `group` Faz 5'teki anahtar numarasıdır. */
export function addFloorLamp(kit: Kit, x: number, y: number, z: number, group: number) {
  kit.brass.add(rod(0.15, 0.022, 32), facing(x, y + 0.011, z, 0));
  kit.brass.add(rod(0.011, 1.5, 10), facing(x, y + 0.76, z, 0));
  const shade = { kind: group, color: linear("#ffcf95", 0.82) };
  const ring = (radius: number, lift: number) => (theta: number, out: Vector3) => out.set(x + Math.cos(theta) * radius, y + lift, z + Math.sin(theta) * radius);
  kit.light.band(ring(0.22, 1.38), ring(0.15, 1.68), { ...shade, segments: 32, facing: "out" });
  kit.light.band(ring(0.01, 1.42), ring(0.2, 1.42), { ...shade, segments: 32, facing: "down", color: linear("#ffd9a6", 1.7) });
  kit.brass.band(ring(0.223, 1.372), ring(0.223, 1.386), { segments: 32, facing: "out" }).band(ring(0.152, 1.674), ring(0.152, 1.688), { segments: 32, facing: "out" });
}

/** Salonun üstündeki avize; türü katın karakterinden gelir. Dış görünümdekiyle aynı ailedendir. */
export function addChandelier(kit: Kit, { frame, furniture, design }: FloorPlan, random: Random) {
  const { x, z } = furniture.fire;
  const top = frame.y + frame.height - 0.16;
  const cable = { color: new Color(0.05, 0.045, 0.04) };
  const bulb = { kind: SWITCH.salon, color: linear("#ffc987", 3.6) };
  if (design.pendant === "ring") {
    for (const [radius, drop] of [[1.25, 1.75], [0.85, 2.25], [0.5, 2.7]] as const) {
      arcSolid(kit.brass, { x, z, y: top - drop, radius, width: 0.035, height: 0.06, from: 0, to: TAU, corner: 0.008 }, {});
      const ring = (r: number, y: number) => (theta: number, out: Vector3) => out.set(x + Math.cos(theta) * r, y, z + Math.sin(theta) * r);
      kit.light.band(ring(radius - 0.014, top - drop - 0.004), ring(radius + 0.014, top - drop - 0.004), { ...bulb, color: linear("#ffd6a0", 2.6), segments: 72, facing: "down" });
      for (let i = 0; i < 3; i += 1) {
        const theta = (i / 3) * TAU + radius;
        strut(kit.matte, new Vector3(x + Math.cos(theta) * radius, top - drop + 0.05, z + Math.sin(theta) * radius), new Vector3(x + Math.cos(theta) * 0.12, top, z + Math.sin(theta) * 0.12), 0.004, cable, 4);
      }
    }
    kit.brass.add(rod(0.16, 0.04, 28), facing(x, top, z, 0));
    return;
  }
  const isGlobe = design.pendant === "globes";
  const count = design.isLobby ? 19 : 11;
  const globe = metric(new SphereGeometry(0.085, 18, 12));
  const tube = rod(0.026, 0.62, 12);
  for (let i = 0; i < count; i += 1) {
    const theta = i * 2.39996;
    const radius = 0.24 + Math.sqrt(i / count) * (design.isLobby ? 1.7 : 1.15);
    const drop = random.range(1.1, 2.9) - radius * 0.25;
    const [px, pz] = [x + Math.cos(theta) * radius, z + Math.sin(theta) * radius];
    kit.light.add(isGlobe ? globe : tube, facing(px, top - drop, pz, 0), isGlobe ? bulb : { ...bulb, color: linear("#ffd6a0", 2.3) });
    const cap = isGlobe ? 0.1 : 0.34;
    kit.brass.add(rod(isGlobe ? 0.022 : 0.03, 0.06, 10), facing(px, top - drop + cap, pz, 0));
    kit.matte.add(rod(0.004, drop - cap, 4), facing(px, top - (drop - cap) / 2, pz, 0), cable);
  }
}
