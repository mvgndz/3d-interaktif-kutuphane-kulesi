import { Color, ExtrudeGeometry, Matrix4, Mesh, RingGeometry, ShaderMaterial, Shape, ShapeGeometry, TorusGeometry, Vector3, type IUniform } from "three";
import { circle } from "../scene/interior/build/architecture";
import { addCup } from "../scene/interior/build/salon";
import { arcSolid, facing, metric, pillow, rod, slab, strut } from "../scene/interior/build/solids";
import { deg } from "../scene/interior/frame";
import { SWITCH, type Kit } from "../scene/interior/kit";
import type { RoomUniforms } from "../scene/interior/lighting";
import type { FloorPlan } from "../scene/interior/plan";
import { PAVILION } from "../scene/interior/roof-plan";
import { linear } from "../scene/palette";
import type { Random } from "../scene/random";
import { NOISE_GLSL, OUTPUT_GLSL, SCENE_GLSL } from "../scene/shaders/common";
import { DITHER_GLSL } from "../scene/shaders/room";
import type { TowerProfile } from "../scene/tower/profile";
import { layoutRoof } from "../themes/layout";
import { revolve } from "./forms";
import { addBankerLamp } from "./signature";

const TAU = Math.PI * 2;
const LACQUER = { color: new Color(0.74, 0.7, 0.62) };
const EBONY = { color: new Color(0.02, 0.019, 0.018) };
const WALNUT = { color: new Color(0.62, 0.56, 0.52) };
const BRONZE = { color: new Color(0.42, 0.4, 0.38) };

/** Köşkün parkesi, çevresindeki ahşap deck ve su çanağının taş terası. */
export function addRoofGround(kit: Kit, profile: TowerProfile, { frame, surfaces, design }: FloorPlan) {
  const { y } = frame;
  const edge = (theta: number) => frame.outer(theta) + 0.34;
  kit.parquet.band(circle(PAVILION.core, y), circle(PAVILION.radius, y), { segments: 96, facing: "up", planar: true });
  const stone = surfaces.find((surface) => surface.shape === "sector");
  const sector = stone?.shape === "sector" ? stone : { from: 0, to: 0 };
  kit.paving.band(circle(PAVILION.radius + 0.06, y), (theta, out) => out.set(Math.cos(theta) * edge(theta), y, Math.sin(theta) * edge(theta)), { segments: 40, facing: "up", planar: true, from: sector.from, to: sector.to });
  const inStone = (theta: number) => ((((theta - sector.from) % TAU) + TAU) % TAU) < sector.to - sector.from;

  // Deck: kolun eksenine dik tahtalar; uçlarını bronz bordür kapatır.
  const axis = frame.theta(0);
  const [along, across] = [new Vector3(-Math.sin(axis), 0, Math.cos(axis)), new Vector3(Math.cos(axis), 0, Math.sin(axis))];
  const [board, gap, step] = [0.142, 0.009, 0.06];
  const at = (s: number, v: number) => along.clone().multiplyScalar(s).addScaledVector(across, v).setY(y);
  for (let v = -9.6, index = 0; v < 9.6; v += board + gap, index += 1) {
    let start: number | null = null;
    for (let s = -9.6; s <= 9.6 + step; s += step) {
      const point = at(s, v + board / 2);
      const radius = Math.hypot(point.x, point.z);
      const theta = Math.atan2(point.z, point.x);
      const isDeck = radius > PAVILION.radius + 0.02 && radius < edge(theta) && !inStone(theta);
      if (isDeck && start === null) start = s;
      if (!isDeck && start !== null) {
        const tone = 0.82 + 0.3 * Math.abs(Math.sin(index * 12.9898 + start * 3.1));
        kit.deck.quad(at(start, v), at(s, v), at(s, v + board), at(start, v + board), new Vector3(0, 1, 0), { color: new Color(tone, tone * 0.985, tone * 0.96) });
        start = null;
      }
    }
  }
  const trim = { segments: 120, color: BRONZE.color } as const;
  kit.brass
    .band(circle(PAVILION.radius - 0.02, y + 0.004), circle(PAVILION.radius + 0.1, y + 0.004), { ...trim, facing: "up" })
    .band((theta, out) => out.set(Math.cos(theta) * (edge(theta) - 0.1), y + 0.006, Math.sin(theta) * (edge(theta) - 0.1)), (theta, out) => profile.point(theta, y + 0.006, 1, 0.02, out), { ...trim, facing: "up" });
  for (const theta of [sector.from, sector.to]) {
    const [inner, outer] = [PAVILION.radius, edge(theta)];
    kit.brass.add(slab(0.06, 0.012, outer - inner, 0.004), facing((Math.cos(theta) * (inner + outer)) / 2, y + 0.003, (Math.sin(theta) * (inner + outer)) / 2, theta), BRONZE);
  }
  // Korkuluğun dibindeki gizli çizgi ışık.
  kit.light.band((theta, out) => out.set(Math.cos(theta) * (edge(theta) + 0.02), y + 0.03, Math.sin(theta) * (edge(theta) + 0.02)), (theta, out) => out.set(Math.cos(theta) * (edge(theta) + 0.02), y + 0.055, Math.sin(theta) * (edge(theta) + 0.02)), { segments: 120, facing: "in", kind: SWITCH.fixed, color: linear("#ffcf95", 1.1) });

  for (const surface of surfaces) {
    if (surface.type !== "carpet" || surface.shape !== "circle") continue;
    const ring = (r: number, lift: number) => (theta: number, out: Vector3) => out.set(surface.x + Math.cos(theta) * r, y + lift, surface.z + Math.sin(theta) * r);
    const [field, border] = [new Color(design.carpet.field), new Color(design.carpet.border)];
    for (const [a, b, color] of [[0.01, 0.86, field], [0.86, 0.9, border], [0.9, 1, field]] as const) kit.carpet.band(ring(surface.radius * a, 0.014), ring(surface.radius * b, 0.014), { segments: 64, facing: "up", planar: true, color });
  }
}

