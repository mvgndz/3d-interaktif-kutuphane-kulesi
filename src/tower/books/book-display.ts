import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, Matrix4, NoColorSpace, Quaternion, RedFormat, Texture, Vector3, type InstancedBufferAttribute } from "three";
import type { ShelfBook } from "../adapters/shelf-logic";
import type { FloorInterior } from "../scene/interior/floor-interior";
import type { BookAnchor } from "../scene/interior/plan";
import { clothTone, paintSpineTitles, SPINE_TITLES } from "./cover-art";
import type { CoverManager } from "./cover-manager";
import { arrangeShelf, hashOf, type ShelfLayout } from "./shelf-layout";

const TAU = Math.PI * 2;
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(1, 0, 0);
/** Kapağın ölçüsü ve geriye yatma açısı; duruş yerine göre. */
const STANCE: Record<BookAnchor["kind"], { height: number; depth: number; tilt: number; drop: number; out: number }> = {
  pedestal: { height: 0.42, depth: 0.03, tilt: 0.2, drop: 0.041, out: 0.016 },
  niche: { height: 0.42, depth: 0.034, tilt: 0.1, drop: 0.054, out: 0 },
  shelf: { height: 0.405, depth: 0.03, tilt: 0.09, drop: 0.004, out: 0 },
  table: { height: 0.24, depth: 0.035, tilt: Math.PI / 2, drop: -0.035, out: 0 },
};

/** Ön kapağın duruşu. Yerel uzayda kapak z=0 düzleminde, alt kenarı y=0'dadır. */
export function coverMatrix({ id, kind, position, yaw }: BookAnchor, out = new Matrix4()): Matrix4 {
  const { height, depth, tilt, drop, out: ahead } = STANCE[kind];
  const tall = height * (kind === "shelf" ? 0.95 + hashOf(id) * 0.07 : 1);
  const turn = new Quaternion().setFromAxisAngle(UP, yaw).multiply(new Quaternion().setFromAxisAngle(SIDE, -tilt));
  const at = new Vector3(position.x + Math.sin(yaw) * ahead, position.y - drop, position.z + Math.cos(yaw) * ahead);
  // Yatan kitap sehpanın ortasına oturur.
  if (kind === "table") at.add(new Vector3(0, -tall / 2, 0).applyQuaternion(turn));
  return out.compose(at, turn, new Vector3((tall * 2) / 3, tall, depth));
}

/** Kitabın bakılacak yeri: merkezi ve okura dönük yönü. */
export type BookSpot = { id: string; kind: BookAnchor["kind"] | "spine"; centre: Vector3; normal: Vector3 };
export type Pick = { id: string; mesh: "cover" | "spine"; instance: number; top: Vector3; distance: number };
type Target = { id: string; mesh: Pick["mesh"]; instance: number; kind: BookSpot["kind"]; inverse: Matrix4; centre: Vector3; normal: Vector3; top: Vector3; /** Ekranda en az kaç piksel görünmesi gerektiği buradan hesaplanır. */ size: number; isBehindBar: boolean };

/** Ekranda bundan küçük görünen kitap seçilemez: kesite uzaktan bakarken kazara kitap yakalanmaz. */
const MIN_PIXELS = { cover: 15, spine: 5 };
/** Öne çekilen kitabın tutulma payı (yerel birim). */
const HOLD = 3;

/** Bir katın gerçek kitapları: ön kapaklar, sırtlar ve üzerlerine gelme. */
export class BookDisplay {
  readonly layout: ShelfLayout;
  private readonly targets: Target[] = [];
  private readonly titles: Texture;
  private readonly faceIds: string[];
  private seen = -1;
  private held: Pick | null = null;

  constructor(private readonly interior: FloorInterior, readonly books: readonly ShelfBook[], plaques: readonly string[], private readonly covers: CoverManager) {
    const { plan, covers: mesh, crowd, lighting } = interior;
    this.layout = arrangeShelf(plan, crowd, plaques, books);
    this.faceIds = this.layout.faces.map(({ book }) => books[book]!.id);
    const matrix = new Matrix4();
    const { bar } = plan.furniture;
    const add = (id: string, kind: BookSpot["kind"], instance: number) => {
      const centre = new Vector3(0, 0.5, 0).applyMatrix4(matrix);
      const normal = new Vector3().setFromMatrixColumn(matrix, 2).normalize();
      const size = new Vector3().setFromMatrixColumn(matrix, kind === "spine" ? 0 : 1).length();
      const turn = Math.atan2(centre.z, centre.x) - bar.from;
      const isBehindBar = !plan.design.isRoof && ((turn % TAU) + TAU) % TAU < bar.to - bar.from;
      this.targets.push({ id, isBehindBar, kind, mesh: kind === "spine" ? "spine" : "cover", instance, inverse: matrix.clone().invert(), centre, normal, size, top: new Vector3(0, 1, 0).applyMatrix4(matrix) });
    };

    this.layout.faces.forEach(({ anchor, book }, i) => {
      const { id, coverColor } = books[book]!;
      mesh.setMatrixAt(i, coverMatrix(anchor, matrix));
      mesh.setColorAt(i, clothTone(coverColor));
      add(id, anchor.kind, i);
    });
    mesh.count = this.layout.faces.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    lighting.uniforms.uCovers.value = covers.texture;

    const { books: spines } = interior;
    if (spines) {
      const details = spines.geometry.getAttribute("aBook") as InstancedBufferAttribute;
      const none = new Matrix4().makeScale(0, 0, 0);
      for (const { anchor } of this.layout.faces) for (const instance of crowd.slots[anchor.id] ?? []) spines.setMatrixAt(instance, none);
      for (const { book, instances } of this.layout.spines) {
        const { id, coverColor } = books[book]!;
        const cloth = clothTone(coverColor);
        for (const instance of instances) {
          spines.setColorAt(instance, new Color().copy(cloth).multiplyScalar(0.92 + hashOf(`${id}:${instance}`) * 0.16));
          details.setXY(instance, hashOf(id), book < SPINE_TITLES ? book + 1 : 0);
          spines.getMatrixAt(instance, matrix);
          add(id, "spine", instance);
        }
      }
      spines.instanceMatrix.needsUpdate = true;
      spines.instanceColor!.needsUpdate = true;
      details.needsUpdate = true;
    }
    this.titles = spines ? createTitles(books) : new DataTexture();
    if (spines) lighting.uniforms.uTitles.value = this.titles;
  }

