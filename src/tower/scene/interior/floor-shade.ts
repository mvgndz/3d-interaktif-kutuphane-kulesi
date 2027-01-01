import type { Texture } from "three";
import { plainTexture } from "../textures/paint";
import type { Collider } from "./colliders";
import type { FloorPlan } from "./plan";

const SIZE = 640;
/** Dokunun kapladığı kare (m); gölgelendiricideki 22.0 ile aynıdır. */
const SPAN = 22;
const toPixel = (metres: number) => (metres / SPAN) * SIZE;

/**
 * Zeminin pişmiş ışığı. Kırmızı kanal mobilyaların temas gölgesi, yeşil kanal lambaların zemine düşen havuzudur.
 * Gölgeler çarpışma listesinden boyanır; mobilya taşınırsa gölgesi de taşınır.
 */
export function createFloorShade({ wall, frame, colliders, furniture, hotspots }: FloorPlan): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "rgb(255 0 0)";
  context.fillRect(0, 0, SIZE, SIZE);
  context.translate(SIZE / 2, SIZE / 2);

  context.globalCompositeOperation = "multiply";
  context.lineCap = "round";
  const paint = (collider: Collider) => {
    const [x, y] = [toPixel(collider.x), toPixel(collider.z)];
    context.beginPath();
    if (collider.shape === "circle") {
      context.arc(x, y, toPixel(collider.radius * 0.92), 0, Math.PI * 2);
      context.fill();
    } else if (collider.shape === "box") {
      context.save();
      context.translate(x, y);
      context.rotate(-collider.rotation);
      context.fillRect(-toPixel(collider.halfWidth), -toPixel(collider.halfDepth), toPixel(collider.halfWidth) * 2, toPixel(collider.halfDepth) * 2);
      context.restore();
    } else {
      context.lineWidth = toPixel(collider.outer - collider.inner) * 0.92;
      context.arc(x, y, toPixel((collider.inner + collider.outer) / 2), collider.from, collider.to);
      context.stroke();
    }
  };
  // Geniş ve yumuşak, ardından dar ve koyu: gerçek temas gölgesindeki iki bölge.
  for (const [blur, strength] of [[0.75, 176], [0.24, 150]] as const) {
    context.shadowBlur = toPixel(blur) * 1.6;
    context.fillStyle = `rgb(${strength} 255 255)`;
    context.strokeStyle = context.fillStyle;
    context.shadowColor = context.fillStyle;
    colliders.forEach(paint);
    context.beginPath();
    context.arc(0, 0, toPixel(frame.inner - 0.06), 0, Math.PI * 2);
    context.fill();
  }
  context.shadowBlur = 0;

  context.globalCompositeOperation = "lighter";
  const pool = (x: number, z: number, radius: number, strength: number) => {
    const [px, py] = [toPixel(x), toPixel(z)];
    const gradient = context.createRadialGradient(px, py, 0, px, py, toPixel(radius));
    gradient.addColorStop(0, `rgb(0 ${strength} 0)`);
    gradient.addColorStop(0.45, `rgb(0 ${Math.round(strength * 0.42)} 0)`);
    gradient.addColorStop(1, "rgb(0 0 0)");
    context.fillStyle = gradient;
    context.fillRect(px - toPixel(radius), py - toPixel(radius), toPixel(radius) * 2, toPixel(radius) * 2);
  };
  furniture.pedestals.forEach(({ x, z }) => pool(x, z, 1.15, 150));
  furniture.lamps.forEach(({ x, z }) => pool(x, z, 1.5, 130));
  for (const { stand } of hotspots.filter(({ id }) => id === "tema")) pool(stand.x, stand.z, 1.5, 85);
  pool(furniture.parcels.x, furniture.parcels.z, 1.1, 95);
  // Oniks panonun parkeye vuran kehribar ışığı.
  for (const share of [0.2, 0.5, 0.8]) {
    const theta = wall.onyx.from + (wall.onyx.to - wall.onyx.from) * share;
    pool(Math.cos(theta) * (frame.inner + 0.35), Math.sin(theta) * (frame.inner + 0.35), 1.25, 70);
  }
  const bar = furniture.bar;
  for (const share of [0.16, 0.5, 0.84]) {
    const theta = bar.from + (bar.to - bar.from) * share;
    pool(Math.cos(theta) * (bar.outer + 0.2), Math.sin(theta) * (bar.outer + 0.2), 1, 105);
  }

  const texture = plainTexture(canvas, false);
  texture.flipY = false;
  return texture;
}