/** Şömine çekirdeği, kolonlar; çatının kendisi ayrı gruptadır ve kesitte kalkar. */
export function addPavilion(kit: Kit, roof: Kit, { frame, furniture }: FloorPlan) {
  const { y, height } = frame;
  const top = y + height;
  const core = PAVILION.core;
  kit.stone.band(circle(core, y), circle(core, top), { segments: 72, facing: "out" });
  kit.cap.band(circle(0.02, top + 0.004), circle(core + 0.09, top + 0.004), { segments: 60, facing: "up" }).band(circle(core + 0.09, top - 0.06), circle(core + 0.09, top + 0.004), { segments: 60, facing: "out" });
  for (const phi of layoutRoof.columns) {
    const { x, z } = frame.at(deg(phi), PAVILION.radius - 0.02);
    kit.brass.add(rod(0.045, height, 20), facing(x, y + height / 2, z, 0), BRONZE);
    kit.brass.add(rod(0.085, 0.03, 24), facing(x, y + 0.015, z, 0), BRONZE);
  }

  const [inner, outer] = [core - 0.02, PAVILION.radius + 0.28];
  const ring = { segments: 96 } as const;
  roof.wood.band(circle(inner, top + 0.02), circle(outer - 0.02, top + 0.02), { ...ring, facing: "down", color: new Color(0.5, 0.46, 0.43) });
  for (let i = 0; i < 72; i += 1) {
    const theta = (i / 72) * TAU;
    const [out, side] = [new Vector3(Math.cos(theta), 0, Math.sin(theta)), new Vector3(-Math.sin(theta), 0, Math.cos(theta))];
    const at = (r: number, a: number, up: number) => out.clone().multiplyScalar(r).addScaledVector(side, a * 0.035).setY(top + up);
    roof.wood.quad(at(core + 0.35, -1, -0.07), at(outer - 0.15, -1, -0.07), at(outer - 0.15, 1, -0.07), at(core + 0.35, 1, -0.07), new Vector3(0, -1, 0));
    for (const a of [-1, 1]) roof.wood.quad(at(core + 0.35, a, -0.07), at(outer - 0.15, a, -0.07), at(outer - 0.15, a, 0.02), at(core + 0.35, a, 0.02), side.clone().multiplyScalar(a));
  }
  roof.brass.band(circle(outer, top - 0.05), circle(outer + 0.03, top + 0.26), { ...ring, facing: "out", color: BRONZE.color }).band(circle(outer - 0.16, top - 0.05), circle(outer, top - 0.05), { ...ring, facing: "down", color: BRONZE.color });
  roof.matte.band(circle(0.02, top + 0.3), circle(outer + 0.03, top + 0.26), { ...ring, facing: "up", color: new Color(0.07, 0.064, 0.058) });
  for (const radius of [core + 0.22, outer - 0.2]) roof.light.band(circle(radius, top - 0.005), circle(radius + 0.05, top - 0.005), { ...ring, facing: "down", kind: SWITCH.salon, color: linear("#ffd39c", 1.35) });

  // Heykelsi avize: birbirine geçen üç eğik pirinç halka.
  const centre = frame.at(0, 3.05);
  const turn = new Matrix4();
  for (const [radius, drop, tilt, spin] of [[0.92, 0.62, 0.2, 0.3], [0.66, 0.78, -0.3, 1.7], [0.44, 0.98, 0.42, 3.1]] as const) {
    const place = (geometry: TorusGeometry) => metric(geometry).rotateX(Math.PI / 2).rotateZ(tilt).rotateY(spin);
    turn.makeTranslation(centre.x, top - drop, centre.z);
    roof.brass.add(place(new TorusGeometry(radius, 0.02, 8, 72)), turn);
    turn.makeTranslation(centre.x, top - drop - 0.016, centre.z);
    roof.light.add(place(new TorusGeometry(radius, 0.0135, 6, 72)), turn, { kind: SWITCH.salon, color: linear("#ffcf90", 2.7) });
    for (const angle of [spin, spin + TAU / 2]) roof.matte.add(rod(0.0035, drop, 4), facing(centre.x + Math.cos(angle) * radius * 0.96, top - drop / 2, centre.z + Math.sin(angle) * radius * 0.96, 0), EBONY);
  }
  void furniture;
}

