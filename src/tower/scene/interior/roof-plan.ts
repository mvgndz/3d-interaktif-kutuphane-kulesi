import { layoutRoof } from "../../themes/layout";
import type { TowerProfile } from "../tower/profile";
import type { Collider, Point } from "./colliders";
import { ROOF_DESIGN } from "./design";
import { deg, type FloorFrame } from "./frame";
import { EYE_HEIGHT, findPortal, headingOf, PARCEL_TABLE, pedestalFacing, range, ROOF_LABELS, tableAnchors, type BookAnchor, type FloorPlan, type Hotspot, type Placement, type Room, type RoomId, type ViewId, type Waypoint } from "./plan";

/** Köşkün yarıçapı, net yüksekliği ve şömineli çekirdeği. */
export const PAVILION = { radius: 4.75, height: 3.1, core: 1.28 };
/** Korkuluk camının içinde kalan yürüme payı. */
const PARAPET = 0.46;

/** Teras döşemesi: dış cepheyle aynı eğri, korkuluğun içinde kalır. */
function createRoofFrame(profile: TowerProfile, level: number): FloorFrame {
  const y = profile.roofY + 0.06;
  const axis = profile.lobeAngle(y + 1);
  const narrowest = (theta: number) => Math.min(...[0, 0.4, 0.8, 1.2, 1.6, 2].map((up) => profile.radius(theta, y + up)));
  const outer = (theta: number) => narrowest(theta) - PARAPET;
  const theta = (phi: number) => axis + phi;
  return {
    level, y, height: PAVILION.height, core: PAVILION.core, inner: PAVILION.core + 0.05, outer, theta,
    plumb: () => PAVILION.radius - 0.16,
    at: (phi, radius) => ({ x: Math.cos(theta(phi)) * radius, z: Math.sin(theta(phi)) * radius }),
    tip: outer(theta(0)), waist: outer(theta(deg(60))),
  };
}

