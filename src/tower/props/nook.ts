import { Color, SphereGeometry, TorusGeometry, Matrix4, Vector3 } from "three";
import { arcSolid, facing, metric, rod, slab, strut } from "../scene/interior/build/solids";
import { createKit, SWITCH, type Kit } from "../scene/interior/kit";
import { PARCEL_TABLE, type FloorPlan } from "../scene/interior/plan";
import { linear } from "../scene/palette";
import { PHILOSOPHERS } from "../themes/content";
import type { Spot } from "../themes/layout";
import { PINS, STRINGS } from "./art";
import { bustGeometries } from "./bust";
import { ART, ART_SIZE, artPanel, revolve } from "./forms";
import { addBankerLamp } from "./signature";

const TAU = Math.PI * 2;
const MARBLE = { color: new Color(0.6, 0.575, 0.53) };
const CABLE = { color: new Color(0.05, 0.045, 0.04) };
const PAPER = { color: new Color(0.74, 0.66, 0.5) };
const WALNUT = { color: new Color(0.62, 0.56, 0.52) };

/** Kendi ekseninde dönen parça; ayrı ağ olarak çizilir. */
export type Spinner = { kit: Kit; position: Vector3; tilt: number; speed: number };

const offset = (spot: Spot, across: number, toward: number) => {
  const [out, side] = [{ x: Math.cos(spot.facing), z: Math.sin(spot.facing) }, { x: Math.sin(spot.facing), z: -Math.cos(spot.facing) }];
  return { x: spot.x + side.x * across + out.x * toward, z: spot.z + side.z * across + out.z * toward };
};

/** Tavandan inen dar açılı galeri spotu. */
function addSpot(kit: Kit, { frame }: FloorPlan, { x, z }: { x: number; z: number }) {
  const [top, low] = [frame.y + frame.height - 0.16, frame.y + 3.32];
  kit.matte.add(rod(0.005, top - low, 4), facing(x, (top + low) / 2, z, 0), CABLE);
  kit.brass.add(rod(0.045, 0.16, 16), facing(x, low, z, 0));
  kit.light.add(rod(0.034, 0.006, 16), facing(x, low - 0.083, z, 0), { kind: SWITCH.gallery, color: linear("#ffe0b4", 2.6) });
}

function addPhilosophy(kit: Kit, plan: FloorPlan, layout: Extract<FloorPlan["nook"], { theme: "philosophy" }>) {
  const { y } = plan.frame;
  const { bench } = layout;
  const arc = { x: bench.x, z: bench.z, from: bench.from, to: bench.to };
  arcSolid(kit.stone, { ...arc, y, radius: bench.radius, width: bench.width - 0.09, height: 0.36, from: bench.from + 0.04, to: bench.to - 0.04, corner: 0.012 }, {});
  arcSolid(kit.stone, { ...arc, y: y + 0.36, radius: bench.radius, width: bench.width, height: 0.075, corner: 0.02 }, {});
  arcSolid(kit.brass, { ...arc, y: y + 0.335, radius: bench.radius, width: bench.width - 0.07, height: 0.02, corner: 0.004 }, {});
  layout.busts.forEach((spot, i) => {
    const { form } = PHILOSOPHERS[i]!;
    const at = { x: spot.x, y, z: spot.z };
    revolve(kit.stone, at, [[0.205, 0], [0.205, 0.07], [0.175, 0.1], [0.165, 0.13]], { segments: 28 });
    revolve(kit.stone, { ...at, y: y + 0.13 }, [[0.152, 0], [0.142, 0.87]], { segments: 64, flutes: 16, depth: 0.013 });
    revolve(kit.stone, { ...at, y: y + 1 }, [[0.148, 0], [0.19, 0.06], [0.195, 0.11], [0, 0.11]], { segments: 28 });
    revolve(kit.matte, { ...at, y: y + 1.11 }, [[0.085, 0], [0.07, 0.03], [0.075, 0.05]], { ...MARBLE, segments: 24 });
    for (const geometry of bustGeometries(form)) kit.matte.add(geometry, facing(at.x, y + 1.15, at.z, spot.facing + form.turn), MARBLE);
    const plaque = offset(spot, 0, 0.162);
    kit.brass.add(slab(0.262, 0.202, 0.012, 0.004), facing(plaque.x, y + 0.72, plaque.z, spot.facing));
    const face = offset(spot, 0, 0.1695);
    artPanel(kit, { ...face, y: y + 0.72 }, spot.facing, 0.25, 0.19, ART.plaque[i]!);
    addSpot(kit, plan, offset(spot, 0, 0.3));
  });
}