/** Çekirdeğe eşmerkezli, geniş bukle koltuk; şömineye bakar. */
export function addRoofSofa(kit: Kit, { frame, furniture, design }: FloorPlan, random: Random) {
  const { from, to, radius, depth } = furniture.sofa;
  const y = frame.y;
  const seat = { color: new Color(design.seat) };
  arcSolid(kit.wood, { y, radius, width: depth - 0.16, height: 0.09, from: from + 0.02, to: to - 0.02, corner: 0.01, isRounded: true }, WALNUT);
  arcSolid(kit.boucle, { y: y + 0.08, radius, width: depth, height: 0.2, from, to, corner: 0.07, isRounded: true }, seat);
  arcSolid(kit.boucle, { y: y + 0.265, radius: radius - 0.1, width: depth - 0.24, height: 0.165, from: from + 0.01, to: to - 0.01, corner: 0.07, crown: 0.02, isRounded: true }, seat);
  arcSolid(kit.boucle, { y: y + 0.26, radius: radius + depth / 2 - 0.13, width: 0.27, height: 0.5, from: from + 0.01, to: to - 0.01, corner: 0.12, isRounded: true }, seat);
  for (const [share, tone, size, twist] of [[0.06, 0, 0.5, 0.2], [0.13, 1, 0.44, -0.2], [0.4, 2, 0.46, 0.1], [0.62, 0, 0.44, -0.12], [0.88, 1, 0.5, 0.2], [0.95, 2, 0.42, -0.2]] as const) {
    const theta = from + (to - from) * share;
    const r = radius + depth / 2 - 0.36;
    kit.boucle.add(pillow(size, size, 0.19), facing(Math.cos(theta) * r, y + 0.43 + size * 0.47, Math.sin(theta) * r, theta + Math.PI + twist + random.range(-0.05, 0.05), -0.26), { color: new Color(design.pillows[tone]) });
  }
}

