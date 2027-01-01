import { MathUtils, Vector3, type PerspectiveCamera, type WebGLRenderer } from "three";
import type { ShelfBook } from "../adapters/shelf-logic";
import type { FloorInterior } from "../scene/interior/floor-interior";
import type { FloorPlan } from "../scene/interior/plan";
import type { BookStand } from "../scene/journey";
import { BookDisplay, type Pick } from "./book-display";
import { CoverManager } from "./cover-manager";

type Shelf = { books: readonly ShelfBook[]; plaques: readonly string[] };
export type Viewport = { width: number; height: number; /** Tuvalin ekrandaki yeri (oda penceresinde kayar). */ left: number; top: number };

/** Rafın önünde durulan uzaklık (m). */
const STAND = { far: 1.35, fov: 46, eye: 1.5 };

/** Kulenin kitap tarafı: hangi katta hangi kitapların durduğu, kapakları ve okurun baktığı kitap. */
export class Bookcase {
  readonly covers: CoverManager;
  private readonly shelves = new Map<number, Shelf>();
  private readonly displays = new Map<number, { interior: FloorInterior; display: BookDisplay }>();
  private active: BookDisplay | null = null;
  /** İmlecin altındaki kitap. */
  hovered: Pick | null = null;
  /** Okura gösterilen kitap ("Rafta Göster"); imleç başka kitaba gelene dek öne çekili durur. */
  private shown: Pick | null = null;
  private label: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private readonly point = new Vector3();

  constructor(private readonly camera: PerspectiveCamera, private readonly interiorOf: (level: number) => FloorInterior | null) {
    this.covers = new CoverManager(window.matchMedia("(pointer: coarse)").matches ? 192 : 256);
  }

  connect(renderer: WebGLRenderer): () => void {
    this.canvas = renderer.domElement;
    const release = this.covers.connect(renderer);
    return () => {
      for (const { display } of this.displays.values()) display.dispose();
      this.displays.clear();
      this.active = null;
      this.hovered = null;
      this.shown = null;
      release();
    };
  }

  /** Katın gerçek kitapları sunucudan geldi. Liste bir ziyaret boyunca değişmez. */
  setShelf(level: number, books: readonly ShelfBook[], plaques: readonly string[]) {
    if (!this.shelves.has(level)) this.shelves.set(level, { books, plaques });
  }

  setLabel(label: HTMLElement | null) {
    this.label = label;
  }

  /** Kat ve kitap listesi hazırsa raf; değilse null. */
  private displayOf(level: number): BookDisplay | null {
    const [interior, shelf, held] = [this.interiorOf(level), this.shelves.get(level), this.displays.get(level)];
    if (held && held.interior === interior) return held.display;
    if (held) {
      held.display.dispose();
      this.displays.delete(level);
    }
    if (!interior || !shelf) return null;
    const display = new BookDisplay(interior, shelf.books, shelf.plaques, this.covers);
    this.displays.set(level, { interior, display });
    return display;
  }

  /** Kitap listesi bu kat için geldi mi? Gelmediyse "Rafta Göster" bekler. */
  isReady(level: number) {
    return this.displayOf(level) !== null;
  }

  /** Kitabın önünde durulacak yer; kitap bu katta değilse null. */
  standFor(level: number, id: string, { frame }: FloorPlan): BookStand | null {
    const spot = this.displayOf(level)?.spotOf(id);
    if (!spot) return null;
    const { centre, normal } = spot;
    const theta = Math.atan2(centre.z, centre.x);
    // Yatay yön: yatan kitapta okur merkezden dışarı bakan yanda durur.
    const flat = Math.hypot(normal.x, normal.z) > 0.3 ? new Vector3(normal.x, 0, normal.z).normalize() : new Vector3(Math.cos(theta), 0, Math.sin(theta));
    /** Okur cama da rafa da girmeden, olabildiğince uzakta durur. */
    const isFree = (away: number) => {
      const [x, z] = [centre.x + flat.x * away, centre.z + flat.z * away];
      const radius = Math.hypot(x, z);
      return radius < frame.outer(Math.atan2(z, x)) - 0.5 && radius > frame.inner + 0.35;
    };
    let away: number = STAND.far;
    while (away > 0.75 && !isFree(away)) away -= 0.05;
    return {
      id, kind: spot.kind, centre, normal: flat, fov: STAND.fov,
      position: { x: centre.x + flat.x * away, y: frame.y + STAND.eye, z: centre.z + flat.z * away }, target: { x: centre.x, y: centre.y, z: centre.z },
    };
  }

  highlight(level: number, id: string | null) {
    this.shown = id === null ? null : (this.displayOf(level)?.spotOf(id) ?? null);
  }

  /** Işının değdiği kitap. `wall`: önüne duvar girdiği uzaklık. */
  aim(level: number, ray: Vector3, height: number, wall: number): Pick | null {
    const scale = height / (2 * Math.tan(MathUtils.degToRad(this.camera.fov) / 2));
    return this.displayOf(level)?.pick(this.camera.position, ray, scale, wall) ?? null;
  }

  /** Öne çekili duran kitap. */
  get held(): Pick | null {
    return this.hovered ?? this.shown;
  }

  update(delta: number, level: number | null, isStill: boolean, viewport: Viewport) {
    this.covers.run();
    const display = level === null ? null : this.displayOf(level);
    if (display !== this.active) {
      this.active = display;
      this.hovered = null;
      if (!display) this.shown = null;
      display?.show();
    }
    for (const [key, { interior, display: other }] of this.displays) {
      if (this.interiorOf(key) === interior) {
        other.update(delta, other === display ? this.held : null, isStill);
        continue;
      }
      other.dispose();
      this.displays.delete(key);
    }
    if (this.canvas) {
      this.canvas.dataset.kapak = String(display ? this.covers.readyCount : 0);
      this.canvas.dataset.kitap = String(display?.books.length ?? 0);
    }
    this.placeLabel(viewport);
  }

  private placeLabel({ width, height, left, top }: Viewport) {
    if (!this.label || !this.held) return;
    const at = this.point.copy(this.held.top).project(this.camera);
    if (at.z >= 1) return;
    const half = Math.min(170, width / 2);
    const x = left + MathUtils.clamp((at.x * 0.5 + 0.5) * width, half, width - half);
    const y = top + MathUtils.clamp((0.5 - at.y * 0.5) * height - 16, 96, height - 60);
    this.label.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  }
}