function addMystery(kit: Kit, plan: FloorPlan, { desk, board }: Extract<FloorPlan["nook"], { theme: "mystery" }>) {
  const { y } = plan.frame;
  const put = (spot: Spot, across: number, lift: number, toward: number, turn = 0) => { const { x, z } = offset(spot, across, toward); return facing(x, y + lift, z, spot.facing + turn); };
  kit.wood.add(slab(1.4, 0.045, 0.64, 0.01), put(desk, 0, 0.755, 0), WALNUT);
  kit.matte.add(slab(1.02, 0.006, 0.4, 0.002), put(desk, 0, 0.78, 0), { color: new Color(0.016, 0.05, 0.034) });
  for (const side of [-1, 1]) {
    kit.wood.add(slab(0.38, 0.72, 0.56, 0.008), put(desk, side * 0.48, 0.37, 0), { ...WALNUT, turn: true });
    for (let drawer = 0; drawer < 3; drawer += 1) {
      kit.wood.add(slab(0.32, 0.2, 0.012, 0.004), put(desk, side * 0.48, 0.15 + drawer * 0.225, 0.285), WALNUT);
      kit.brass.add(slab(0.09, 0.014, 0.02, 0.004), put(desk, side * 0.48, 0.17 + drawer * 0.225, 0.3));
    }
  }
  kit.wood.add(slab(0.6, 0.34, 0.02, 0.004), put(desk, 0, 0.55, -0.24), WALNUT);
  const lamp = offset(desk, -0.5, -0.12);
  addBankerLamp(kit, lamp.x, y + 0.778, lamp.z, desk.facing);

  // Üst üste dosyalar; en üsttekinin kapağı atlastadır.
  for (const [i, turn] of [0.12, -0.08, 0.2].entries()) kit.matte.add(slab(0.25, 0.013, 0.33, 0.003), put(desk, 0.34, 0.79 + i * 0.014, 0.02, turn), i === 1 ? PAPER : { color: new Color(0.42, 0.26, 0.11) });
  const cover = offset(desk, 0.34, 0.02);
  artPanel(kit, { ...cover, y: y + 0.829 }, desk.facing + 0.2, 0.23, 0.3, ART.dossier, Math.PI / 2);
  for (const [across, turn] of [[-0.1, 0.1], [0.02, -0.14]] as const) kit.matte.add(slab(0.21, 0.002, 0.28, 0.0008), put(desk, across, 0.785, 0.04, turn), { color: new Color(0.82, 0.76, 0.63) });
  const lens = new TorusGeometry(0.052, 0.007, 8, 28).rotateX(Math.PI / 2);
  kit.brass.add(metric(lens), put(desk, -0.12, 0.795, 0.1));
  const [near, far] = [offset(desk, -0.07, 0.13), offset(desk, 0.04, 0.2)];
  strut(kit.wood, new Vector3(near.x, y + 0.795, near.z), new Vector3(far.x, y + 0.795, far.z), 0.009, WALNUT, 8);
  const [nib, end] = [offset(desk, 0.1, 0.1), offset(desk, 0.18, -0.05)];
  strut(kit.brass, new Vector3(nib.x, y + 0.793, nib.z), new Vector3(end.x, y + 0.793, end.z), 0.005, { color: new Color(0.3, 0.28, 0.26) }, 8);

  const [width, height, middle] = [1.64, 0.82, 1.52];
  kit.wood.add(slab(width + 0.1, height + 0.1, 0.03, 0.008), put(board, 0, middle, -0.02), WALNUT);
  for (const side of [-1, 1]) {
    kit.wood.add(slab(width + 0.12, 0.055, 0.05, 0.01), put(board, 0, middle + side * (height / 2 + 0.03), 0.01), WALNUT);
    kit.wood.add(slab(0.055, 2.02, 0.05, 0.01), put(board, side * (width / 2 + 0.03), 1.01, 0.01), { ...WALNUT, turn: true });
    kit.wood.add(slab(0.06, 0.05, 0.1, 0.01), put(board, side * (width / 2 + 0.03), 0.025, 0.02), WALNUT);
  }
  const face = offset(board, 0, 0.006);
  artPanel(kit, { ...face, y: y + middle }, board.facing, width, height, ART.main);
  const pin = (index: number) => { const [u, v] = PINS[index]!; const { x, z } = offset(board, (u - 0.5) * width, 0.024); return new Vector3(x, y + middle + (0.5 - v) * height, z); };
  const head = metric(new SphereGeometry(0.011, 10, 8));
  PINS.forEach((_, i) => { const { x, y: up, z } = pin(i); kit.brass.add(head, facing(x, up, z, 0)); });
  for (const [a, b] of STRINGS) strut(kit.matte, pin(a), pin(b), 0.0028, { color: new Color(0.5, 0.02, 0.016) }, 4);
  addSpot(kit, plan, offset(board, 0, 0.75));
}