/** Krem laklı kuyruklu piyano ve bukle taburesi. Yerel +Z kuyruk yönüdür. */
export function addPiano(kit: Kit, { frame, roof }: FloorPlan) {
  const { piano, bench } = roof!;
  const { y } = frame;
  const outline = (inset: number) => {
    const shape = new Shape();
    shape.moveTo(inset, inset);
    shape.lineTo(1.5 - inset, inset);
    shape.lineTo(1.5 - inset, 0.5);
    shape.bezierCurveTo(1.5 - inset, 0.98, 1.02, 0.96, 0.94 - inset, 1.34);
    shape.bezierCurveTo(0.9 - inset, 1.66, 0.72, 1.8 - inset, 0.42, 1.8 - inset);
    shape.bezierCurveTo(0.16, 1.8 - inset, inset, 1.72, inset, 1.5);
    shape.closePath();
    return shape;
  };
  const frameOf = facing(piano.x, y, piano.z, piano.theta + layoutRoof.pianoTurn).multiply(new Matrix4().makeTranslation(-0.75, 0, -0.86));
  const at = (x: number, up: number, z: number) => frameOf.clone().multiply(new Matrix4().makeTranslation(x, up, z));
  const body = new ExtrudeGeometry(outline(0), { depth: 0.27, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 18 }).rotateX(Math.PI / 2);
  kit.matte.add(body, at(0, 0.97, 0), LACQUER);
  const plate = new ShapeGeometry(outline(0.07), 18).rotateX(Math.PI / 2);
  // Ses tablası ve dökme demir çerçeve yukarıdan görünür.
  const inside = plate.clone();
  inside.setIndex([...inside.getIndex()!.array].reverse());
  inside.getAttribute("normal").array.fill(0);
  for (let i = 0; i < inside.getAttribute("normal").count; i += 1) inside.getAttribute("normal").setXYZ(i, 0, 1, 0);
  kit.brass.add(inside, at(0, 0.986, 0), { color: new Color(0.86, 0.72, 0.5) });
  for (let i = 0; i < 26; i += 1) {
    const x = 0.14 + i * 0.05;
    const reach = x < 0.9 ? 1.62 - Math.max(0, x - 0.55) * 0.6 : 1.5 - (x - 0.5) * 1.28;
    const [a, b] = [new Vector3(x, 0.99, 0.3).applyMatrix4(frameOf), new Vector3(x * 0.92, 0.99, Math.max(0.55, reach)).applyMatrix4(frameOf)];
    strut(kit.brass, a, b, 0.0022, { color: new Color(1, 0.9, 0.74) }, 4);
  }
  // Kapak: bas tarafındaki menteşeden açılır, ince bir destekle durur.
  const lid = new ExtrudeGeometry(outline(-0.012), { depth: 0.02, bevelEnabled: false, curveSegments: 18 }).rotateX(Math.PI / 2);
  kit.matte.add(lid, at(0, 1, 0).multiply(new Matrix4().makeRotationZ(0.62)), LACQUER);
  strut(kit.brass, new Vector3(1.28, 0.98, 0.42).applyMatrix4(frameOf), new Vector3(1.02, 1.72, 0.5).applyMatrix4(frameOf), 0.008, {}, 8);
  // Klavye yatağı, tuşlar ve nota sehpası.
  kit.matte.add(slab(1.5, 0.1, 0.26, 0.012), at(0.75, 0.73, -0.11), LACQUER);
  for (const x of [0.055, 1.445]) kit.matte.add(slab(0.11, 0.17, 0.27, 0.02, 2), at(x, 0.83, -0.11), LACQUER);
  kit.matte.add(slab(1.27, 0.022, 0.15, 0.003), at(0.75, 0.793, -0.15), { color: new Color(0.86, 0.84, 0.78) });
  const octave = [0, 1, 3, 4, 5];
  for (let key = 0; key < 51; key += 1) {
    if (octave.includes(key % 7)) kit.matte.add(slab(0.012, 0.016, 0.09, 0.002), at(0.1275 + (key + 1) * 0.0244, 0.811, -0.115), EBONY);
  }
  kit.matte.add(slab(1.28, 0.1, 0.02, 0.006), at(0.75, 0.86, -0.04), EBONY);
  kit.wood.add(slab(0.72, 0.3, 0.014, 0.008), at(0.75, 1.16, 0.2).multiply(new Matrix4().makeRotationX(0.3)), WALNUT);
  kit.matte.add(slab(0.42, 0.27, 0.004, 0.001), at(0.75, 1.168, 0.186).multiply(new Matrix4().makeRotationX(0.3)), { color: new Color(0.84, 0.8, 0.7) });
  for (const [x, z] of [[0.17, 0.12], [1.33, 0.12], [0.42, 1.5]] as const) {
    kit.matte.add(rod(0.032, 0.64, 16, 0.056), at(x, 0.38, z), LACQUER);
    kit.brass.add(rod(0.03, 0.05, 14), at(x, 0.03, z));
  }
  for (const x of [0.68, 0.82]) kit.brass.add(rod(0.009, 0.62, 8), at(x, 0.4, 0.14));
  kit.matte.add(slab(0.22, 0.04, 0.08, 0.008), at(0.75, 0.1, 0.13), LACQUER);
  for (const x of [0.7, 0.75, 0.8]) kit.brass.add(slab(0.026, 0.01, 0.1, 0.004), at(x, 0.075, 0.07));

  const seat = facing(bench.x, y, bench.z, piano.theta + layoutRoof.pianoTurn);
  const sit = (x: number, up: number, z: number) => seat.clone().multiply(new Matrix4().makeTranslation(x, up, z));
  kit.boucle.add(slab(0.7, 0.1, 0.34, 0.04, 3), sit(0, 0.47, 0), { color: new Color("#efe8da") });
  kit.wood.add(slab(0.68, 0.05, 0.32, 0.008), sit(0, 0.395, 0), WALNUT);
  for (const x of [-0.3, 0.3]) for (const z of [-0.12, 0.12]) kit.wood.add(rod(0.016, 0.38, 10, 0.022), sit(x, 0.19, z), WALNUT);
}

