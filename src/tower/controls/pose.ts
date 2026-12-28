import { MathUtils, Vector3, type PerspectiveCamera } from "three";

/** Arayüzün kapladığı kenar payları (ekran oranı). Sahne kalan boşluğun ortasına oturur. */
export type ViewInsets = { top: number; right: number; bottom: number; left: number };

/** Kameranın bir andaki hâli. Yörünge, uçuş ve iç bakış aynı biçimi üretir; geçişte sıçrama olmaz. */
export type CameraPose = { position: Vector3; target: Vector3; fov: number; shiftX: number; shiftY: number };

export const createPose = (): CameraPose => ({ position: new Vector3(), target: new Vector3(), fov: 35, shiftX: 0, shiftY: 0 });

export function copyPose(from: CameraPose, to: CameraPose): CameraPose {
  to.position.copy(from.position);
  to.target.copy(from.target);
  to.fov = from.fov;
  to.shiftX = from.shiftX;
  to.shiftY = from.shiftY;
  return to;
}

export function applyPose(camera: PerspectiveCamera, pose: CameraPose, width: number, height: number) {
  camera.position.copy(pose.position);
  camera.fov = pose.fov;
  // Uzaktayken derinlik hassasiyeti, cam ve mobilya yakınındayken kırpılmama önceliklidir.
  const radius = Math.hypot(pose.position.x, pose.position.z);
  camera.near = MathUtils.clamp((radius - 10.5) * 0.14, 0.06, 1);
  camera.lookAt(pose.target);
  camera.setViewOffset(width, height, pose.shiftX * width, pose.shiftY * height, width, height);
}