function addLiterature(kit: Kit, plan: FloorPlan, { chair, table }: Extract<FloorPlan["nook"], { theme: "literature" }>) {
  const { y: ground } = plan.frame;
  const y = ground + 0.016;
  const tone = { color: new Color(plan.design.pillows[0]).lerp(new Color("#7a3b26"), 0.35) };
  const ring = { x: chair.x, z: chair.z };
  // Kanatlı okuma koltuğu: yüksek sırt, dolgun oturak, ceviz ayaklar.
  arcSolid(kit.boucle, { ...ring, y: y + 0.14, radius: 0.21, width: 0.42, height: 0.28, from: 0, to: TAU, corner: 0.09, crown: 0.014 }, tone);
  arcSolid(kit.boucle, { ...ring, y: y + 0.2, radius: 0.385, width: 0.17, height: 0.46, from: chair.facing + 0.95, to: chair.facing + TAU - 0.95, corner: 0.08, isRounded: true }, tone);
  arcSolid(kit.boucle, { ...ring, y: y + 0.55, radius: 0.4, width: 0.15, height: 0.5, from: chair.facing + 1.85, to: chair.facing + TAU - 1.85, corner: 0.07, isRounded: true }, tone);
  for (const turn of [0.8, 2.35, 3.93, 5.5]) kit.wood.add(rod(0.016, 0.15, 10, 0.024), facing(chair.x + Math.cos(chair.facing + turn) * 0.27, y + 0.075, chair.z + Math.sin(chair.facing + turn) * 0.27, 0), WALNUT);

  revolve(kit.wood, { x: table.x, y, z: table.z }, [[0.17, 0], [0.17, 0.02], [0.035, 0.05], [0.026, 0.3], [0.04, 0.5], [0.05, 0.53]], { ...WALNUT, segments: 24 });
  revolve(kit.wood, { x: table.x, y: y + 0.53, z: table.z }, [[0.24, 0], [0.262, 0.012], [0.262, 0.03], [0, 0.034]], { ...WALNUT, segments: 36 });
  const lamp = offset(table, 0.06, -0.1);
  addBankerLamp(kit, lamp.x, y + 0.562, lamp.z, table.facing);
  // Açık duran kitap ve altındaki iki cilt; ikisi de adsızdır.
  const book = offset(table, -0.06, 0.09);
  kit.matte.add(slab(0.26, 0.018, 0.19, 0.004), facing(book.x, y + 0.574, book.z, table.facing + 0.3), { color: new Color(0.11, 0.045, 0.025) });
  for (const side of [-1, 1]) {
    const page = offset({ ...book, facing: table.facing + 0.3 }, side * 0.062, 0);
    kit.matte.add(slab(0.122, 0.016, 0.178, 0.005), facing(page.x, y + 0.59, page.z, table.facing + 0.3).multiply(new Matrix4().makeRotationZ(side * -0.1)), { color: new Color(0.8, 0.74, 0.6) });
  }
  addSpot(kit, plan, offset(chair, 0.4, 0.35));
}

