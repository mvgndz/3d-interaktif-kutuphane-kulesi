import { Vector3, Vector4, type IUniform, type Texture } from "three";
import type { SceneUniforms } from "../shaders/common";
import { BAYS, type TowerProfile } from "../tower/profile";
import { SWITCH, SWITCH_COUNT } from "./kit";
import type { FloorPlan } from "./plan";

/** Gerçek three.js ışığı eklenmez: ışık sayısı değişince bütün gölgelendiriciler yeniden derlenir ve uçuş takılırdı. */
export const LAMP_COUNT = 9;

/**
 * İç mekânın bütün ışık ayarları. `height`: döşemeden yükseklik (m), `reach`: ışığın sıfırlandığı uzaklık (m),
 * `power`: şiddet. Zaman dilimi (gece, altın saat) eklenince yalnızca bu nesnenin karşılığı değişecektir.
 */
export const LIGHTING = {
  /** Tavanı yüksek lobide genel lambalar bu oranda güçlenir. */
  lobbyBoost: 1.25,
  /** Çatı köşkünün tavanı alçaktır; aynı lamba orada bu kadar kısılır. */
  roofBoost: 0.27,
  fire: { height: 0.75, reach: 7, power: 9, color: [1, 0.5, 0.2] },
  salon: { height: 4.7, reach: 13, power: 62 },
  gallery: { height: 4.4, reach: 12, power: 60 },
  loggia: { height: 3.3, reach: 10, power: 30 },
  bar: { height: 2.05, reach: 7, power: 11 },
  shelves: { height: 4.2, reach: 11, power: 38 },
  lift: { height: 2.85, reach: 6, power: 11 },
  nook: { height: 2.75, reach: 5, power: 15 },
  parcels: { height: 1.55, reach: 3.4, power: 2.6 },
  dome: { rim: { color: "#d08a38", level: 0.26 }, crown: { color: "#ffd796", level: 0.98 } },
  shaft: { color: "#ffd9a0", level: 0.075 },
} as const;

export type RoomUniforms = SceneUniforms & {
  uLampPosition: IUniform<Vector4[]>;
  uLampColor: IUniform<Vector3[]>;
  uSwitch: IUniform<Float32Array>;
  /** x: döşeme kotu, y: net yükseklik, z: çekirdek yarıçapı, w: rafın ön yüzü. */
  uRoom: IUniform<Vector4>;
  uWarm: IUniform<Vector3>;
  uShade: IUniform<Texture | null>;
  /** Gerçek kapakların doku dizisi ve sırt yazıları (bkz. books/). */
  uCovers: IUniform<Texture | null>;
  uTitles: IUniform<Texture | null>;
  /** Öne çekilen ve yerine dönen kitap: örnek sırası ve payı, iki kez. */
  uCoverPick: IUniform<Vector4>;
  uSpinePick: IUniform<Vector4>;
  uDissolve: IUniform<number>;
  uShadow: IUniform<Vector4>;
  uFacade: IUniform<Vector4>;
  /** Kat kesiti: açıklık 0-1, kesit düzlemi, çatının erimesi, kesit kapağının belirmesi (bkz. scene/cutaway.ts). */
  uOpen: IUniform<number>;
  uClipY: IUniform<number>;
  uRoofFade: IUniform<number>;
  uCapFade: IUniform<number>;
};

type Lamp = { x: number; y: number; z: number; reach: number; power: number; group: number };

