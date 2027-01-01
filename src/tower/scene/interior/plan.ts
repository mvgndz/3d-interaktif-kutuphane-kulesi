import { layoutNook, type NookLayout, type Spot } from "../../themes/layout";
import { THEMES, type ThemeId } from "../../themes/registry";
import { BAYS, ENTRANCE_ANGLE, GALLERY_HEIGHT, SHELF_BAYS, SHELF_PITCH, type TowerProfile } from "../tower/profile";
import { distanceTo, type Collider, type Point } from "./colliders";
import { designFor, type FloorDesign } from "./design";
import { createFrame, deg, type FloorFrame } from "./frame";

const TAU = Math.PI * 2;

export type ZoneId = "salon" | "bar" | "galeri" | "kitaplik" | "loca" | "rehber";
/** Kameranın durabildiği yerler: bölgelerin yanında tematik köşe ve sürpriz kitap masası. */
export type ViewId = ZoneId | "kose" | "surpriz";
export type SurfaceType = "wood" | "carpet" | "stone";

/** Yürünebilir zemin parçası. Dizide önce gelen üsttedir (halı, parkenin üstünde). */
export type Surface = { type: SurfaceType } & (
  | ({ shape: "circle"; radius: number } & Point)
  | { shape: "sector"; from: number; to: number }
  | { shape: "everywhere" }
);

/** Sehpa tablasının üst yüzü. */
export const TABLE_TOP = 0.4885;
/** Berjerlerin arasındaki sehpada üst üste duran seçki; fincana değmez. */
export const tableAnchors = (table: Point, y: number): BookAnchor[] => [0, 1].map((i) => ({
  id: `masa-${i + 1}`, kind: "table", zone: "salon", position: { x: table.x - 0.088, y: y + TABLE_TOP + i * 0.036, z: table.z + 0.015 }, yaw: i * 0.12, width: 0.16, height: 0.24,
}));

/** Gerçek kitabın ön kapağıyla durduğu yer. `yaw`: kapağın baktığı yön (Y ekseni); masada kapak yukarı bakar. */
export type BookAnchor = { id: string; kind: "shelf" | "pedestal" | "niche" | "table"; zone: ZoneId; position: { x: number; y: number; z: number }; yaw: number; width: number; height: number };

/** Bakış noktası: göz konumu ve bakılan yer. `isMain` olanlar arayüzde düğme olur. */
export type Waypoint = { id: ViewId; label: string; isMain: boolean; phi: number; radius: number; position: { x: number; y: number; z: number }; target: { x: number; y: number; z: number } };

/** Kameranın geçtiği cam levha. Bronz kayıtların ortasında, ara kaydın ve tavanın altındadır. */
export type Portal = { x: number; y: number; z: number; normal: Point; /** Kayıtlara ve ara kayda en yakın pay (m). */ clearance: number };

/** Tıklanabilir nesne. `stand`: başına yürünecek yer. */
export type HotspotId = "tema" | "surpriz" | "rehber" | "merdiven";
export type Hotspot = { id: HotspotId; label: string; position: { x: number; y: number; z: number }; radius: number; stand: Point };

/**
 * Katın gezilebilir odaları. Kesitteki numaralı pinler, mini görseller ve 360° görünüm bu veriden açılır.
 */
export type RoomId = "salon" | "kose" | "galeri" | "loca" | "surpriz" | "bar";
export type Room = {
  id: RoomId;
  title: string;
  text: string;
  bounds: Range & { inner: number; outer: number };
  /** Kesitteki numaranın durduğu yer. */
  pin: { x: number; y: number; z: number };
  cameraPose360: { x: number; y: number; z: number };
  /** 0 kuzey (-Z), saat yönünde. */
  defaultHeadingDeg: number;
  /** Yerel eşdikdörtgen görsel; yokken odanın kendisi canlı çizilir. */
  panoramaUrl?: string;
};
/** Pusula açısı: 0 kuzey (-Z), saat yönünde. */
export const headingOf = (dx: number, dz: number) => ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;