function addDiscovery(kit: Kit, plan: FloorPlan, { globe, orrery }: Extract<FloorPlan["nook"], { theme: "history_science_art" }>): Spinner[] {
  const { y } = plan.frame;
  const [radius, middle] = [0.335, 0.98];
  for (let i = 0; i < 4; i += 1) {
    const angle = globe.facing + Math.PI / 4 + (i * Math.PI) / 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    strut(kit.wood, new Vector3(globe.x + cos * 0.3, y, globe.z + sin * 0.3), new Vector3(globe.x + cos * 0.41, y + middle - 0.03, globe.z + sin * 0.41), 0.019, WALNUT, 10);
    strut(kit.wood, new Vector3(globe.x + cos * 0.32, y + 0.24, globe.z + sin * 0.32), new Vector3(globe.x, y + 0.24, globe.z), 0.012, WALNUT, 8);
  }
  arcSolid(kit.wood, { x: globe.x, z: globe.z, y: y + middle - 0.02, radius: 0.425, width: 0.09, height: 0.032, from: 0, to: TAU, corner: 0.008 }, WALNUT);
  arcSolid(kit.brass, { x: globe.x, z: globe.z, y: y + middle + 0.0125, radius: 0.425, width: 0.03, height: 0.004, from: 0, to: TAU, corner: 0.0015 }, {});
  kit.brass.add(metric(new TorusGeometry(radius + 0.028, 0.009, 8, 56)), facing(globe.x, y + middle, globe.z, globe.facing + 0.5));
  revolve(kit.brass, { x: globe.x, y: y + 0.24, z: globe.z }, [[0.05, 0], [0.02, 0.05], [0.014, 0.36]], { segments: 16 });

  const ball = createKit();
  ball.art.grid(48, 28, (column, row, position, normal) => {
    const [lon, lat] = [(column / 48) * TAU, (row / 28 - 0.5) * Math.PI];
    normal.set(Math.cos(lat) * Math.cos(-lon), Math.sin(lat), Math.cos(lat) * Math.sin(-lon));
    position.copy(normal).multiplyScalar(radius);
    const [, , width, height] = ART.main;
    return [(column / 48) * (width / ART_SIZE), 1 - ((1 - row / 28) * height) / ART_SIZE];
  });

  revolve(kit.wood, { x: orrery.x, y, z: orrery.z }, [[0.2, 0], [0.2, 0.025], [0.05, 0.07], [0.035, 0.4], [0.055, 0.7], [0.06, 0.74]], { ...WALNUT, segments: 24 });
  revolve(kit.wood, { x: orrery.x, y: y + 0.74, z: orrery.z }, [[0.29, 0], [0.31, 0.012], [0.31, 0.034], [0, 0.036]], { ...WALNUT, segments: 36 });
  revolve(kit.brass, { x: orrery.x, y: y + 0.776, z: orrery.z }, [[0.09, 0], [0.09, 0.012], [0.02, 0.04], [0.012, 0.33]], { segments: 20 });
  kit.light.add(metric(new SphereGeometry(0.042, 20, 14)), facing(orrery.x, y + 1.13, orrery.z, 0), { kind: SWITCH.fixed, color: linear("#ffc56e", 1.5) });
  const arms = createKit();
  for (const [reach, size, angle, tint] of [[0.1, 0.013, 0.4, [1, 0.9, 0.8]], [0.155, 0.019, 2.3, [1, 0.72, 0.5]], [0.21, 0.021, 4.1, [0.55, 0.8, 1]], [0.28, 0.031, 5.4, [1, 0.85, 0.62]]] as const) {
    const [x, z] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
    strut(arms.brass, new Vector3(0, -0.03, 0), new Vector3(x, -0.03, z), 0.0035, {}, 6);
    strut(arms.brass, new Vector3(x, -0.03, z), new Vector3(x, 0, z), 0.003, {}, 6);
    arms.brass.add(metric(new SphereGeometry(size, 16, 12)), facing(x, size, z, 0), { color: new Color(...tint) });
  }
  addSpot(kit, plan, offset(globe, 0.4, 0.45));
  return [
    { kit: ball, position: new Vector3(globe.x, y + middle, globe.z), tilt: 0.41, speed: 0.09 },
    { kit: arms, position: new Vector3(orrery.x, y + 1.13, orrery.z), tilt: 0, speed: 0.22 },
  ];
}