function lampsOf({ frame, design, furniture, waypoints, hotspots }: FloorPlan): Lamp[] {
  const { fire, bar, daybed } = furniture;
  const gallery = frame.at((120 * Math.PI) / 180, (frame.inner + frame.tip) / 2);
  const loggiaAngle = (daybed.from + daybed.to) / 2;
  const loggia = { x: Math.cos(loggiaAngle) * (daybed.radius - 1), z: Math.sin(loggiaAngle) * (daybed.radius - 1) };
  const shelves = (waypoints.find((point) => point.id === "kitaplik") ?? waypoints[1]!).position;
  const lift = frame.at((302 * Math.PI) / 180, frame.inner + 1.5);
  const barAngle = (bar.from + bar.to) / 2;
  const high = design.isLobby ? LIGHTING.lobbyBoost : 1;
  const low = design.isRoof ? LIGHTING.roofBoost : 1;
  const nook = hotspots.find((spot) => spot.id === "tema")!;
  const lamp = (name: "fire" | "salon" | "gallery" | "loggia" | "bar" | "shelves" | "lift" | "nook" | "parcels", { x, z }: { x: number; z: number }, group: number, boost = 1): Lamp => {
    const { height, reach, power } = LIGHTING[name];
    return { x, y: frame.y + Math.min(height, frame.height - 0.3), z, reach, power: power * boost * (name === "fire" ? 1 : low), group };
  };
  return [
    lamp("fire", fire, SWITCH.fixed),
    lamp("salon", fire, SWITCH.salon, high),
    lamp("gallery", gallery, SWITCH.gallery, high),
    lamp("loggia", loggia, SWITCH.loggia),
    lamp("bar", { x: Math.cos(barAngle) * (bar.outer + 0.15), z: Math.sin(barAngle) * (bar.outer + 0.15) }, SWITCH.bar),
    lamp("shelves", shelves, SWITCH.shelves, high),
    lamp("lift", lift, SWITCH.fixed),
    lamp("nook", { x: (nook.position.x + nook.stand.x) / 2, z: (nook.position.z + nook.stand.z) / 2 }, SWITCH.gallery),
    lamp("parcels", { x: furniture.parcels.x * 0.96, z: furniture.parcels.z * 0.96 }, SWITCH.fixed),
  ];
}

export function createRoomLighting(plan: FloorPlan, scene: SceneUniforms, profile: TowerProfile) {
  const lamps = lampsOf(plan);
  const [r, g, b] = plan.design.light;
  const warm = new Vector3(r, g, b);
  const { frame, design, pavilion } = plan;
  // Cephe formülünün düz payı: kolun ucundaki yarıçap 1,108 katıdır.
  const facade = profile.radius(profile.lobeAngle(frame.y + 1.5), frame.y + 1.5) / 1.108;
  const uniforms: RoomUniforms = {
    ...scene,
    uLampPosition: { value: lamps.map(({ x, y, z, reach }) => new Vector4(x, y, z, reach)) },
    uLampColor: { value: lamps.map(() => new Vector3()) },
    uSwitch: { value: new Float32Array(SWITCH_COUNT).fill(1) },
    uRoom: { value: new Vector4(plan.frame.y, plan.frame.height, plan.frame.core, plan.frame.inner - 0.05) },
    uWarm: { value: warm },
    uShade: { value: null },
    uDissolve: { value: 0 },
    uShadow: { value: new Vector4(frame.inner - 0.06, frame.y + frame.height, pavilion ?? 40, frame.y + frame.height) },
    uFacade: { value: new Vector4(facade, profile.twist(frame.y + 1.5), (Math.PI * 2) / BAYS, design.isRoof ? 0 : 1) },
    uOpen: { value: 0 }, uClipY: { value: 1e4 }, uRoofFade: { value: 0 }, uCapFade: { value: 0 },
    uCovers: { value: null }, uTitles: { value: null }, uCoverPick: { value: new Vector4(-1, 0, -1, 0) }, uSpinePick: { value: new Vector4(-1, 0, -1, 0) },
  };
  return {
    uniforms,
    /** Şömine yavaş ve hızlı iki salınımla nefes alır; öteki lambalar sabittir. */
    update(time: number) {
      const flicker = 0.86 + 0.1 * Math.sin(time * 7.3) * Math.sin(time * 3.1 + 1.7) + 0.06 * Math.sin(time * 17.9 + 0.6);
      const share = scene.uLamp.value;
      lamps.forEach(({ power, group }, index) => {
        const level = power * uniforms.uSwitch.value[group]! * (index === 0 ? flicker : share);
        const color = uniforms.uLampColor.value[index]!;
        if (index === 0) color.set(...LIGHTING.fire.color).multiplyScalar(level);
        else color.copy(warm).multiplyScalar(level);
      });
    },
  };
}
export type RoomLighting = ReturnType<typeof createRoomLighting>;