/** Korkuluk boyunca uzanan okuma barı: taş tezgâh, lambalar, açık kitap ve tabureler. */
export function addTerraceBar(kit: Kit, { frame, furniture, roof }: FloorPlan, random: Random) {
  const { from, to, inner, outer } = furniture.bar;
  const { y } = frame;
  const radius = (inner + outer) / 2;
  arcSolid(kit.stone, { y: y + 1.02, radius, width: outer - inner, height: 0.05, from, to, corner: 0.012 }, {});
  arcSolid(kit.wood, { y: y + 0.1, radius: radius + 0.06, width: 0.09, height: 0.92, from: from + 0.02, to: to - 0.02, corner: 0.008 }, { ...WALNUT, turn: true });
  arcSolid(kit.brass, { y: y + 0.22, radius: inner + 0.09, width: 0.032, height: 0.032, from: from + 0.03, to: to - 0.03, corner: 0.015 }, {});
  kit.light.band(circle(inner + 0.05, y + 1.012), circle(inner + 0.075, y + 1.012), { segments: 30, facing: "down", from: from + 0.02, to: to - 0.02, kind: SWITCH.bar, color: linear("#ffd29a", 1.5) });
  const top = (share: number, depth: number) => { const theta = from + (to - from) * share; const r = inner + (outer - inner) * depth; return { theta, x: Math.cos(theta) * r, y: y + 1.07, z: Math.sin(theta) * r }; };
  for (const share of [0.16, 0.84]) { const { x, y: up, z, theta } = top(share, 0.66); addBankerLamp(kit, x, up, z, theta + Math.PI); }
  for (const share of [0.34, 0.66]) { const { x, y: up, z } = top(share, 0.3); addCup(kit, new Vector3(x, up, z)); }
  const open = top(0.5, 0.42);
  for (const side of [-1, 1]) kit.matte.add(slab(0.15, 0.018, 0.2, 0.005), facing(open.x, open.y + 0.014, open.z, open.theta + Math.PI).multiply(new Matrix4().makeTranslation(side * 0.076, 0, 0)).multiply(new Matrix4().makeRotationZ(side * -0.09)), { color: new Color(0.8, 0.74, 0.6) });
  for (let i = 0; i < 4; i += 1) { const pile = top(0.24, 0.55); kit.matte.add(slab(0.16, 0.03, 0.22, 0.003), facing(pile.x, pile.y + 0.016 + i * 0.031, pile.z, pile.theta + random.range(-0.3, 0.3)), { color: new Color(["#5a2c1c", "#2f4236", "#8a6a3c", "#263648"][i]!) }); }
  for (const stool of roof!.stools) {
    kit.brass.add(rod(0.17, 0.016, 28), facing(stool.x, y + 0.008, stool.z, 0));
    kit.brass.add(rod(0.02, 0.68, 12), facing(stool.x, y + 0.35, stool.z, 0));
    arcSolid(kit.boucle, { x: stool.x, z: stool.z, y: y + 0.68, radius: 0.09, width: 0.18, height: 0.1, from: 0, to: TAU, corner: 0.04, crown: 0.01 }, { color: new Color("#b98a5a") });
    kit.brass.add(metric(new TorusGeometry(0.14, 0.008, 6, 28)).rotateX(Math.PI / 2), facing(stool.x, y + 0.24, stool.z, 0));
  }
}