export type Placement = Point & { phi: number; radius: number; theta: number };
export type FloorPlan = {
  level: number;
  design: FloorDesign;
  frame: FloorFrame;
  portal: Portal;
  zones: { id: ZoneId; label: string; from: number; to: number }[];
  surfaces: Surface[];
  colliders: Collider[];
  anchors: BookAnchor[];
  waypoints: Waypoint[];
  hotspots: Hotspot[];
  /** Sırası pin numarasıdır. */
  rooms: Room[];
  theme: ThemeId;
  /** Çatı katında tematik köşe yoktur. */
  nook: NookLayout | null;
  /** Çatı köşkünün yarıçapı; kapalı katlarda yoktur. */
  pavilion?: number;
  /** Kitaplık duvarının taş kaplı ve asansörlü bölümleri (dünya açısı); kalan her yer raftır. */
  wall: { stone: Range; lift: Range; /** Salona bakan oniks pano. */ onyx: Range };
  shelfBays: { theta: number; zone: ZoneId }[];
  furniture: {
    fire: Placement & { outer: number };
    sofa: { radius: number; depth: number; from: number; to: number };
    chairs: Placement[];
    bar: Range & { inner: number; outer: number };
    /** `facing`: ayağın ve kapağın baktığı yön; galeriye giren okura dönüktür. */
    pedestals: (Placement & { height: number; facing: number })[];
    daybed: Range & { radius: number; depth: number };
    telescope: Placement;
    curtains: { left: Range; right: Range; from: number; to: number };
    console: Placement;
    ladder: number;
    plants: Placement[];
    lamps: Placement[];
    /** Sırasıyla berjerlerin arasındaki ve divanın ucundaki sehpa. */
    tables: [Placement, Placement];
    parcels: Placement;
  };
  /** Yalnızca çatı katında. */
  roof?: { piano: Placement; bench: Placement; basin: Placement & { rim: number }; stools: Placement[]; olives: Placement[] };
};
export type Range = { from: number; to: number };

export const EYE_HEIGHT = 1.62;
export const PARCEL_TABLE = { radius: 0.44, height: 0.76 };
/** Kayar merdivenin dinlenme açısından iki yana gidebildiği pay (radyan). */
export const LADDER_TRAVEL = 0.16;
const LADDER_PHI = 194;
/** Oniks panonun yarı genişliği (derece). */
const ONYX_HALF = 16.5;
/** Galeri ile kitaplıkların arasındaki boş cam kenarı. */
const NOOK_PHI = 167;
const PORTAL_HEIGHT = 1.92;
/** Perde kıvrımlarının raydan odaya taşan payı. */
export const CURTAIN_DEPTH = 0.24;

export const ZONE_LABELS: Record<ZoneId, string> = { salon: "Okuma Salonu", bar: "Kahve ve Plak Köşesi", galeri: "Traverten Galeri", kitaplik: "Kitaplıklar", loca: "Perdeli Loca", rehber: "Kat Rehberi" };

/** Çatı katında aynı bölgelerin adları. */
export const ROOF_LABELS: Record<ZoneId, string> = { ...ZONE_LABELS, salon: "Piyano Salonu", bar: "Teras Okuma Barı", galeri: "Yansıma Terası", loca: "Özel Seçki Locası" };
export const zoneLabel = (zone: ZoneId, isRoof: boolean) => (isRoof ? ROOF_LABELS : ZONE_LABELS)[zone];

/** Kaidedeki kitap cama değil, galeriye giren okura ve kesitin kamerasına döner. */
export const pedestalFacing = (theta: number, { hand }: FloorDesign) => theta - hand * deg(62);

/** Sıralı dünya aralığı; ayna planda uçlar yer değiştirir. */
export function range(frame: FloorFrame, from: number, to: number): Range {
  const [a, b] = [frame.theta(deg(from)), frame.theta(deg(to))];
  return a < b ? { from: a, to: b } : { from: b, to: a };
}

const point = ({ x, z }: Point): Point => ({ x, z });

const contains = ({ from, to }: Range, theta: number, margin = 0) => {
  const inside = (((theta - from) % TAU) + TAU) % TAU;
  return inside > margin && inside < to - from - margin;
};

