import { MathUtils } from "three";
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

/** Kesitteki kata bakan mimari maket kamerası. Kattan kata geçerken bina boyunca düşey kayar. */
export class ModelRig implements DragHandler {
  private readonly azimuth = new Damped(0);
  private readonly elevation = new Damped(ELEVATION.home);
  private readonly radius = new Damped(50);
  private readonly targetY = new Damped(0);
  private readonly shiftX = new Damped(0);
  private readonly shiftY = new Damped(0);
  private readonly pose = createPose();
  private size = { width: 1, height: 1 };
  private insets: ViewInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  private zoomLevel = 1;
  private ease = 0.9;
  private plan: FloorPlan | null = null;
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
    this.ease = 0.95;
    this.zoomLevel = 1;
    this.elevation.goal = ELEVATION.home;
    const wanted = Math.PI / 2 - plan.frame.theta((VIEW_PHI * Math.PI) / 180);
    this.azimuth.goal += MathUtils.euclideanModulo(wanted - this.azimuth.goal + Math.PI, TAU) - Math.PI;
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
    this.radius.goal = Math.max(24, fit * this.zoomLevel);
    this.targetY.goal = this.plan.frame.y + 0.9;
    this.shiftX.goal = (right - left) / 2;
    this.shiftY.goal = (bottom - top) / 2;
  }

  /** Uçuşun ineceği poz; değerler hedeflerine oturur. */
  settle(plan: FloorPlan): CameraPose {
    this.plan = null;
    this.setPlan(plan);
    for (const value of [this.azimuth, this.elevation, this.radius, this.targetY, this.shiftX, this.shiftY]) value.update(0, 0);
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
    this.pose.target.set(0, this.targetY.update(ease, delta), 0);
    const flat = Math.cos(elevation) * radius;
    this.pose.position.set(Math.sin(azimuth) * flat, this.pose.target.y + Math.sin(elevation) * radius, Math.cos(azimuth) * flat);
    this.pose.shiftX = this.shiftX.update(ease, delta);
    this.pose.shiftY = this.shiftY.update(ease, delta);
    return this.pose;
  }
}
