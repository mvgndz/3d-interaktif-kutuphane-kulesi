import { Color, Vector3 } from "three";
import { linear } from "../../palette";
import { BAYS, GALLERY_HEIGHT, SECTION_HEIGHT, type TowerProfile } from "../../tower/profile";
import type { RingFn } from "../../tower/mesh-builder";
import { SWITCH, type Kit } from "../kit";
import type { Task } from "../../tasks";
import type { FloorPlan } from "../plan";
import { facing, slab } from "./solids";

const TAU = Math.PI * 2;
const PLASTER = new Color(0.15, 0.125, 0.105);
const DARK_BRONZE = new Color(0.42, 0.4, 0.38);
export const COVE = linear("#ffd9a6", 1.5);

export const circle = (radius: number, y: number): RingFn => (theta, out) => out.set(Math.cos(theta) * radius, y, Math.sin(theta) * radius);

/** Parke ve traverten aynı kottadır; aralarını pirinç eşik ayırır. */
export function addGround(kit: Kit, profile: TowerProfile, { frame, wall, surfaces, design }: FloorPlan) {
  const { y, core } = frame;
  const edge: RingFn = (theta, out) => profile.point(theta, y, 1, 0.01, out);
  const stone = surfaces.find((surface) => surface.shape === "sector")!;
  const [from, to] = stone.shape === "sector" ? [stone.from, stone.to] : [0, 0];
  const base = { segments: 90, facing: "up", planar: true } as const;
  kit.paving.band(circle(core, y), edge, { ...base, segments: 60, from, to });
  kit.parquet.band(circle(core, y), edge, { ...base, segments: 120, from: to, to: from + TAU });
  for (const theta of [from, to]) {
    const [inner, outer] = [frame.inner - 0.05, profile.radius(theta, y) - 0.05];
    kit.brass.add(slab(0.05, 0.012, outer - inner, 0.004), facing((Math.cos(theta) * (inner + outer)) / 2, y + 0.003, (Math.sin(theta) * (inner + outer)) / 2, theta));
  }
  // Süpürgelik.
  kit.wood.band(circle(frame.inner - 0.035, y), circle(frame.inner - 0.035, y + 0.09), { segments: 96, facing: "out", from: wall.stone.to, to: wall.stone.from + TAU });

  const field = new Color(design.carpet.field);
  const border = new Color(design.carpet.border);
  for (const surface of surfaces) {
    if (surface.type !== "carpet" || surface.shape !== "circle") continue;
    const { x, z, radius } = surface;
    const ring = (r: number, lift: number): RingFn => (theta, out) => out.set(x + Math.cos(theta) * r, y + lift, z + Math.sin(theta) * r);
    // Alan, ince su yolu, geniş bordür ve koyu kenar.
    const stops = [[0.01, field], [0.7, field], [0.7, border], [0.73, border], [0.73, field], [0.77, field], [0.77, border], [0.93, border], [0.93, field], [1, field]] as const;
    for (let i = 0; i < stops.length - 1; i += 2) {
      const [[a, color], [b]] = [stops[i]!, stops[i + 1]!];
      kit.carpet.band(ring(radius * a, 0.016), ring(radius * b, 0.016), { segments: 72, facing: "up", planar: true, color });
    }
    kit.carpet.band(ring(radius + 0.006, 0), ring(radius, 0.016), { segments: 72, facing: "out", color: field });
  }
}

/** Koyu sıva tavan, ışınsal ahşap çıtalar ve iki gizli ışık halkası. */
export function* addCeiling(kit: Kit, profile: TowerProfile, { frame }: FloorPlan): Task {
  const { y, height, core } = frame;
  const top = y + height;
  const facade = (at: number, offset: number): RingFn => (theta, out) => profile.point(theta, at, 1, offset, out);
  kit.matte.band(circle(core, top - 0.004), facade(top - 0.004, 0), { segments: 96, facing: "down", color: PLASTER });
  // Cam üstündeki alın: çıtaların ucunu ve perde rayını saklar.
  kit.wood
    .band(facade(top - 0.3, -0.34), facade(top, -0.34), { segments: 120, facing: "in" })
    .band(facade(top - 0.3, -0.34), facade(top - 0.3, 0), { segments: 120, facing: "down" });
  const count = 108;
  for (let i = 0; i < count; i += 1) {
    const theta = (i / count) * TAU;
    const [from, to] = [core + 0.62, profile.radius(theta, top) - 0.4];
    // Üstü sıvaya gömülüdür: yalnızca alt ve iki yan yüz çizilir.
    const [out, side] = [new Vector3(Math.cos(theta), 0, Math.sin(theta)), new Vector3(-Math.sin(theta), 0, Math.cos(theta))];
    const at = (radius: number, across: number, up: number) => out.clone().multiplyScalar(radius).addScaledVector(side, across * 0.0375).setY(top - up);
    kit.wood.quad(at(from, -1, 0.165), at(to, -1, 0.165), at(to, 1, 0.165), at(from, 1, 0.165), new Vector3(0, -1, 0));
    for (const across of [-1, 1]) kit.wood.quad(at(from, across, 0.165), at(to, across, 0.165), at(to, across, 0), at(from, across, 0), side.clone().multiplyScalar(across));
    if (i % 24 === 23) yield;
  }
  kit.wood.band(circle(core + 0.6, top - 0.24), circle(core + 0.6, top), { segments: 96, facing: "out" }).band(circle(core, top - 0.24), circle(core + 0.6, top - 0.24), { segments: 96, facing: "down" });
  const cove = { segments: 96, facing: "out", kind: SWITCH.fixed, color: COVE } as const;
  kit.light.band(circle(core + 0.61, top - 0.232), circle(core + 0.61, top - 0.205), cove);
  kit.light.band(facade(top - 0.297, -0.35), facade(top - 0.27, -0.35), { ...cove, segments: 120, facing: "in" });
}

