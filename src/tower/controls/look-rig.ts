import { MathUtils, Vector3 } from "three";
import type { DragHandler } from "./drag-input";
import { createPose, type CameraPose, type ViewInsets } from "./pose";
import { Damped } from "./smooth-damp";

/** Tam tura yakın: asansör köşesi dâhil her yer görünür, ama kamera sarmal çizmez. */
const YAW_LIMIT = 2.9;
const PITCH_LIMIT = { down: -0.62, up: 0.72 };
/** Dar ve dik ekranda yatay görüş daralmasın diye dikey açı genişler. */
export const interiorFov = (width: number, height: number) => MathUtils.lerp(FOV.wide, FOV.tall, MathUtils.smoothstep(height / width, 0.9, 1.7));
const FOV = { wide: 58, tall: 74 };

type View = { position: { x: number; y: number; z: number }; target: { x: number; y: number; z: number }; /** Verilirse iç mekân açısının yerini alır. */ fov?: number };

/** Bir bakış noktasında duran göz: sınırlı döner, hafifçe yakınlaşır, duvarın içine giremez. */
export class LookRig implements DragHandler {
  private readonly yaw = new Damped(0);
  private readonly pitch = new Damped(0);
  private readonly closeness = new Damped(1);
  private readonly shiftX = new Damped(0);
  private readonly shiftY = new Damped(0);
  private readonly pose = createPose();
  private readonly base = { yaw: 0, pitch: 0 };
  private fov = FOV.wide;
  private ownFov: number | null = null;
  private clock = 0;
  reducedMotion = false;

  setViewport(width: number, height: number, insets: ViewInsets) {
    this.fov = interiorFov(width, height);
    this.shiftX.goal = (insets.right - insets.left) / 2;
    this.shiftY.goal = (insets.bottom - insets.top) / 2;
  }

  /** Bakış noktasının kendi pozu; uçuş buraya iner. */
  poseFor(view: View, out: CameraPose): CameraPose {
    out.position.set(view.position.x, view.position.y, view.position.z);
    out.target.set(view.target.x, view.target.y, view.target.z);
    out.fov = this.fovFor(view);
    out.shiftX = this.shiftX.goal;
    out.shiftY = this.shiftY.goal;
    return out;
  }

  private fovFor({ fov }: View) {
    return fov === undefined ? this.fov : fov * (this.fov / FOV.wide);
  }

  /** Uçuş bitince devralır: açı sapmaları sıfırdan başlar. */
  settle(view: View) {
    const { position, target } = view;
    const [dx, dy, dz] = [target.x - position.x, target.y - position.y, target.z - position.z];
    this.base.yaw = Math.atan2(dx, dz);
    this.base.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    this.pose.position.set(position.x, position.y, position.z);
    this.clock = 0;
    this.ownFov = view.fov ?? null;
    for (const value of [this.yaw, this.pitch]) value.goal = 0;
    this.closeness.goal = 1;
    for (const value of [this.yaw, this.pitch, this.closeness, this.shiftX, this.shiftY]) value.update(0, 0);
  }

  drag(dx: number, dy: number, isTouch: boolean) {
    const speed = isTouch ? 2.3 : 1.9;
    this.yaw.goal = MathUtils.clamp(this.yaw.goal + dx * speed, -YAW_LIMIT, YAW_LIMIT);
    this.pitch.goal = MathUtils.clamp(this.pitch.goal + dy * speed * 0.62, PITCH_LIMIT.down, PITCH_LIMIT.up);
  }

  zoom(factor: number) {
    this.closeness.goal = MathUtils.clamp(this.closeness.goal * factor, 0.62, 1.12);
  }

  update(delta: number): CameraPose {
    this.clock += delta;
    const ease = this.reducedMotion ? 0 : 0.26;
    // Nefes alır gibi, bir derecenin altında salınım.
    const sway = this.reducedMotion ? 0 : Math.min(1, this.clock / 4) * 0.006;
    const yaw = this.base.yaw + this.yaw.update(ease, delta) + Math.sin(this.clock * 0.31) * sway;
    const pitch = MathUtils.clamp(this.base.pitch + this.pitch.update(ease, delta) + Math.sin(this.clock * 0.23 + 1) * sway * 0.6, -1.3, 1.3);
    this.pose.fov = (this.ownFov === null ? this.fov : this.ownFov * (this.fov / FOV.wide)) * this.closeness.update(ease, delta);
    this.pose.target.copy(this.pose.position).add(new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(5));
    this.pose.shiftX = this.shiftX.update(ease || 0, delta);
    this.pose.shiftY = this.shiftY.update(ease || 0, delta);
    return this.pose;
  }
}
