import { MathUtils } from "three";
import { FLOOR_HEIGHT, type TowerProfile } from "../scene/tower/profile";
import type { DragHandler } from "./drag-input";
import { createPose, type CameraPose, type ViewInsets } from "./pose";
import { Damped } from "./smooth-damp";

const IDLE_SECONDS = 10;
const CLOSEST = 35;
const FARTHEST = 150;
const HOME = { azimuth: 0.36, elevation: -0.035 };
/** Dikey ekranda kamera uzaklaşır; ön sıradaki çatıların üstünden bakmak için yükselir. */
const PORTRAIT_ELEVATION = 0.15;
const FLOOR_ELEVATION = 0.075;
/** Kata yaklaşırken cam giriş yerinin biraz yanında durulur. */
const FOCUS_OFFSET = 0.3;
const TAU = Math.PI * 2;

/**
 * Kuleyi çevreleyen kamera. Yere girmez, kulenin veya komşu çatıların içinden geçmez;
 * dokunulmadan on saniye geçince kendi kendine çok yavaş döner.
 */
export class OrbitRig implements DragHandler {
  private readonly azimuth = new Damped(HOME.azimuth - 0.55);
  private readonly elevation = new Damped(0.1);
  private readonly radius = new Damped(140);
  private readonly targetY: Damped;
  private readonly shiftX = new Damped(0);
  private readonly shiftY = new Damped(0);
  private readonly pose = createPose();
  private readonly homeY: number;
  private size = { width: 1, height: 1 };
  private insets: ViewInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  private zoomLevel = 1;
  private idle = 0;
  private drift = 0;
  private clock = 0;
  /** Açılış ve kat geçişlerinde uzun, sürüklemede kısa sönüm. */
  private ease = 1.5;
  private focus: { level: number; azimuth: number } | null = null;
  private isPortrait = false;
  reducedMotion = false;

  constructor(private readonly profile: TowerProfile) {
    this.homeY = profile.topY * 0.42;
    this.targetY = new Damped(this.homeY + 3);
    this.targetY.goal = this.homeY;
    this.azimuth.goal = HOME.azimuth;
    this.elevation.goal = HOME.elevation;
  }

  private get homeElevation() {
    return this.isPortrait ? PORTRAIT_ELEVATION : HOME.elevation;
  }

  setViewport(width: number, height: number, insets: ViewInsets) {
    this.size = { width, height };
    this.insets = insets;
    const isPortrait = width / height < 0.8;
    // Dikey ekranda görüş açısı genişler; kule küçülmeden sığar.
    this.pose.fov = isPortrait ? 46 : 35;
    if (isPortrait !== this.isPortrait) {
      this.isPortrait = isPortrait;
      if (this.focus === null) this.elevation.goal = this.homeElevation;
    }
    this.applyGoals();
  }

  /** `portalTheta`: katın cam giriş yönü (dünya açısı). Kamera oraya en kısa yoldan döner. */
  setFocus(level: number | null, portalTheta = 0) {
    if (level === (this.focus?.level ?? null)) return;
    this.zoomLevel = 1;
    this.ease = 1.15;
    this.idle = 0;
    this.focus = level === null ? null : { level, azimuth: Math.PI / 2 - portalTheta };
    this.elevation.goal = level === null ? this.homeElevation : FLOOR_ELEVATION;
    if (this.focus) this.azimuth.goal = this.nearest(this.focus.azimuth + FOCUS_OFFSET);
    this.applyGoals();
  }

  private nearest(azimuth: number) {
    const turn = MathUtils.euclideanModulo(azimuth - this.azimuth.goal + Math.PI, TAU) - Math.PI;
    return this.azimuth.goal + turn;
  }

