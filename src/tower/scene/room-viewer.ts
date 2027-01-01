import { LinearFilter, Mesh, MeshBasicMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, type Group } from "three";
import { PanoRig } from "../controls/pano-rig";
import type { CameraPose } from "../controls/pose";
import type { Room } from "./interior/plan";

const POINTS = ["K", "KD", "D", "GD", "G", "GB", "B", "KB"] as const;
export const compassPoint = (heading: number) => POINTS[Math.round((((heading % 360) + 360) % 360) / 45) % 8]!;

/** Eşdikdörtgen görselin küresi. Eksi ölçek yüzeyi içe çevirir, görsel içeriden düz okunur; ortası kuzeydir (-Z). */
export const createPanoramaGeometry = () => new SphereGeometry(3, 64, 32).scale(-1, 1, 1).rotateY(-Math.PI / 2);

/**
 * 360° oda görünümü. Aynı tuvalde, odanın kendi noktasından canlı çizer; odanın yerel bir panorama görseli
 * varsa onu küreye kaplar. İkinci bir WebGL bağlamı açılmaz.
 */
export class RoomViewer {
  readonly rig = new PanoRig();
  active: { level: number; room: Room } | null = null;
  private compass: HTMLElement | null = null;
  private sphere: Mesh<SphereGeometry, MeshBasicMaterial> | null = null;
  private shown = "";

  constructor(private readonly parent: Group) {}

  setCompass(element: HTMLElement | null) {
    this.compass = element;
    this.shown = "";
  }

  open(level: number, room: Room) {
    this.close();
    this.active = { level, room };
    this.rig.settle(room);
    if (room.panoramaUrl) this.load(room.panoramaUrl);
  }

  private load(url: string) {
    const material = new MeshBasicMaterial({ depthTest: false, depthWrite: false, transparent: true, opacity: 0, toneMapped: false });
    const sphere = new Mesh(createPanoramaGeometry(), material);
    sphere.renderOrder = 100;
    sphere.frustumCulled = false;
    this.sphere = sphere;
    this.parent.add(sphere);
    new TextureLoader().load(url, (texture) => {
      texture.colorSpace = SRGBColorSpace;
      texture.minFilter = LinearFilter;
      texture.generateMipmaps = false;
      if (this.sphere !== sphere) return texture.dispose();
      material.map = texture;
      material.opacity = 1;
      material.needsUpdate = true;
    });
  }

  close() {
    this.active = null;
    if (!this.sphere) return;
    this.sphere.removeFromParent();
    this.sphere.geometry.dispose();
    this.sphere.material.map?.dispose();
    this.sphere.material.dispose();
    this.sphere = null;
  }

  update(delta: number, isPressed: boolean): CameraPose {
    const pose = this.rig.update(delta, isPressed);
    this.sphere?.position.copy(pose.position);
    const { heading, fov } = this.rig.view;
    const text = `${Math.round(heading) % 360}°`;
    if (this.compass) {
      this.compass.style.setProperty("--yon", `${heading.toFixed(1)}deg`);
      this.compass.style.setProperty("--aci", fov.toFixed(1));
      if (text !== this.shown) {
        this.shown = text;
        this.compass.dataset.derece = text;
        const [degrees, point] = this.compass.querySelectorAll("[data-pusula]");
        if (degrees) degrees.textContent = text;
        if (point) point.textContent = compassPoint(heading);
      }
    }
    return pose;
  }
}