/** Cephenin içeriden görünen yüzü: ince dikmeler, ara kayıt ve taban oluğu. Yarıçap ve dönüş dış cepheyle aynıdır. */
export function addFacadeFrame(kit: Kit, profile: TowerProfile, { frame }: FloorPlan) {
  const { y, height } = frame;
  const ring = (at: number, offset: number): RingFn => (theta, out) => profile.point(theta, at, 1, offset, out);
  const metal = { color: DARK_BRONZE };
  const steps = 5;
  for (let bay = 0; bay < BAYS; bay += 1) {
    const isMain = bay % 3 === 0;
    const [depth, half] = [isMain ? 0.13 : 0.07, isMain ? 0.034 : 0.022];
    const corner = (at: number, offset: number, side: number) => {
      const angle = (bay / BAYS) * TAU + profile.twist(at);
      return profile.point(angle, at, 1, offset, new Vector3()).add(new Vector3(-Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(side * half));
    };
    for (let i = 0; i < steps; i += 1) {
      const [low, high] = [y + (height * i) / steps, y + (height * (i + 1)) / steps];
      const angle = (bay / BAYS) * TAU + profile.twist((low + high) / 2);
      const [inward, sideways] = [new Vector3(-Math.cos(angle), 0, -Math.sin(angle)), new Vector3(-Math.sin(angle), 0, Math.cos(angle))];
      kit.brass.quad(corner(low, -depth, -1), corner(low, -depth, 1), corner(high, -depth, 1), corner(high, -depth, -1), inward, metal);
      for (const side of [-1, 1]) kit.brass.quad(corner(low, 0, side), corner(low, -depth, side), corner(high, -depth, side), corner(high, 0, side), sideways.clone().multiplyScalar(side), metal);
    }
  }
  const transom = y + GALLERY_HEIGHT;
  const band = { segments: BAYS * 4, ...metal };
  kit.brass
    .band(ring(transom + 0.005, -0.09), ring(transom + 0.1, -0.09), { ...band, facing: "in" })
    .band(ring(transom + 0.005, -0.09), ring(transom + 0.005, 0), { ...band, facing: "down" })
    .band(ring(transom + 0.1, -0.09), ring(transom + 0.1, 0), { ...band, facing: "up" })
    .band(ring(y, -0.16), ring(y + 0.1, -0.16), { ...band, facing: "in" })
    .band(ring(y + 0.1, -0.16), ring(y + 0.1, 0), { ...band, facing: "up" });
}

/** Salona bakan oniks pano: bronz çerçeve, iki yanda gizli çizgi ışık. */
export function addOnyxWall(kit: Kit, { frame, wall }: FloorPlan) {
  const { from, to } = wall.onyx;
  const [face, low, high] = [frame.inner + 0.02, frame.y + 0.16, frame.y + 2.96];
  const columns = Math.max(16, Math.ceil(((to - from) * face) / 0.12));
  kit.onyx.grid(columns, 1, (column, row, position, normal) => {
    const theta = from + ((to - from) * column) / columns;
    normal.set(Math.cos(theta), 0, Math.sin(theta));
    position.copy(normal).multiplyScalar(face).setY(row ? high : low);
    return [column / columns, row];
  });
  const arc = { segments: columns, from: from - 0.045 / face, to: to + 0.045 / face };
  for (const [bottom, top] of [[low - 0.05, low], [high, high + 0.05]] as const) {
    kit.brass
      .band(circle(face + 0.03, bottom), circle(face + 0.03, top), { ...arc, facing: "out" })
      .band(circle(face - 0.04, top), circle(face + 0.03, top), { ...arc, facing: "up" })
      .band(circle(face - 0.04, bottom), circle(face + 0.03, bottom), { ...arc, facing: "down" });
  }
  kit.stone.band(circle(face + 0.01, frame.y), circle(face + 0.01, low - 0.05), { ...arc, facing: "out" });
  const post = slab(0.05, high - low + 0.1, 0.09, 0.006);
  for (const theta of [arc.from, arc.to]) kit.brass.add(post, facing(Math.cos(theta) * (face - 0.01), (low + high) / 2, Math.sin(theta) * (face - 0.01), theta));
  kit.light.band(circle(face + 0.012, low + 0.012), circle(face + 0.026, low + 0.012), { ...arc, facing: "up", kind: SWITCH.salon, color: linear("#ffbf6e", 1.5) });
}

/** Kesilen duvarların kalın, mat kapağı: çekirdek dolu, cephe kalın bir hat olarak okunur. */
export function addSectionCap(kit: Kit, profile: TowerProfile, { frame, wall }: FloorPlan) {
  const top = frame.y + SECTION_HEIGHT;
  const facade = (at: number, offset: number): RingFn => (theta, out) => profile.point(theta, at, 1, offset, out);
  const shelf = frame.inner - 0.045;
  kit.cap
    .band(circle(0.02, top + 0.003), circle(shelf - 0.34, top + 0.003), { segments: 120, facing: "up" })
    // Müze maketindeki gibi ince pirinç kakma hat.
    .band(circle(shelf - 0.34, top + 0.003), circle(shelf - 0.315, top + 0.003), { segments: 120, facing: "up", color: new Color(17, 13.5, 8) })
    .band(circle(shelf - 0.315, top + 0.003), circle(shelf, top + 0.003), { segments: 120, facing: "up" })
    .band(circle(shelf, top - 0.05), circle(shelf, top + 0.003), { segments: 120, facing: "out" })
    .band(circle(shelf, top + 0.003), circle(frame.inner - 0.02, top + 0.003), { segments: 30, facing: "up", from: wall.stone.from, to: wall.stone.to })
    .band(facade(top + 0.003, -0.2), facade(top + 0.003, 0.17), { segments: BAYS * 4, facing: "up" })
    .band(facade(top - 0.09, -0.2), facade(top + 0.003, -0.2), { segments: BAYS * 4, facing: "in" })
    .band(facade(top - 0.09, 0.17), facade(top + 0.003, 0.17), { segments: BAYS * 4, facing: "out" })
    .band(facade(top - 0.09, -0.2), facade(top - 0.09, 0.17), { segments: BAYS * 4, facing: "down" });
}

/** Asma kat: rafların üst yarısına ulaşan yürüme yolu. Lobide yoktur, salon iki kat yüksektir. */
export function* addMezzanine(kit: Kit, { frame, design }: FloorPlan): Task {
  if (design.isLobby) return;
  const [inner, outer, top] = [frame.inner - 0.06, frame.core + 1.75, frame.y + GALLERY_HEIGHT];
  const ring = { segments: 96 };
  kit.parquet.band(circle(inner, top), circle(outer, top), { ...ring, facing: "up", planar: true });
  kit.wood
    .band(circle(inner, top - 0.2), circle(outer, top - 0.2), { ...ring, facing: "down" })
    .band(circle(outer, top - 0.2), circle(outer + 0.02, top + 0.04), { ...ring, facing: "out" });
  kit.light.band(circle(outer - 0.03, top - 0.228), circle(outer - 0.03, top - 0.202), { ...ring, facing: "out", kind: SWITCH.fixed, color: COVE });
  yield;
  const railing = { segments: 96, facing: "out" } as const;
  for (const [lift, thickness] of [[1.02, 0.045], [0.72, 0.014], [0.42, 0.014], [0.14, 0.014]] as const) {
    const at = top + lift;
    kit.brass
      .band(circle(outer - 0.04, at), circle(outer - 0.04, at + thickness), railing)
      .band(circle(outer - 0.075, at + thickness), circle(outer - 0.04, at + thickness), { segments: 96, facing: "up" })
      .band(circle(outer - 0.075, at), circle(outer - 0.075, at + thickness), { segments: 96, facing: "in" })
      .band(circle(outer - 0.075, at), circle(outer - 0.04, at), { segments: 96, facing: "down" });
    yield;
  }
  const post = slab(0.018, 1.02, 0.03, 0.004);
  for (let i = 0; i < 30; i += 1) {
    const theta = (i / 30) * TAU;
    kit.brass.add(post, facing(Math.cos(theta) * (outer - 0.058), top + 0.51, Math.sin(theta) * (outer - 0.058), theta));
  }
}
