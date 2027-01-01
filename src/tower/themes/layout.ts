import type { Collider, Point } from "../scene/interior/colliders";
import type { ThemeId } from "./registry";

export type Spot = Point & { /** Köşenin sırtındaki camdan odaya bakan yön (dünya açısı). */ facing: number };

export type NookLayout =
  | { theme: "philosophy"; bench: Point & { radius: number; width: number; from: number; to: number }; busts: [Spot, Spot, Spot] }
  | { theme: "mystery"; desk: Spot; board: Spot }
  | { theme: "literature"; chair: Spot; table: Spot }
  | { theme: "history_science_art"; globe: Spot; orrery: Spot };

const BENCH = { depth: 1.42, radius: 0.92, width: 0.3, half: 1.16 };

/**
 * Köşenin eşyaları. `at(yan, derinlik)` cama paralel ve odaya doğru metre alır; üst katlarda oda daralınca
 * yerleşim de kendiliğinden camla birlikte kayar.
 */
export function layoutNook(theme: ThemeId, at: (across: number, depth: number) => Spot): { layout: NookLayout; colliders: Collider[] } {
  if (theme === "philosophy") {
    const centre = at(0, BENCH.depth);
    const outward = centre.facing + Math.PI;
    const bench = { x: centre.x, z: centre.z, radius: BENCH.radius, width: BENCH.width, from: outward - BENCH.half, to: outward + BENCH.half };
    const busts = [-1.17, 0, 1.17].map((across) => at(across, across === 0 ? 0.13 : 0.62)) as [Spot, Spot, Spot];
    return {
      layout: { theme, bench, busts },
      colliders: [
        { id: "bank", shape: "arc", x: centre.x, z: centre.z, inner: bench.radius - bench.width / 2, outer: bench.radius + bench.width / 2, from: bench.from, to: bench.to },
        ...busts.map(({ x, z }, i): Collider => ({ id: `bust-${i + 1}`, shape: "circle", x, z, radius: 0.2 })),
      ],
    };
  }
  const box = (id: string, spot: Spot, halfWidth: number, halfDepth: number): Collider => ({ id, shape: "box", x: spot.x, z: spot.z, halfWidth, halfDepth, rotation: Math.PI / 2 - spot.facing });
  const circle = (id: string, { x, z }: Spot, radius: number): Collider => ({ id, shape: "circle", x, z, radius });
  if (theme === "mystery") {
    const [desk, board] = [at(0, 0.9), at(0, 0.13)];
    return { layout: { theme, desk, board }, colliders: [box("kanit-panosu", board, 0.86, 0.06), box("dedektif-masasi", desk, 0.7, 0.33)] };
  }
  if (theme === "literature") {
    const [chair, table] = [at(-0.42, 0.66), at(0.5, 0.52)];
    return { layout: { theme, chair, table }, colliders: [circle("okuma-koltugu", chair, 0.5), circle("okuma-sehpasi", table, 0.27)] };
  }
  const [globe, orrery] = [at(-0.52, 0.62), at(0.68, 0.52)];
  return { layout: { theme, globe, orrery }, colliders: [circle("dunya-kuresi", globe, 0.5), circle("orrery", orrery, 0.32)] };
}

/** Çatı katının sabitleri: piyanonun açısı ve köşkün taşıyıcı kolonları (derece). */
export const layoutRoof = { pianoTurn: 0.42, columns: [66, 148, 202, 278, 294] } as const;