export function findPortal(profile: TowerProfile, frame: FloorFrame, design: FloorDesign): Portal {
  const y = frame.y + PORTAL_HEIGHT;
  const twist = profile.twist(y);
  // Lobi kapısının sağ kanadı; üst katlarda kolun ucundan salonun boş yanına kayan levha.
  const wanted = design.isLobby ? ENTRANCE_ANGLE - 0.054 : frame.theta(deg(-15));
  const bay = TAU / BAYS;
  const theta = design.isLobby ? wanted : Math.floor((wanted - twist) / bay) * bay + bay / 2 + twist;
  const radius = profile.radius(theta, y);
  const side = design.isLobby ? 0.48 : Math.sin(bay / 2) * radius - 0.06;
  const step = 0.01;
  const [ahead, behind] = [profile.radius(theta + step, y), profile.radius(theta - step, y)];
  // Cephe eğrisine dik yön: kollu planda merkezden dışa doğru değildir.
  const tangent = { x: Math.cos(theta + step) * ahead - Math.cos(theta - step) * behind, z: Math.sin(theta + step) * ahead - Math.sin(theta - step) * behind };
  const length = Math.hypot(tangent.x, tangent.z);
  return {
    x: Math.cos(theta) * radius, y, z: Math.sin(theta) * radius,
    normal: { x: tangent.z / length, z: -tangent.x / length },
    clearance: Math.min(side, GALLERY_HEIGHT - PORTAL_HEIGHT),
  };
}

/** Merdivenin o anki yerindeki engeli; `offset` ray üzerindeki kaymasıdır. */
export const ladderCollider = ({ frame, furniture }: Pick<FloorPlan, "frame" | "furniture">, offset = 0, travel = 0): Collider => ({
  id: "merdiven", shape: "arc", x: 0, z: 0, inner: frame.inner - 0.1, outer: frame.inner + 0.7,
  from: furniture.ladder + offset - travel - 0.055, to: furniture.ladder + offset + travel + 0.055,
});

