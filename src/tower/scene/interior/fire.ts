import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, Points, RingGeometry, ShaderMaterial, type IUniform } from "three";
import { createRandom } from "../random";
import { NOISE_GLSL, OUTPUT_GLSL } from "../shaders/common";
import type { FloorPlan } from "./plan";

export type Fire = {
  group: Group;
  /** 0 kor, 1 olağan, 1.6 harlı. Faz 5'teki "Ateşi Harla / Kıs" bunu değiştirir. */
  power: IUniform<number>;
  update: (time: number, pixelScale: number) => void;
  dispose: () => void;
};

function createFlames(radius: number, uniforms: Record<string, IUniform>): Mesh {
  const random = createRandom(77);
  const plane = new PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0);
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute("position", plane.getAttribute("position"));
  geometry.setAttribute("uv", plane.getAttribute("uv"));
  const count = 14;
  const [offsets, looks] = [new Float32Array(count * 3), new Float32Array(count * 3)];
  for (let i = 0; i < count; i += 1) {
    const angle = i * 2.39996;
    const reach = radius * 0.66 * Math.sqrt(i / count);
    offsets.set([Math.cos(angle) * reach, 0, Math.sin(angle) * reach], i * 3);
    // Ortadaki diller uzun, kenardakiler kısa.
    looks.set([random.range(0.42, 0.62), random.range(0.5, 0.84) * (1 - 0.62 * (reach / radius)), random.range(0, 50)], i * 3);
  }
  geometry.setAttribute("aOffset", new InstancedBufferAttribute(offsets, 3));
  geometry.setAttribute("aLook", new InstancedBufferAttribute(looks, 3));
  geometry.instanceCount = count;
  const material = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aOffset; attribute vec3 aLook;
      uniform float uPower;
      varying vec2 vUv; varying float vSeed;
      void main() {
        vUv = uv; vSeed = aLook.z;
        vec4 base = modelMatrix * vec4(aOffset, 1.0);
        vec3 toCamera = cameraPosition - base.xyz;
        vec3 right = normalize(vec3(toCamera.z, 0.0, -toCamera.x));
        vec3 world = base.xyz + right * position.x * aLook.x * (0.8 + 0.2 * uPower) + vec3(0.0, position.y * aLook.y * (0.35 + 0.65 * uPower), 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      uniform float uTime; uniform float uPower; uniform float uDissolve;
      varying vec2 vUv; varying float vSeed;
      void main() {
        float y = vUv.y;
        float x = vUv.x * 2.0 - 1.0;
        float rise = uTime * 1.35 + vSeed;
        float wide = fbm(vec2(x * 0.8 + vSeed, y * 1.3 - rise));
        float fine = fbm(vec2(x * 2.6 + vSeed * 1.7, y * 3.4 - rise * 1.9));
        x += (wide - 0.47) * 2.1 * y + (fine - 0.47) * 0.8 * y;
        float width = 0.60 * pow(max(1.0 - y, 0.0), 0.62) * smoothstep(-0.10, 0.20, y) + 0.015;
        float body = 1.0 - smoothstep(0.25, 1.0, abs(x) / width);
        float lick = smoothstep(1.0, 0.30, y + (fine - 0.4) * 1.1 + (wide - 0.45) * 0.5);
        float flame = clamp(body * lick, 0.0, 1.0);
        float heat = flame * (1.15 - y * 0.75);
        vec3 color = mix(vec3(0.55, 0.055, 0.008), vec3(1.55, 0.42, 0.055), smoothstep(0.08, 0.5, heat));
        color = mix(color, vec3(2.3, 1.15, 0.36), smoothstep(0.5, 0.95, heat));
        /* Dibe yakın alev neredeyse saydamdır. */
        float alpha = flame * smoothstep(0.0, 0.16, y);
        gl_FragColor = vec4(color * alpha * 0.34 * min(uPower, 1.3) * uDissolve, 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

function createCoals(radius: number, uniforms: Record<string, IUniform>): Mesh {
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: "varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      uniform float uTime; uniform float uPower; uniform float uDissolve; uniform float uRadius;
      varying vec2 vAt;
      void main() {
        float r = length(vAt) / uRadius;
        vec2 p = vAt * 15.0;
        float lump = fbm(p), crack = 1.0 - smoothstep(0.0, 0.16, abs(fbm(p * 0.8 + 4.0) - 0.48));
        float breath = 0.65 + 0.35 * noise2(vec2(uTime * 0.7, lump * 9.0));
        float glow = (crack * 0.9 + smoothstep(0.5, 0.75, lump) * 0.45) * breath * (1.0 - smoothstep(0.55, 1.0, r)) * (0.5 + 0.5 * uPower);
        vec3 color = vec3(0.012, 0.009, 0.008) * (0.4 + lump) + vec3(1.9, 0.36, 0.045) * glow;
        if (uDissolve < 0.5) discard;
        gl_FragColor = vec4(color, 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
  return new Mesh(new RingGeometry(0.001, radius, 40, 6).rotateX(-Math.PI / 2), material);
}

function createEmbers(radius: number, uniforms: Record<string, IUniform>): Points {
  const random = createRandom(78);
  const count = 46;
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(Array.from({ length: count }, () => { const [a, r] = [random.range(0, 6.28), radius * Math.sqrt(random.next()) * 0.75]; return [Math.cos(a) * r, 0, Math.sin(a) * r]; }).flat(), 3));
  geometry.setAttribute("aLife", new Float32BufferAttribute(Array.from({ length: count }, () => [random.next(), random.range(0.22, 0.5), random.range(0.5, 1.35)]).flat(), 3));
  const material = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aLife;
      uniform float uTime; uniform float uPower; uniform float uPixel;
      varying float vHeat;
      void main() {
        float t = fract(uTime * aLife.y + aLife.x);
        vec3 p = position;
        p.y += t * aLife.z * (0.6 + 0.6 * uPower);
        p.xz += vec2(sin(t * 7.0 + aLife.x * 40.0), cos(t * 6.1 + aLife.x * 57.0)) * 0.085 * t;
        vHeat = smoothstep(0.0, 0.08, t) * pow(1.0 - t, 1.4) * (0.55 + 0.45 * sin(uTime * 19.0 + aLife.x * 90.0));
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(uPixel * 0.0105 / -view.z, 1.5, 9.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDissolve; varying float vHeat;
      void main() {
        float d = 1.0 - smoothstep(0.1, 0.5, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(vec3(3.4, 1.15, 0.22) * vHeat * d * uDissolve, 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  return points;
}

/** Dairesel şömine: kor yatağı, birbirine karışan alev dilleri ve yükselen kıvılcımlar. */
export function createFire({ frame, furniture }: FloorPlan, dissolve: IUniform<number>): Fire {
  const radius = furniture.fire.outer - 0.34;
  const power: IUniform<number> = { value: 1 };
  const uniforms = { uTime: { value: 0 }, uPower: power, uDissolve: dissolve, uRadius: { value: radius }, uPixel: { value: 900 } };
  const [coals, flames, embers] = [createCoals(radius, uniforms), createFlames(radius, uniforms), createEmbers(radius, uniforms)];
  flames.position.y = 0.02;
  const group = new Group();
  group.position.set(furniture.fire.x, frame.y + 0.375, furniture.fire.z);
  group.add(coals, flames, embers);
  return {
    group, power,
    update: (time, pixelScale) => {
      uniforms.uTime.value = time;
      uniforms.uPixel.value = pixelScale;
    },
    dispose: () => [coals, flames, embers].forEach((object) => { object.geometry.dispose(); (object.material as ShaderMaterial).dispose(); }),
  };
}
