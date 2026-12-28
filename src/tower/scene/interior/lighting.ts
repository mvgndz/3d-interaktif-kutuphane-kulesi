import { Vector3, Vector4, type IUniform, type Texture } from "three";
import { SWITCH, SWITCH_COUNT } from "./kit";
import type { FloorPlan } from "./plan";

/** Gerçek three.js ışığı eklenmez: ışık sayısı değişince bütün gölgelendiriciler yeniden derlenir ve uçuş takılırdı. */
export const LAMP_COUNT = 7;

export type RoomUniforms = {
  uLampPosition: IUniform<Vector4[]>;
  uLampColor: IUniform<Vector3[]>;
  uSwitch: IUniform<Float32Array>;
  /** x: döşeme kotu, y: net yükseklik, z: çekirdek yarıçapı, w: rafın ön yüzü. */
  uRoom: IUniform<Vector4>;
  uWarm: IUniform<Vector3>;
  uShade: IUniform<Texture | null>;
  uDissolve: IUniform<number>;
};

type Lamp = { x: number; y: number; z: number; reach: number; power: number; group: number };

function lampsOf({ frame, design, furniture, waypoints }: FloorPlan): Lamp[] {
  const { fire, bar, daybed } = furniture;
  const gallery = frame.at((120 * Math.PI) / 180, (frame.inner + frame.tip) / 2);
  const loggiaAngle = (daybed.from + daybed.to) / 2;
  const loggia = { x: Math.cos(loggiaAngle) * (daybed.radius - 1), z: Math.sin(loggiaAngle) * (daybed.radius - 1) };
  const shelves = waypoints.find((point) => point.id === "kitaplik")!.position;
  const lift = frame.at((302 * Math.PI) / 180, frame.inner + 1.5);
  const barAngle = (bar.from + bar.to) / 2;
  const high = design.isLobby ? 1.25 : 1;
  return [
    { x: fire.x, y: frame.y + 0.75, z: fire.z, reach: 7, power: 9, group: SWITCH.fixed },
    { x: fire.x, y: frame.y + 4.7, z: fire.z, reach: 13, power: 62 * high, group: SWITCH.salon },
    { x: gallery.x, y: frame.y + 4.4, z: gallery.z, reach: 12, power: 60 * high, group: SWITCH.gallery },
    { x: loggia.x, y: frame.y + 3.3, z: loggia.z, reach: 10, power: 30, group: SWITCH.loggia },
    { x: Math.cos(barAngle) * (bar.outer + 0.15), y: frame.y + 2.05, z: Math.sin(barAngle) * (bar.outer + 0.15), reach: 7, power: 11, group: SWITCH.bar },
    { x: shelves.x, y: frame.y + 4.2, z: shelves.z, reach: 11, power: 38 * high, group: SWITCH.shelves },
    { x: lift.x, y: frame.y + 2.85, z: lift.z, reach: 6, power: 11, group: SWITCH.fixed },
  ];
}

export function createRoomLighting(plan: FloorPlan) {
  const lamps = lampsOf(plan);
  const [r, g, b] = plan.design.light;
  const warm = new Vector3(r, g, b);
  const uniforms: RoomUniforms = {
    uLampPosition: { value: lamps.map(({ x, y, z, reach }) => new Vector4(x, y, z, reach)) },
    uLampColor: { value: lamps.map(() => new Vector3()) },
    uSwitch: { value: new Float32Array(SWITCH_COUNT).fill(1) },
    uRoom: { value: new Vector4(plan.frame.y, plan.frame.height, plan.frame.core, plan.frame.inner - 0.05) },
    uWarm: { value: warm },
    uShade: { value: null },
    uDissolve: { value: 0 },
  };
  return {
    uniforms,
    /** Şömine yavaş ve hızlı iki salınımla nefes alır; öteki lambalar sabittir. */
    update(time: number) {
      const flicker = 0.86 + 0.1 * Math.sin(time * 7.3) * Math.sin(time * 3.1 + 1.7) + 0.06 * Math.sin(time * 17.9 + 0.6);
      lamps.forEach(({ power, group }, index) => {
        const level = power * uniforms.uSwitch.value[group]! * (index === 0 ? flicker : 1);
        const color = uniforms.uLampColor.value[index]!;
        if (index === 0) color.set(1, 0.5, 0.2).multiplyScalar(level);
        else color.copy(warm).multiplyScalar(level);
      });
    },
  };
}
export type RoomLighting = ReturnType<typeof createRoomLighting>;
