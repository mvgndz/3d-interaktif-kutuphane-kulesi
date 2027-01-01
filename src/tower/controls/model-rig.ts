import { MathUtils, type Vector3 } from "three";
import type { FloorPlan } from "../scene/interior/plan";
import type { DragHandler } from "./drag-input";
import { createPose, type CameraPose, type ViewInsets } from "./pose";
import { Damped } from "./smooth-damp";

const FOV = 25;
const TAU = Math.PI * 2;
/** Maket açısı: 40° üç çeyrek bakış. Kamera planın altına da tam tepesine de geçemez. */
const ELEVATION = { home: MathUtils.degToRad(40), low: MathUtils.degToRad(22), high: MathUtils.degToRad(66) };
const ZOOM = { near: 0.5, far: 1.25 };
/** Salonun ve galerinin birlikte göründüğü yön (kat açısı, derece). */
const VIEW_PHI = 34;

/** Kesitte yakından gösterilen kitap. */
export type BookView = { id: string; centre: Vector3; normal: Vector3; kind: string };
/** Kameranın kitaba uzaklığı ve açısı. Kaide cepheye yakındır: daha dik bakılır ki kesik dikmeler araya girmesin. */
const FOCUS = { radius: 6.4, shelf: MathUtils.degToRad(31), pedestal: MathUtils.degToRad(44) };

/** Kesitteki kata bakan mimari maket kamerası. Kattan kata geçerken bina boyunca düşey kayar. */
export class ModelRig implements DragHandler {
  private readonly azimuth = new Damped(0);
  private readonly elevation = new Damped(ELEVATION.home);
  private readonly radius = new Damped(50);
  private readonly targetX = new Damped(0);
  private readonly targetY = new Damped(0);
  private readonly targetZ = new Damped(0);
  private readonly shiftX = new Damped(0);
  private readonly shiftY = new Damped(0);
  private readonly pose = createPose();
  private size = { width: 1, height: 1 };
  private insets: ViewInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  private zoomLevel = 1;
  private ease = 0.9;
  private plan: FloorPlan | null = null;
  private focus: BookView | null = null;
  reducedMotion = false;

  constructor() {
    this.pose.fov = FOV;
  }

  setViewport(width: number, height: number, insets: ViewInsets) {
    this.size = { width, height };
    this.insets = insets;
    this.applyGoals();
  }

  /** Kata döner; açı korunmaz ki her katın salonu aynı yerde açılsın. */
  setPlan(plan: FloorPlan) {
    if (plan === this.plan) return;
    this.plan = plan;
    this.focus = null;
    this.ease = 0.95;
    this.zoomLevel = 1;
    this.elevation.goal = ELEVATION.home;
    const wanted = Math.PI / 2 - plan.frame.theta((VIEW_PHI * Math.PI) / 180);
    this.azimuth.goal += MathUtils.euclideanModulo(wanted - this.azimuth.goal + Math.PI, TAU) - Math.PI;
    this.applyGoals();
  }

  /** Kitabın rafına yaklaşır; null yeniden bütün planı gösterir. */
  setFocus(view: BookView | null) {
    if (!this.plan || view?.id === this.focus?.id) return;
    this.focus = view;
    this.ease = 0.75;
    this.zoomLevel = 1;
    if (view) {
      const wanted = Math.atan2(view.normal.x, view.normal.z);
      this.azimuth.goal += MathUtils.euclideanModulo(wanted - this.azimuth.goal + Math.PI, TAU) - Math.PI;
      this.elevation.goal = view.kind === "shelf" || view.kind === "spine" || view.kind === "niche" ? FOCUS.shelf : FOCUS.pedestal;
    } else this.elevation.goal = ELEVATION.home;
    this.applyGoals();
  }

  private applyGoals() {
    if (!this.plan) return;
    const { width, height } = this.size;
    const { top, right, bottom, left } = this.insets;
    const free = { height: Math.max(0.3, 1 - top - bottom), width: Math.max(0.3, 1 - left - right) };
    const span = 2 * Math.tan(MathUtils.degToRad(FOV) / 2);
    const across = this.plan.frame.tip * 2 + 1.6;
    // Plan yatayda daire, dikeyde eğimle basılan elips olarak görünür; duvar payı eklenir.
    const needed = { width: across, height: across * Math.sin(ELEVATION.home) + 3.4 * Math.cos(ELEVATION.home) };
    const fit = Math.max(needed.height / (span * free.height), needed.width / (span * (width / height) * free.width));
    this.radius.goal = this.focus ? FOCUS.radius * Math.max(1, 0.9 / (width / height)) * this.zoomLevel : Math.max(24, fit * this.zoomLevel);
    this.targetX.goal = this.focus?.centre.x ?? 0;
    this.targetZ.goal = this.focus?.centre.z ?? 0;
    this.targetY.goal = this.focus?.centre.y ?? this.plan.frame.y + 0.9;
    this.shiftX.goal = (right - left) / 2;
    this.shiftY.goal = (bottom - top) / 2;
  }

  /** Uçuşun ineceği poz; değerler hedeflerine oturur. */
  settle(plan: FloorPlan): CameraPose {
    this.plan = null;
    this.setPlan(plan);
    for (const value of [this.azimuth, this.elevation, this.radius, this.targetX, this.targetY, this.targetZ, this.shiftX, this.shiftY]) value.update(0, 0);
    return this.update(0);
  }

  drag(dx: number, dy: number, isTouch: boolean) {
    this.ease = 0.3;
    this.azimuth.goal -= dx * (isTouch ? 3.2 : 4);
    this.elevation.goal = MathUtils.clamp(this.elevation.goal + dy * 1.3, ELEVATION.low, ELEVATION.high);
  }

  zoom(factor: number) {
    this.ease = 0.3;
    this.zoomLevel = MathUtils.clamp(this.zoomLevel * factor, ZOOM.near, ZOOM.far);
    this.applyGoals();
  }

  update(delta: number): CameraPose {
    const ease = this.reducedMotion ? 0 : this.ease;
    const [azimuth, elevation, radius] = [this.azimuth.update(ease, delta), this.elevation.update(ease, delta), this.radius.update(ease, delta)];
    const { target } = this.pose;
    target.set(this.targetX.update(ease, delta), this.targetY.update(ease, delta), this.targetZ.update(ease, delta));
    const flat = Math.cos(elevation) * radius;
    this.pose.position.set(target.x + Math.sin(azimuth) * flat, target.y + Math.sin(elevation) * radius, target.z + Math.cos(azimuth) * flat);
    this.pose.shiftX = this.shiftX.update(ease, delta);
    this.pose.shiftY = this.shiftY.update(ease, delta);
    return this.pose;
  }
}
