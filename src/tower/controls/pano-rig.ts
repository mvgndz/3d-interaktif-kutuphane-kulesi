import { MathUtils } from "three";
import type { Room } from "../scene/interior/plan";
import type { DragHandler } from "./drag-input";
import { createPose, type CameraPose } from "./pose";

/** Dikey bakış sınırı (derece). */
export const PANO_PITCH = { down: -24, up: 35 };
const FOV = { wide: 62, near: 42, far: 74 };
/** Bırakınca hızın sönme süresi (sn). */
const INERTIA = 0.55;

/** Oda ortasında duran göz: sınırsız yatay dönüş, güvenli dikey açı, bırakınca süzülerek durur. */
export class PanoRig implements DragHandler {
  /** Pusula açısı (derece, 0 kuzey, saat yönünde). */
  heading = 0;
  pitch = -4;
  private fov = FOV.wide;
  private fovGoal = FOV.wide;
  private readonly speed = { heading: 0, pitch: 0 };
  private readonly pending = { heading: 0, pitch: 0 };
  private readonly pose = createPose();
  reducedMotion = false;

  settle(room: Room) {
    const { x, y, z } = room.cameraPose360;
    this.pose.position.set(x, y, z);
    this.heading = room.defaultHeadingDeg;
    this.pitch = -4;
    this.fov = FOV.wide;
    this.fovGoal = FOV.wide;
    for (const store of [this.speed, this.pending]) { store.heading = 0; store.pitch = 0; }
  }

  drag(dx: number, dy: number, isTouch: boolean) {
    const reach = isTouch ? 150 : 110;
    this.pending.heading -= dx * reach;
    this.pending.pitch += dy * reach * 0.5;
  }

  zoom(factor: number) {
    this.fovGoal = MathUtils.clamp(this.fovGoal * factor, FOV.near, FOV.far);
  }

  /** Klavye ve düğmeler için: hız vererek döndürür. */
  nudge(heading: number, pitch = 0) {
    if (this.reducedMotion) {
      this.pending.heading += heading;
      this.pending.pitch += pitch;
      return;
    }
    this.speed.heading += (heading / INERTIA) * 1;
    this.speed.pitch += pitch / INERTIA;
  }

  get view() {
    return { heading: MathUtils.euclideanModulo(this.heading, 360), fov: this.fov };
  }

  update(delta: number, isPressed: boolean): CameraPose {
    const moved = this.pending.heading !== 0 || this.pending.pitch !== 0;
    if (moved || isPressed) {
      this.heading += this.pending.heading;
      this.pitch += this.pending.pitch;
      if (delta > 0 && !this.reducedMotion) {
        const blend = 1 - Math.exp(-delta * 18);
        this.speed.heading += (this.pending.heading / delta - this.speed.heading) * blend;
        this.speed.pitch += (this.pending.pitch / delta - this.speed.pitch) * blend;
      }
      this.pending.heading = 0;
      this.pending.pitch = 0;
    } else {
      const fade = Math.exp(-delta / INERTIA);
      // Üstel sönen hızın bu karede aldığı yol.
      this.heading += this.speed.heading * INERTIA * (1 - fade);
      this.pitch += this.speed.pitch * INERTIA * (1 - fade);
      this.speed.heading *= fade;
      this.speed.pitch *= fade;
    }
    this.pitch = MathUtils.clamp(this.pitch, PANO_PITCH.down, PANO_PITCH.up);
    this.fov += (this.fovGoal - this.fov) * (this.reducedMotion ? 1 : 1 - Math.exp(-delta * 8));
    return this.write(this.pose);
  }

  private write(pose: CameraPose): CameraPose {
    const [heading, pitch] = [MathUtils.degToRad(this.heading), MathUtils.degToRad(this.pitch)];
    pose.target.set(Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), -Math.cos(heading) * Math.cos(pitch)).multiplyScalar(5).add(pose.position);
    pose.fov = this.fov;
    return pose;
  }
}