/** Katın temasına ait köşe. Dönen parçaları ayrıca döndürür. */
export function addNook(kit: Kit, plan: FloorPlan): Spinner[] {
  const { nook } = plan;
  if (!nook) return [];
  if (nook.theme === "philosophy") addPhilosophy(kit, plan, nook);
  else if (nook.theme === "mystery") addMystery(kit, plan, nook);
  else if (nook.theme === "literature") addLiterature(kit, plan, nook);
  else return addDiscovery(kit, plan, nook);
  return [];
}

/** Her katta bir tane: keten kâğıda sarılmış üç sürpriz kitap. */
export function addParcels(kit: Kit, { frame, furniture }: FloorPlan) {
  const { x, z, theta } = furniture.parcels;
  const { y } = frame;
  const spot: Spot = { x, z, facing: theta + Math.PI };
  const { radius, height } = PARCEL_TABLE;
  revolve(kit.wood, { x, y, z }, [[0.26, 0], [0.26, 0.03], [0.07, 0.09], [0.045, 0.35], [0.07, 0.68], [0.09, height - 0.04]], { ...WALNUT, segments: 28 });
  revolve(kit.wood, { x, y: y + height - 0.04, z }, [[radius - 0.03, 0], [radius, 0.012], [radius, 0.034], [0, 0.04]], { ...WALNUT, segments: 48 });
  const lamp = offset(spot, 0, -0.27);
  addBankerLamp(kit, lamp.x, y + height, lamp.z, spot.facing);
  for (const [across, toward, turn, lift] of [[-0.23, 0.03, -0.32, 0], [0, 0.1, 0.05, 0], [0.23, 0.02, 0.36, 0]] as const) {
    const at = offset(spot, across, toward);
    const facingAt = spot.facing + turn;
    const pitch = -0.3;
    const base = facing(at.x, y + height + 0.122 + lift, at.z, facingAt, pitch);
    kit.boucle.add(slab(0.17, 0.25, 0.042, 0.007), base, { color: new Color(0.6, 0.5, 0.35) });
    for (const [w, h] of [[0.174, 0.009], [0.009, 0.254]] as const) kit.matte.add(slab(w, h, 0.047, 0.002), base, { color: new Color(0.26, 0.05, 0.035) });
    const front = offset({ ...at, facing: facingAt }, 0.036, 0.0255);
    artPanel(kit, { ...front, y: y + height + 0.075 }, facingAt, 0.062, 0.062, ART.tag, -pitch);
  }
}