  /** Kat ekrana gelince kapaklarını ister; önbellekte olanlar anında görünür. */
  show() {
    const wanted = new Set(this.faceIds);
    this.covers.show(this.books.filter(({ id }) => wanted.has(id)));
  }

  private syncCovers() {
    if (this.covers.version === this.seen) return;
    this.seen = this.covers.version;
    const layers = this.interior.covers.geometry.getAttribute("aCover") as InstancedBufferAttribute;
    this.faceIds.forEach((id, i) => {
      const layer = this.covers.layerOf(id);
      layers.setXY(i, layer ?? 0, layer === null ? 0 : 1);
    });
    layers.needsUpdate = true;
  }

  /** Işının değdiği en yakın kitap. `scale`: bir metrelik cismin bir metre uzaktan kaç piksel göründüğü. */
  pick(eye: Vector3, ray: Vector3, scale: number, reach: number): Pick | null {
    let best: Pick | null = null;
    let nearest = reach;
    const [from, way] = [new Vector3(), new Vector3()];
    for (const target of this.targets) {
      const [dx, dy, dz] = [target.centre.x - eye.x, target.centre.y - eye.y, target.centre.z - eye.z];
      const along = dx * ray.x + dy * ray.y + dz * ray.z;
      if (along <= 0 || along > nearest + 0.4 || dx * dx + dy * dy + dz * dz - along * along > 0.09) continue;
      if (target.normal.dot(ray) > -0.08 || (target.size * scale) / along < MIN_PIXELS[target.mesh]) continue;
      from.copy(eye).applyMatrix4(target.inverse);
      // Işının bir metresi yerel uzayda kaç birimse o: bulunan pay gerçek uzaklıktır.
      way.copy(ray).add(eye).applyMatrix4(target.inverse).sub(from);
      const isHeld = this.held?.mesh === target.mesh && this.held.instance === target.instance;
      const hit = hitBox(from, way, isHeld ? HOLD : 0);
      if (hit === null || hit >= nearest) continue;
      nearest = hit;
      best = { id: target.id, mesh: target.mesh, instance: target.instance, top: target.top, distance: hit };
    }
    return best;
  }

  /** Seçili kitabı öne kaydırır, bırakılanı yerine oturtur. */
  update(delta: number, held: Pick | null, isStill: boolean) {
    this.syncCovers();
    this.held = held;
    const { uCoverPick, uSpinePick } = this.interior.lighting.uniforms;
    for (const [mesh, { value }] of [["cover", uCoverPick], ["spine", uSpinePick]] as const) {
      const wanted = held?.mesh === mesh ? held.instance : -1;
      if (wanted !== value.x) {
        // Yeni seçim birinci yere gelir; eskisi ikinci yerde geri süzülür.
        const [oldIndex, oldShare] = [value.x, value.y];
        const resumed = wanted !== -1 && wanted === value.z ? value.w : 0;
        value.set(wanted, resumed, oldIndex, oldShare);
      }
      const blend = isStill ? 1 : 1 - Math.exp(-delta * 11);
      value.y += ((wanted === -1 ? 0 : 1) - value.y) * blend;
      value.w += (0 - value.w) * blend;
    }
  }

  /** Kitabın en iyi görüldüğü yer: önce önü açık vitrin, sonra sırtı; barın arkası ve sehpa en son. */
  spotOf(id: string): (BookSpot & Pick) | null {
    const rank = ({ kind, mesh, isBehindBar }: Target) => (isBehindBar ? 4 : 0) + (kind === "table" ? 3 : mesh === "spine" ? 1 : 0);
    const target = this.targets.filter((item) => item.id === id).toSorted((a, b) => rank(a) - rank(b))[0];
    return target ? { id, kind: target.kind, centre: target.centre, normal: target.normal, mesh: target.mesh, instance: target.instance, top: target.top, distance: 0 } : null;
  }

  dispose() {
    this.titles.dispose();
  }
}

/** Yerel birim kutu: x -0.5..0.5, y 0..1, z -1..0. Çekilmiş kitapta kutu öne uzar. */
function hitBox(from: Vector3, way: Vector3, ahead: number): number | null {
  let [near, far] = [0, Infinity];
  for (const [start, step, low, high] of [[from.x, way.x, -0.5, 0.5], [from.y, way.y, 0, 1], [from.z, way.z, -1, ahead]] as const) {
    if (Math.abs(step) < 1e-9) {
      if (start < low || start > high) return null;
      continue;
    }
    const [a, b] = [(low - start) / step, (high - start) / step];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : null;
}

/** Tek kanallı yazı atlası; uzaktan bakınca titremesin diye küçültülmüş katmanlıdır. */
function createTitles(books: readonly ShelfBook[]): Texture {
  const texture = new Texture(paintSpineTitles(books));
  Object.assign(texture, { format: RedFormat, colorSpace: NoColorSpace, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return texture;
}