  private applyGoals() {
    const { width, height } = this.size;
    const { top, right, bottom, left } = this.insets;
    const free = { height: Math.max(0.3, 1 - top - bottom), width: Math.max(0.3, 1 - left - right) };
    const span = 2 * Math.tan(MathUtils.degToRad(this.pose.fov) / 2);
    const needed = this.focus ? { height: FLOOR_HEIGHT * 2.1, width: 23 } : { height: this.profile.topY * 1.3, width: 25 };
    const fit = Math.max(needed.height / (span * free.height), needed.width / (span * (width / height) * free.width)) + (this.focus ? 9 : 0);
    this.radius.goal = MathUtils.clamp(fit * this.zoomLevel, CLOSEST, FARTHEST);
    this.targetY.goal = this.focus ? this.profile.floorY(this.focus.level) + FLOOR_HEIGHT * 0.46 : this.homeY;
    this.shiftX.goal = (right - left) / 2;
    this.shiftY.goal = (bottom - top) / 2;
  }

  /**
   * İçeriden dönüşte uçuşun varacağı pozu kurar: hedefler anında yerleşir, uçuş tam bu poza iner
   * ve yörünge kaldığı yerden sürer.
   */
  settleOutside(azimuth: number): CameraPose {
    this.focus = null;
    this.zoomLevel = 1;
    this.drift = 0;
    this.idle = 0;
    this.azimuth.goal = azimuth;
    this.elevation.goal = this.homeElevation;
    this.applyGoals();
    this.snap();
    return this.update(0, false);
  }

  /** Bütün değerleri hedeflerine oturtur; animasyon oynamaz. */
  snap() {
    for (const value of [this.azimuth, this.elevation, this.radius, this.targetY, this.shiftX, this.shiftY]) value.update(0, 0);
  }

  private touch() {
    this.idle = 0;
    this.ease = 0.34;
  }

  drag(dx: number, dy: number, isTouch: boolean) {
    this.touch();
    this.azimuth.goal -= dx * (isTouch ? 3.4 : 4.2);
    this.elevation.goal = MathUtils.clamp(this.elevation.goal + dy * 1.1, -0.2, 0.62);
  }

  zoom(factor: number) {
    this.touch();
    this.zoomLevel = MathUtils.clamp(this.zoomLevel * factor, 0.45, 1.45);
    this.applyGoals();
  }

  /** Kamera uzaktayken komşu çatıların, yakındayken yalnızca zeminin üstünde kalır. */
  private lowestHeight(radius: number) {
    return 2.6 + MathUtils.smoothstep(radius, 44, 66) * 11.5 + Math.max(0, radius - 95) * 0.17;
  }

  update(delta: number, isPressed: boolean): CameraPose {
    this.clock += delta;
    this.idle = isPressed ? 0 : this.idle + delta;
    const wantsDrift = this.idle > IDLE_SECONDS && !this.reducedMotion && this.focus === null;
    this.drift += ((wantsDrift ? 1 : 0) - this.drift) * (1 - Math.exp(-delta * 0.7));
    this.azimuth.goal += this.drift * delta * 0.026;
    if (Math.abs(this.azimuth.goal) > TAU * 4) {
      const turns = Math.trunc(this.azimuth.goal / TAU) * TAU;
      this.azimuth.goal -= turns;
      this.azimuth.value -= turns;
    }

    const ease = this.reducedMotion ? 0 : this.ease;
    const azimuth = this.azimuth.update(ease, delta);
    const elevation = this.elevation.update(ease, delta) + Math.sin(this.clock * 0.21) * 0.008 * this.drift;
    const radius = this.radius.update(ease, delta) * (1 + Math.sin(this.clock * 0.27) * 0.012 * this.drift);
    this.pose.target.set(0, this.targetY.update(ease, delta), 0);
    const flat = Math.cos(elevation) * radius;
    this.pose.position.set(Math.sin(azimuth) * flat, Math.max(this.pose.target.y + Math.sin(elevation) * radius, this.lowestHeight(flat)), Math.cos(azimuth) * flat);
    this.pose.shiftX = this.shiftX.update(ease, delta);
    this.pose.shiftY = this.shiftY.update(ease, delta);
    return this.pose;
  }
}
