import { AdditiveBlending, CylinderGeometry, Mesh, ShaderMaterial, Vector3, type IUniform } from "three";
import { arcSolid } from "../scene/interior/build/solids";
import { LIGHTING, type RoomUniforms } from "../scene/interior/lighting";
import { SWITCH, type Kit } from "../scene/interior/kit";
import type { FloorPlan } from "../scene/interior/plan";
import { linear } from "../scene/palette";
import { OUTPUT_GLSL } from "../scene/shaders/common";

const TAU = Math.PI * 2;
const DOME = { radius: 2.12, drop: 1.02, /** Tavan çıtalarının altında biter. */ apex: 0.2 };
const STARS = 16;

/** Kubbenin iç yüzü; `share` 0 kasnakta, 1 tepede. */
const surface = ({ frame, furniture }: FloorPlan, theta: number, share: number, inset = 0) => {
  const angle = (share * Math.PI) / 2;
  const radius = Math.max(0.01, Math.cos(angle) * (DOME.radius - inset));
  const y = frame.y + frame.height - DOME.drop + Math.sin(angle) * (DOME.drop - DOME.apex - inset);
  return new Vector3(furniture.fire.x + Math.cos(theta) * radius, y, furniture.fire.z + Math.sin(theta) * radius);
};

/** Cihannüma: lobinin üstünde, birbirini kesen iki kaburga ailesinden doğan yıldız kafesli ışık kubbesi. */
export function addDome(kit: Kit, plan: FloorPlan) {
  const { frame, furniture } = plan;
  const { x, z } = furniture.fire;
  const y = frame.y + frame.height - DOME.drop;
  const [columns, rows] = [64, 10];
  const { rim, crown } = LIGHTING.dome;
  const [low, high] = [linear(rim.color, rim.level), linear(crown.color, crown.level)];
  for (let row = 0; row < rows; row += 1) {
    // Işık tepeden kasnağa doğru söner.
    kit.light.grid(columns, 1, (column, line, position, normal) => {
      position.copy(surface(plan, (column / columns) * TAU, (row + line) / rows));
      normal.set(0, -1, 0);
      return [0, 0];
    }, { kind: SWITCH.salon, color: low.clone().lerp(high, ((row + 0.5) / rows) ** 1.4) });
  }
  const steps = 7;
  const last = 0.8;
  const rib = (a: Vector3, b: Vector3, width: number) => {
    const along = b.clone().sub(a).normalize();
    const down = new Vector3(x, y - 1.2, z).sub(a.clone().add(b).multiplyScalar(0.5)).normalize();
    const side = along.clone().cross(down).normalize();
    const at = (point: Vector3, across: number, depth: number) => point.clone().addScaledVector(side, across * width).addScaledVector(down, depth);
    kit.wood.quad(at(a, -1, 0.05), at(b, -1, 0.05), at(b, 1, 0.05), at(a, 1, 0.05), down);
    for (const across of [-1, 1]) kit.wood.quad(at(a, across, 0), at(b, across, 0), at(b, across, 0.05), at(a, across, 0.05), side.clone().multiplyScalar(across));
  };
  for (const hand of [-1, 1]) for (let i = 0; i < STARS; i += 1) for (let step = 0; step < steps; step += 1) {
    const at = (s: number) => surface(plan, ((i + hand * s * 0.5) / STARS) * TAU, (s / steps) * last, 0.012);
    rib(at(step), at(step + 1), 0.021);
  }
  const ring = { x, z, from: 0, to: TAU };
  const eyeY = surface(plan, 0, last).y;
  const eyeRadius = Math.cos((last * Math.PI) / 2) * DOME.radius;
  arcSolid(kit.brass, { ...ring, y: eyeY - 0.07, radius: eyeRadius, width: 0.06, height: 0.07, corner: 0.012 }, {});
  arcSolid(kit.wood, { ...ring, y: y - 0.16, radius: DOME.radius + 0.1, width: 0.24, height: DOME.drop + 0.16, corner: 0.03 }, {});
  arcSolid(kit.brass, { ...ring, y: y - 0.185, radius: DOME.radius + 0.1, width: 0.17, height: 0.03, corner: 0.008 }, {});
}

/** Kubbeden inen yumuşak huzme: derinliğe yazmaz, parlama eşiğinin çok altında kalır. */
export function createLightShaft({ frame, furniture }: FloorPlan, { uDissolve, uSwitch }: RoomUniforms): Mesh {
  const height = frame.height - DOME.drop - 0.5;
  const geometry = new CylinderGeometry(DOME.radius * 0.72, DOME.radius * 1.12, height, 40, 1, true);
  const strength: IUniform<number> = { value: LIGHTING.shaft.level };
  const material = new ShaderMaterial({
    uniforms: { uDissolve, uSwitch, uStrength: strength, uColor: { value: new Vector3(...linear(LIGHTING.shaft.color, 1).toArray()) } },
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying float vFacing; varying float vRise;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vFacing = abs(dot(normalize(normalMatrix * normal), normalize(-view.xyz)));
        vRise = uv.y;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDissolve; uniform float uStrength; uniform float uSwitch[6]; uniform vec3 uColor;
      varying float vFacing; varying float vRise;
      void main() {
        float soft = vFacing * vFacing * vRise * vRise;
        gl_FragColor = vec4(uColor * soft * uStrength * uDissolve * uSwitch[1], 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.position.set(furniture.fire.x, frame.y + 0.5 + height / 2, furniture.fire.z);
  mesh.renderOrder = 3;
  mesh.name = "huzme";
  return mesh;
}