/** Çatı katı: ortada oniks şömineli açık köşk, çevresinde ahşap teras, su çanağı ve okuma barı. */
export function createRoofPlan(profile: TowerProfile): FloorPlan {
  const level = profile.floorCount + 1;
  const design = ROOF_DESIGN;
  const frame = createRoofFrame(profile, level);
  const { y, inner } = frame;
  const place = (phi: number, radius: number): Placement => ({ ...frame.at(deg(phi), radius), phi: deg(phi), radius, theta: frame.theta(deg(phi)) });
  const along = (phi: number) => frame.outer(frame.theta(deg(phi)));
  const narrow = (from: number, to: number) => Math.min(...Array.from({ length: 9 }, (_, i) => along(from + ((to - from) * i) / 8)));

  const fire = { ...place(0, 2.32), outer: 0.7 };
  const sofa = { radius: 4, depth: 0.98, from: frame.theta(deg(-42)), to: frame.theta(deg(42)) };
  const chairs = [place(64, 2.95), place(-64, 2.95)];
  const daybed = { ...range(frame, 220, 258), radius: 3.86, depth: 0.86 };
  const curtains = { left: range(frame, 207, 218), right: range(frame, 262, 273), ...range(frame, 207, 273) };
  const bar = { ...range(frame, 284, 316), outer: narrow(284, 316) + 0.02, inner: narrow(284, 316) - 0.5 };
  const pedestals = [226, 240, 254].map((phi) => {
    const at = place(phi, 2.3);
    return { ...at, height: 1.06, facing: pedestalFacing(at.theta, design) };
  });
  const telescope = place(16, along(16) - 0.55);
  const console = place(196, 2.25);
  const parcels = place(163, 3.25);
  const piano = { ...place(112, 3.02) };
  const bench = place(95, 3.9);
  const basin = { ...place(120, along(120) - 1.42), rim: 1.16 };
  const stools = [290, 300, 310].map((phi) => place(phi, bar.inner - 0.36));
  const olives = [-22, 92, 150, 222, 258].map((phi) => place(phi, along(phi) - 0.5));
  const lamps = [place(-55, 4.2), place(209.5, 3.75)];
  const tables: [Placement, Placement] = [place(33, 2.95), place(271, 3.45)];
  const tree = 0.44;

  const box = (id: string, item: Placement, halfWidth: number, halfDepth: number, turn = 0): Collider => ({ id, shape: "box", x: item.x, z: item.z, halfWidth, halfDepth, rotation: Math.PI / 2 - item.theta - turn });
  const circle = (id: string, { x, z }: Point, radius: number): Collider => ({ id, shape: "circle", x, z, radius });
  const colliders: Collider[] = [
    circle("somine", fire, fire.outer),
    { id: "koltuk", shape: "arc", x: 0, z: 0, inner: sofa.radius - sofa.depth / 2, outer: sofa.radius + sofa.depth / 2, from: sofa.from, to: sofa.to },
    ...chairs.map((chair, i) => circle(`berjer-${i + 1}`, chair, 0.47)),
    box("piyano", piano, 0.78, 0.92, layoutRoof.pianoTurn),
    circle("tabure", bench, 0.27),
    { id: "divan", shape: "arc", x: 0, z: 0, inner: daybed.radius - daybed.depth / 2, outer: daybed.radius + daybed.depth / 2, from: daybed.from, to: daybed.to },
    ...pedestals.map((item, i) => box(`kaide-${i + 1}`, item, 0.24, 0.24)),
    { id: "bar", shape: "arc", x: 0, z: 0, inner: bar.inner, outer: bar.outer, from: bar.from, to: bar.to },
    ...stools.map((stool, i) => circle(`bar-taburesi-${i + 1}`, stool, 0.2)),
    circle("su-canagi", basin, basin.rim),
    circle("teleskop", telescope, 0.42),
    circle("kat-rehberi", console, 0.3),
    circle("surpriz-masasi", parcels, PARCEL_TABLE.radius),
    ...olives.map((item, i) => circle(`zeytin-${i + 1}`, item, tree)),
    ...tables.map((item, i) => circle(`sehpa-${i + 1}`, item, 0.22)),
    ...lamps.map((item, i) => circle(`lamba-${i + 1}`, item, 0.18)),
    ...layoutRoof.columns.map((phi, i) => circle(`kolon-${i + 1}`, place(phi, PAVILION.radius - 0.02), 0.07)),
  ];

  const look = (id: ViewId, isMain: boolean, eye: [number, number], target: [number, number, number]): Waypoint => {
    const [from, to] = [place(...eye), place(target[0], target[1])];
    const label = id === "kose" ? "Özel Seçki Locası" : id === "surpriz" ? "Sürpriz Kitap Masası" : ROOF_LABELS[id];
    return { id, label, isMain, phi: from.phi, radius: from.radius, position: { x: from.x, y: y + EYE_HEIGHT, z: from.z }, target: { x: to.x, y: y + target[2], z: to.z } };
  };
  const roomOf = (id: RoomId, title: string, text: string, eye: Point, target: Point, pin: Point & { up: number }, from: number, to: number, outer: number): Room => ({
    id, title, text, bounds: { ...range(frame, from, to), inner, outer }, pin: { x: pin.x, y: y + pin.up, z: pin.z },
    cameraPose360: { x: eye.x, y: y + EYE_HEIGHT, z: eye.z }, defaultHeadingDeg: headingOf(target.x - eye.x, target.z - eye.z),
  });
  const spot = (id: Hotspot["id"], label: string, at: Point, up: number, radius: number, stand: Point): Hotspot => ({ id, label, position: { x: at.x, y: y + up, z: at.z }, radius, stand });

  return {
    level, design, frame, colliders, shelfBays: [], nook: null, theme: "literature", pavilion: PAVILION.radius,
    wall: { stone: range(frame, 140, 146), lift: range(frame, 166, 194), onyx: range(frame, -60, 60) },
    portal: findPortal(profile, frame, design),
    anchors: [...tableAnchors(tables[0], y), ...pedestals.map((item, i): BookAnchor => ({ id: `kaide-${i + 1}`, kind: "pedestal", zone: "loca", position: { x: item.x, y: y + item.height + 0.05, z: item.z }, yaw: Math.PI / 2 - item.facing, width: 0.3, height: 0.45 }))],
    zones: ([["salon", -70, 80], ["galeri", 80, 158], ["rehber", 158, 205], ["loca", 205, 276], ["bar", 276, 290]] as const).map(([id, from, to]) => ({ id, label: ROOF_LABELS[id], ...range(frame, from, to) })),
    surfaces: [
      { type: "carpet", shape: "circle", ...frame.at(deg(112), 3.1), radius: 1.5 },
      { type: "wood", shape: "circle", x: 0, z: 0, radius: PAVILION.radius },
      { type: "stone", shape: "sector", ...range(frame, 90, 150) },
      { type: "wood", shape: "everywhere" },
    ],
    waypoints: [
      look("salon", true, [-84, 3.9], [8, 2, 1.15]),
      look("galeri", true, [82, 6.2], [122, basin.radius - 0.3, 0.6]),
      look("loca", true, [206, 2.35], [244, 3.9, 1]),
      look("bar", true, [274, 6.4], [302, bar.inner + 0.2, 0.95]),
      look("rehber", false, [207, 3.1], [194, 1.9, 1.15]),
      look("kose", false, [206, 2.35], [244, 3.9, 1]),
      look("surpriz", false, [180, 3.2], [163, 3.25, 0.86]),
    ],
    hotspots: [
      spot("tema", "Özel Seçki Locası · Ruh Hâlini Seç", place(240, 3.9), 0.75, 0.9, place(240, 3.06)),
      spot("surpriz", "Sürpriz Kitap · Paketi Seç", parcels, 0.88, 0.5, place(163, 4.25)),
      spot("rehber", "Kat Rehberi · Kat Seç", console, 0.85, 0.5, place(196, 3.05)),
    ],
    rooms: [
      roomOf("salon", "Piyano Salonu", "Kuyruklu piyano, yanan oniks şömine duvarı ve pirinç halka avize.", place(-80, 3.7), place(20, 2.6), { ...fire, up: 1.5 }, -70, 134, PAVILION.radius),
      roomOf("galeri", "Teras & Yansıma Havuzu", "Ahşap deck, ışıklı su çanağı ve zeytin ağaçlarının ardında şehir.", place(97, 5.5), place(126, along(120)), { ...basin, up: 1.15 }, 90, 150, along(120)),
      roomOf("loca", "Özel Seçki Locası", "Keten perdeli divan ve kaidelerde öne çıkan kitapların yeri.", place(207, 2.5), place(246, 4), { ...place(240, 3.86), up: 1.35 }, 205, 276, PAVILION.radius),
      roomOf("bar", "Teras Okuma Barı", "Korkuluk boyunca uzanan tezgâh, banker lambaları ve açık hava.", place(276, bar.inner - 0.5), place(304, bar.outer), { ...place(300, bar.inner + 0.25), up: 1.6 }, 280, 320, along(300)),
    ],
    furniture: { fire, sofa, chairs, bar, pedestals, daybed, telescope, curtains, console, ladder: 0, plants: [], lamps, tables, parcels },
    roof: { piano, bench, basin, stools, olives },
  };
}

/** Terastaki zeytinlerin ayağı; dış sahne de aynı yerlere diker. */
export const roofFloorY = (profile: TowerProfile) => profile.roofY + 0.06;
