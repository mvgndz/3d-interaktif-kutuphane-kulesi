import { MathUtils } from "three";
import type { DragHandler } from "../controls/drag-input";
import { interiorFov } from "../controls/look-rig";
import { createPose, type CameraPose, type ViewInsets } from "../controls/pose";
import { Damped } from "../controls/smooth-damp";
import type { Collider, Point } from "../scene/interior/colliders";
import { EYE_HEIGHT, surfaceAt, type FloorPlan, type SurfaceType } from "../scene/interior/plan";
import { move, resolve } from "./collision";
import { findPath, type WalkGrid } from "./grid";

export const WALK = { speed: 1.9, run: 3.4, /** Bir adımın boyu (m). */ stride: 0.72, bob: 0.018, response: 9 };
const PITCH_LIMIT = { down: -1.05, up: 1.1 };
const TAU = Math.PI * 2;
const turnTo = (from: number, to: number) => MathUtils.euclideanModulo(to - from + Math.PI, TAU) - Math.PI;

/** `forward` ileri 1, `side` sağa 1. */
export type WalkInput = { forward: number; side: number; isRunning: boolean };
type Goal = { points: Point[]; gaze: { x: number; y: number; z: number } | null; onArrive?: () => void };

/** Birinci şahıs yürüyüş: klavye, joystick veya tıklanan yere giden yol aynı bedeni yürütür. */
export class WalkRig implements DragHandler {
  readonly input: WalkInput = { forward: 0, side: 0, isRunning: false };
  /** Yeri değişen engeller (kayar merdiven). */
  obstacles: () => readonly Collider[] = () => [];
  onStep: ((surface: SurfaceType, isRunning: boolean) => void) | null = null;
  reducedMotion = false;
  private plan: FloorPlan | null = null;
  private at: Point = { x: 0, z: 0 };
  private readonly velocity = { x: 0, z: 0 };
  private readonly yaw = new Damped(0);
  private readonly pitch = new Damped(0);
  private readonly shiftX = new Damped(0);
  private readonly shiftY = new Damped(0);
  private readonly pose = createPose();
  private fov = 58;
  private height = 0;
  private travelled = 0;
  private bobbing = 0;
  private goal: Goal | null = null;

  setViewport(width: number, height: number, insets: ViewInsets) {
    this.fov = interiorFov(width, height);
    this.shiftX.goal = (insets.right - insets.left) / 2;
    this.shiftY.goal = (insets.bottom - insets.top) / 2;
  }