export function createFloorPlan(profile: TowerProfile, level: number, theme: ThemeId = "literature"): FloorPlan {
  const design = designFor(level);
  const frame = createFrame(profile, level, design);
  const { y, inner, tip } = frame;
  const place = (phi: number, radius: number): Placement => ({ ...frame.at(deg(phi), radius), phi: deg(phi), radius, theta: frame.theta(deg(phi)) });
  const along = (phi: number) => frame.outer(frame.theta(deg(phi)));
  /** Locada sınır cam değil perdedir: kapandığında hiçbir eşyaya değmemelidir. */
  const behindCurtain = (phi: number) => Math.min(along(phi), frame.plumb(frame.theta(deg(phi))) - CURTAIN_DEPTH);

  const fire = { ...place(4, (inner + tip) / 2 + 0.12), outer: 0.82 };
  const sofaDepth = 0.98;
  // Koltuk cama yaslanır, ağzı kitaplığa ve geliş yönüne açıktır.
  const sofaRadius = Math.min(2.35, tip - fire.radius - sofaDepth / 2 - 0.12);
  const facing = fire.theta + design.hand * deg(24);
  const sofa = { radius: sofaRadius, depth: sofaDepth, from: facing - deg(66), to: facing + deg(66) };
  const chairs = [-34, 30].map((offset) => {
    const angle = fire.theta + Math.PI + design.hand * deg(offset);
    const [x, z] = [fire.x + Math.cos(angle) * 1.78, fire.z + Math.sin(angle) * 1.78];
    return { x, z, phi: 0, radius: Math.hypot(x, z), theta: Math.atan2(z, x) };
  });

  const bar = { ...range(frame, 50, 72), inner: inner - 0.02, outer: inner + 0.62 };
  const spread = design.pedestals > 5 ? 11 : 13;
  const pedestals = Array.from({ length: design.pedestals }, (_, i) => {
    const phi = 120 + (i - (design.pedestals - 1) / 2) * spread;
    const isNear = i % 2 === 0;
    const at = place(phi, isNear ? inner + (along(phi) - inner) * 0.66 : inner + (along(phi) - inner) * 0.36);
    return { ...at, height: isNear ? 1.06 : 1.22, facing: pedestalFacing(at.theta, design) };
  });
  const daybed = { ...range(frame, 227, 247), radius: Math.min(...[227, 232, 237, 242, 247].map(behindCurtain)) - 0.46, depth: 0.86 };
  const curtains = { left: range(frame, 211, 222), right: range(frame, 258, 269), ...range(frame, 211, 269) };
  const telescope = place(261, behindCurtain(261) - 0.5);
  const console = place(306, inner + 0.95);
  const betweenChairs = { x: (chairs[0]!.x + chairs[1]!.x) / 2, z: (chairs[0]!.z + chairs[1]!.z) / 2 };
  const back = Math.atan2(betweenChairs.z - fire.z, betweenChairs.x - fire.x);
  const [tableX, tableZ] = [betweenChairs.x + Math.cos(back) * 0.1, betweenChairs.z + Math.sin(back) * 0.1];
  const tables: [Placement, Placement] = [
    { x: tableX, z: tableZ, phi: 0, radius: Math.hypot(tableX, tableZ), theta: Math.atan2(tableZ, tableX) },
    place(252, daybed.radius - 0.2),
  ];
  const plants = [place(33, along(33) - 0.45), place(191, along(191) - 0.38), place(276, along(276) - 0.42)];
  const lamps = [place(-29, along(-29) - 0.42), place(221, behindCurtain(221) - 0.28)];

  // Tematik köşe cama yaslanır; genişliği boyunca en dar yer ölçü alınır.
  const nookBack = Math.min(...[156, 160, 164, 168, 172, 176, 178].map(along)) - 0.08;
  const nookAt = (across: number, depth: number): Spot => {
    const { x, z, theta } = place(NOOK_PHI + (across / nookBack) * (180 / Math.PI), nookBack - depth);
    return { x, z, facing: theta + Math.PI };
  };
  const { layout: nook, colliders: nookColliders } = layoutNook(theme, nookAt);
  const roomDepth = nookBack - inner;
  const parcels = place(293, along(293) - PARCEL_TABLE.radius - 0.16);

  const wall = { stone: range(frame, 84, 156), lift: range(frame, 298, 314), onyx: range(frame, 4 - ONYX_HALF, 4 + ONYX_HALF) };
  const zoneOf = (phi: number): ZoneId => (phi >= 320 || phi < 44 ? "salon" : phi < 80 ? "bar" : phi < 164 ? "galeri" : phi < 206 ? "kitaplik" : phi < 288 ? "loca" : "rehber");
  const shelfBays = Array.from({ length: SHELF_BAYS }, (_, i) => ((i + 0.5) / SHELF_BAYS) * TAU)
    // Taş kaplama ve asansör kapısıyla çakışan göz açılmaz.
    .filter((theta) => [-1, 0, 1].every((side) => [wall.stone, wall.lift, wall.onyx].every((part) => !contains(part, theta + (side * Math.PI) / SHELF_BAYS, 0.012))))
    .map((theta) => ({ theta, zone: zoneOf((((design.hand * (theta - frame.theta(0))) / TAU) * 360 + 720) % 360) }));

  const wallYaw = (theta: number) => Math.PI / 2 - theta;
  const anchors: BookAnchor[] = [
    ...pedestals.map((item, i): BookAnchor => ({ id: `kaide-${i + 1}`, kind: "pedestal", zone: "galeri", position: { x: item.x, y: y + item.height + 0.05, z: item.z }, yaw: wallYaw(item.facing), width: 0.3, height: 0.45 })),
    ...[-22, 0, 22].map((offset, i): BookAnchor => {
      const { x, z, theta } = place(120 + offset, inner - 0.12);
      return { id: `nis-${i + 1}`, kind: "niche", zone: "galeri", position: { x, y: y + 1.32, z }, yaw: wallYaw(theta), width: 0.34, height: 0.5 };
    }),
    ...tableAnchors(tables[0], y),
    // Göz hizasındaki iki raf; her gözün ortasında kapağı öne dönük tek kitap.
    ...shelfBays.flatMap(({ theta, zone }, bay) => [2, 3].map((row): BookAnchor => ({
      id: `raf-${bay + 1}-${row + 1}`, kind: "shelf", zone,
      position: { x: Math.cos(theta) * (inner - 0.13), y: y + row * SHELF_PITCH + 0.024, z: Math.sin(theta) * (inner - 0.13) }, yaw: wallYaw(theta), width: 0.3, height: 0.44,
    }))),
  ];

  const look = (id: ViewId, isMain: boolean, eye: [number, number, number?], target: [number, number, number]): Waypoint => {
    const from = place(eye[0], eye[1]);
    const to = place(target[0], target[1]);
    return { id, label: id === "kose" ? THEMES[theme].nook : id === "surpriz" ? "Sürpriz Kitap Masası" : ZONE_LABELS[id], isMain, phi: from.phi, radius: from.radius, position: { x: from.x, y: y + (eye[2] ?? EYE_HEIGHT), z: from.z }, target: { x: to.x, y: y + target[2], z: to.z } };
  };
  const mid = (phi: number, share: number) => inner + (along(phi) - inner) * share;
  const pinAt = (phi: number, share: number) => { const { x, z } = place(phi, mid(phi, share)); return { x, z }; };

  const nookEye = Math.max(inner + 0.42, nookBack - 2.75);
  const [themeStand, parcelStand] = [nookAt(0, Math.min(theme === "philosophy" ? 1.5 : 1.82, roomDepth - 0.36)), place(293, parcels.radius - PARCEL_TABLE.radius - 0.46)];
  const nookCentre = nookAt(0, theme === "mystery" ? 0.5 : 0.7);
  const roomOf = (id: RoomId, title: string, text: string, eye: Point, target: Point & { y: number }, pin: Room["pin"], bounds: Room["bounds"]): Room => ({
    id, title, text, bounds, pin, cameraPose360: { x: eye.x, y: y + EYE_HEIGHT, z: eye.z }, defaultHeadingDeg: headingOf(target.x - eye.x, target.z - eye.z),
  });
  const ladder = frame.theta(deg(LADDER_PHI));

  return {
    level, design, frame, wall, shelfBays, anchors, theme, nook,
    portal: findPortal(profile, frame, design),
    zones: ([["salon", -40, 44], ["bar", 44, 80], ["galeri", 80, 164], ["kitaplik", 164, 206], ["loca", 206, 288], ["rehber", 288, 320]] as const).map(([id, from, to]) => ({ id, label: ZONE_LABELS[id], ...range(frame, from, to) })),
    surfaces: [
      { type: "carpet", shape: "circle", x: fire.x, z: fire.z, radius: sofa.radius + 0.3 },
      { type: "carpet", shape: "circle", ...frame.at(deg(236), daybed.radius - 1.1), radius: 1.05 },
      ...(theme === "literature" ? [{ type: "carpet", shape: "circle", ...point(nookAt(0.02, 0.85)), radius: 0.92 } as const] : []),
      { type: "stone", shape: "sector", ...range(frame, 80, 164) },
      { type: "wood", shape: "everywhere" },
    ],
    colliders: [
      { id: "somine", shape: "circle", x: fire.x, z: fire.z, radius: fire.outer },
      { id: "koltuk", shape: "arc", x: fire.x, z: fire.z, inner: sofa.radius - sofa.depth / 2, outer: sofa.radius + sofa.depth / 2, from: sofa.from, to: sofa.to },
      ...chairs.map(({ x, z }, i): Collider => ({ id: `berjer-${i + 1}`, shape: "circle", x, z, radius: 0.47 })),
      { id: "bar", shape: "arc", x: 0, z: 0, inner: bar.inner, outer: bar.outer, from: bar.from, to: bar.to },
      ...pedestals.map(({ x, z, theta }, i): Collider => ({ id: `kaide-${i + 1}`, shape: "box", x, z, halfWidth: 0.24, halfDepth: 0.24, rotation: wallYaw(theta) })),
      { id: "divan", shape: "arc", x: 0, z: 0, inner: daybed.radius - daybed.depth / 2, outer: daybed.radius + daybed.depth / 2, from: daybed.from, to: daybed.to },
      ...tables.map(({ x, z }, i): Collider => ({ id: `sehpa-${i + 1}`, shape: "circle", x, z, radius: 0.22 })),
      { id: "teleskop", shape: "circle", x: telescope.x, z: telescope.z, radius: 0.42 },
      { id: "kat-rehberi", shape: "circle", x: console.x, z: console.z, radius: 0.3 },
      ...plants.map(({ x, z }, i): Collider => ({ id: `bitki-${i + 1}`, shape: "circle", x, z, radius: 0.3 })),
      ...nookColliders,
      { id: "surpriz-masasi", shape: "circle", x: parcels.x, z: parcels.z, radius: PARCEL_TABLE.radius },
      ...lamps.map(({ x, z }, i): Collider => ({ id: `lamba-${i + 1}`, shape: "circle", x, z, radius: 0.18 })),
    ],
    waypoints: [
      look("salon", true, [-38, mid(-38, 0.6)], [13, mid(13, 0.5), 1.05]),
      look("galeri", true, [74, mid(74, 0.62)], [124, mid(124, 0.4), 1.2]),
      look("loca", true, [204, mid(204, 0.55)], [246, along(246) - 0.2, 1.35]),
      look("kitaplik", true, [205, mid(205, 0.8)], [171, inner - 0.1, 2.0]),
      look("rehber", false, [316, mid(316, 0.72)], [304, inner, 1.25]),
      look("bar", false, [52, mid(52, 0.86)], [64, inner + 0.3, 1.05]),
      look("kose", false, [NOOK_PHI - 1.5, nookEye], [NOOK_PHI, nookBack - 0.4, 1.18]),
      look("surpriz", false, [288, Math.max(inner + 0.4, parcels.radius - 1.75)], [293, parcels.radius, 0.86]),
    ],
    hotspots: [
      { id: "tema", label: THEMES[theme].hotspot, position: { x: nookCentre.x, y: y + 1.12, z: nookCentre.z }, radius: 0.92, stand: themeStand },
      { id: "surpriz", label: "Sürpriz Kitap · Paketi Seç", position: { x: parcels.x, y: y + 0.88, z: parcels.z }, radius: 0.5, stand: parcelStand },
      { id: "rehber", label: "Kat Rehberi · Kat Seç", position: { x: console.x, y: y + 0.85, z: console.z }, radius: 0.5, stand: place(300, inner + 1.5) },
      { id: "merdiven", label: "Kütüphane Merdiveni · Kaydır", position: { x: Math.cos(ladder) * (inner + 0.35), y: y + 1.5, z: Math.sin(ladder) * (inner + 0.35) }, radius: 0.5, stand: place(LADDER_PHI, inner + 1.25) },
    ],
    rooms: [
      roomOf("salon", "Okuma Salonu", "Yanan şömine, kıvrımlı koltuk ve arkadan aydınlanan oniks duvar.", place(-31, mid(-31, 0.44)), { ...fire, y }, { x: fire.x, y: y + 1.35, z: fire.z }, { ...range(frame, -40, 44), inner, outer: along(0) }),
      roomOf("kose", THEMES[theme].nook, THEMES[theme].text, themeStand, { ...nookCentre, y }, { x: nookCentre.x, y: y + 1.75, z: nookCentre.z }, { ...range(frame, 156, 178), inner, outer: nookBack }),
      roomOf("galeri", "Traverten Galeri", "Kaideler, ışıklı nişler ve üç yandan şehir.", place(112, mid(112, 0.5)), { ...place(138, mid(138, 0.55)), y }, { ...pinAt(122, 0.56), y: y + 1.75 }, { ...range(frame, 80, 164), inner, outer: along(120) }),
      roomOf("loca", "Perdeli Loca", "Divan, pirinç teleskop ve keten perdenin ardındaki ufuk.", place(218, mid(218, 0.42)), { ...place(246, daybed.radius), y }, { ...pinAt(238, 0.66), y: y + 1.5 }, { ...range(frame, 206, 288), inner, outer: along(240) }),
    ],
    furniture: { fire, sofa, chairs, bar, pedestals, daybed, telescope, curtains, console, plants, lamps, tables, parcels, ladder },
  };
}

/** Basılan zeminin türü; adım sesleri için. */
export function surfaceAt(plan: FloorPlan, point: Point): SurfaceType {
  const theta = Math.atan2(point.z, point.x);
  for (const surface of plan.surfaces) {
    if (surface.shape === "circle" && Math.hypot(point.x - surface.x, point.z - surface.z) <= surface.radius) return surface.type;
    if (surface.shape === "sector" && contains(surface, theta)) return surface.type;
    if (surface.shape === "everywhere") return surface.type;
  }
  return "wood";
}

export const zoneAt = (plan: FloorPlan, point: Point): ZoneId => plan.zones.find((zone) => contains(zone, Math.atan2(point.z, point.x)))?.id ?? "salon";

/** Engellerin birbirine girdiği yerler; boş dizi beklenir. */
export function overlaps({ colliders }: FloorPlan): string[] {
  return colliders.flatMap((a, i) => colliders.slice(i + 1).filter((b) => b.shape !== "arc" && distanceTo(a, b) < (b.shape === "circle" ? b.radius : b.halfWidth) - 0.01).map((b) => `${a.id} × ${b.id}`));
}