/** Su çanağının taş gövdesi; suyun kendisi ayrı ağdır. */
export function addBasin(kit: Kit, { frame, roof }: FloorPlan) {
  const { x, z, rim } = roof!.basin;
  const { y } = frame;
  const ring = { x, z, from: 0, to: TAU };
  arcSolid(kit.stone, { ...ring, y: y + 0.05, radius: rim - 0.13, width: 0.26, height: 0.43, corner: 0.05 }, {});
  arcSolid(kit.matte, { ...ring, y, radius: rim - 0.2, width: 0.2, height: 0.06, corner: 0.01 }, EBONY);
  revolve(kit.matte, { x, y: y + 0.2, z }, [[0, 0], [rim - 0.27, 0.02], [rim - 0.25, 0.24]], { segments: 48, color: new Color(0.03, 0.045, 0.048) });
  kit.light.band((theta, out) => out.set(x + Math.cos(theta) * (rim - 0.09), y + 0.035, z + Math.sin(theta) * (rim - 0.09)), (theta, out) => out.set(x + Math.cos(theta) * (rim - 0.09), y + 0.055, z + Math.sin(theta) * (rim - 0.09)), { segments: 56, facing: "out", kind: SWITCH.gallery, color: linear("#ffc27a", 2.2) });
}

/** Çanaktaki su: göğü yansıtır, kenardaki sıcak ışık yüzeye vurur, ortadan halka halka dalgalanır. */
export function createWater({ frame, roof }: FloorPlan, uniforms: RoomUniforms): Mesh {
  const { x, z, rim } = roof!.basin;
  const time: IUniform<number> = uniforms.uTime;
  const material = new ShaderMaterial({
    uniforms: { ...uniforms, uTime: time, uRim: { value: rim - 0.26 } },
    vertexShader: "varying vec3 vWorld; varying vec2 vAt; void main() { vec4 world = modelMatrix * vec4(position, 1.0); vWorld = world.xyz; vAt = position.xz; gl_Position = projectionMatrix * viewMatrix * world; }",
    fragmentShader: /* glsl */ `
      ${SCENE_GLSL}
      ${NOISE_GLSL}
      ${DITHER_GLSL}
      uniform float uDissolve; uniform float uRim;
      varying vec3 vWorld; varying vec2 vAt;
      void main() {
        if (uDissolve < 0.999 && dissolveNoise(gl_FragCoord.xy) >= uDissolve) discard;
        float r = length(vAt);
        vec2 out_ = vAt / max(r, 1e-3);
        float ring = cos(r * 34.0 - uTime * 2.6) * exp(-r * 2.6) * 0.05;
        vec2 drift = (vec2(noise2(vAt * 7.0 + uTime * 0.25), noise2(vAt * 7.0 - uTime * 0.2 + 9.0)) - 0.5) * 0.05;
        vec3 normal = normalize(vec3(out_ * ring + drift, 1.0).xzy);
        vec3 ray = normalize(vWorld - cameraPosition);
        vec3 bounce = reflect(ray, normal);
        float fresnel = 0.05 + 0.95 * pow(1.0 - clamp(dot(-ray, normal), 0.0, 1.0), 4.0);
        vec3 color = vec3(0.012, 0.030, 0.034) * (uSky * 3.0 + 0.2);
        color += skyColor(vec3(bounce.x, abs(bounce.y), bounce.z)) * fresnel;
        color += uSunColor * pow(max(dot(bounce, uSunDirection), 0.0), 260.0) * 3.0 * (1.0 - uNight);
        float glow = pow(r / uRim, 3.0) * 0.55 + 0.10;
        color += vec3(1.0, 0.56, 0.22) * glow * mix(0.22, 1.0, uNight) * (0.75 + ring * 8.0) * 0.6;
        gl_FragColor = vec4(color, 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
  const mesh = new Mesh(new RingGeometry(0.001, rim - 0.25, 56, 4).rotateX(-Math.PI / 2), material);
  mesh.position.set(x, frame.y + 0.405, z);
  mesh.name = "su";
  return mesh;
}