  /** Kamerayı bulunduğu yerden devralır; göz yavaşça yürüme boyuna iner. */
  start(plan: FloorPlan, { position, target }: CameraPose) {
    this.plan = plan;
    this.at = resolve(plan, this.obstacles(), position);
    this.height = position.y - plan.frame.y;
    const [dx, dy, dz] = [target.x - position.x, target.y - position.y, target.z - position.z];
    this.yaw.goal = Math.atan2(dx, dz);
    this.pitch.goal = MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, dz)), PITCH_LIMIT.down, PITCH_LIMIT.up);
    for (const value of [this.yaw, this.pitch, this.shiftX, this.shiftY]) value.update(0, 0);
    this.velocity.x = 0;
    this.velocity.z = 0;
    this.bobbing = 0;
    this.goal = null;
  }

  drag(dx: number, dy: number, isTouch: boolean) {
    const speed = isTouch ? 2.9 : 2.2;
    this.yaw.goal += dx * speed;
    this.pitch.goal = MathUtils.clamp(this.pitch.goal + dy * speed * 0.62, PITCH_LIMIT.down, PITCH_LIMIT.up);
    if (this.goal) this.goal.gaze = null;
  }

  /** Yürürken tekerlek ileri veya geri birkaç adım attırmaz; yakınlaşma da yoktur. */
  zoom() {}

  /** Yol bulunursa oraya yürür; varınca istenen yere bakar. */
  walkTo(grid: WalkGrid, target: Point, gaze: Goal["gaze"] = null, onArrive?: () => void): boolean {
    const points = findPath(grid, this.at, target);
    if (points.length === 0) return false;
    this.goal = { points, gaze, onArrive };
    return true;
  }

  get position(): Readonly<Point> {
    return this.at;
  }

  get heading() {
    return this.yaw.value;
  }

  get destination(): Point | null {
    return this.goal?.points.at(-1) ?? null;
  }

  private follow(): { x: number; z: number } {
    const goal = this.goal!;
    const next = goal.points[0];
    if (!next) return this.settleGaze(goal);
    const [dx, dz] = [next.x - this.at.x, next.z - this.at.z];
    const distance = Math.hypot(dx, dz);
    if (distance < (goal.points.length > 1 ? 0.22 : 0.08)) {
      goal.points.shift();
      return goal.points.length > 0 ? this.follow() : this.settleGaze(goal);
    }
    this.yaw.goal = this.yaw.value + turnTo(this.yaw.value, Math.atan2(dx, dz)) * 0.55;
    if (goal.gaze) this.pitch.goal *= 0.94;
    // Son yarım metrede yavaşlar.
    const pace = goal.points.length === 1 ? Math.min(1, 0.25 + distance / 0.6) : 1;
    return { x: (dx / distance) * pace, z: (dz / distance) * pace };
  }

  private settleGaze(goal: Goal): { x: number; z: number } {
    if (goal.gaze) {
      const [dx, dy, dz] = [goal.gaze.x - this.at.x, goal.gaze.y - this.plan!.frame.y - EYE_HEIGHT, goal.gaze.z - this.at.z];
      this.yaw.goal = this.yaw.value + turnTo(this.yaw.value, Math.atan2(dx, dz));
      this.pitch.goal = MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, dz)), PITCH_LIMIT.down, PITCH_LIMIT.up);
    }
    this.goal = null;
    goal.onArrive?.();
    return { x: 0, z: 0 };
  }

  update(delta: number): CameraPose {
    const plan = this.plan!;
    const { forward, side, isRunning } = this.input;
    const push = Math.hypot(forward, side);
    let wish = { x: 0, z: 0 };
    if (push > 0.05) {
      this.goal = null;
      const [sin, cos] = [Math.sin(this.yaw.value), Math.cos(this.yaw.value)];
      const scale = 1 / Math.max(1, push);
      wish = { x: (sin * forward - cos * side) * scale, z: (cos * forward + sin * side) * scale };
    } else if (this.goal) wish = this.follow();

    const top = isRunning ? WALK.run : WALK.speed;
    const blend = this.reducedMotion ? 1 : 1 - Math.exp(-delta * WALK.response);
    this.velocity.x += (wish.x * top - this.velocity.x) * blend;
    this.velocity.z += (wish.z * top - this.velocity.z) * blend;
    const before = this.at;
    this.at = move(plan, this.obstacles(), before, this.velocity.x * delta, this.velocity.z * delta);
    const walked = Math.hypot(this.at.x - before.x, this.at.z - before.z);
    const speed = delta > 0 ? walked / delta : 0;
    // Yol bir engele takılırsa okur yerinde saymaz.
    if (this.goal && push <= 0.05 && speed < 0.04 && Math.hypot(this.velocity.x, this.velocity.z) > WALK.speed * 0.6) this.goal = null;

    const stride = isRunning ? WALK.stride * 1.35 : WALK.stride;
    const step = Math.floor(this.travelled);
    this.travelled += walked / stride;
    if (Math.floor(this.travelled) !== step && speed > 0.4) this.onStep?.(surfaceAt(plan, this.at), isRunning);
    this.bobbing += (Math.min(1, speed / WALK.speed) - this.bobbing) * (1 - Math.exp(-delta * 6));
    this.height += (EYE_HEIGHT - this.height) * (this.reducedMotion ? 1 : 1 - Math.exp(-delta * 3.2));
    const bob = this.reducedMotion ? 0 : Math.cos(this.travelled * TAU) * -WALK.bob * this.bobbing;

    const ease = this.reducedMotion ? 0 : 0.16;
    const [yaw, pitch] = [this.yaw.update(this.goal ? ease * 2.2 : ease, delta), this.pitch.update(ease, delta)];
    this.pose.position.set(this.at.x, plan.frame.y + this.height + bob, this.at.z);
    this.pose.target.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(5).add(this.pose.position);
    this.pose.fov = this.fov;
    this.pose.shiftX = this.shiftX.update(ease * 1.6, delta);
    this.pose.shiftY = this.shiftY.update(ease * 1.6, delta);
    return this.pose;
  }
}
