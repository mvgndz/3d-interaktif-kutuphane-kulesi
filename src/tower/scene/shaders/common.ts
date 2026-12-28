import type { IUniform } from "three";
import { MAX_FLOORS } from "../../adapters/floors";
import { graded, HEX, linear, toVector } from "../palette";

/** uGlow[0] kat dışı parçalar içindir. */
export const GLOW_SLOTS = MAX_FLOORS + 1;

export type SceneUniforms = {
  uTime: IUniform<number>;
  uGlow: IUniform<Float32Array>;
  /** Kat başına 0-1: ayrıntılı iç mekân bu katın kaba hâlinin yerini ne kadar aldı. */
  uSwap: IUniform<Float32Array>;
  uHaze: IUniform<ReturnType<typeof toVector>>;
  uZenith: IUniform<ReturnType<typeof toVector>>;
  uHorizon: IUniform<ReturnType<typeof toVector>>;
  uStreet: IUniform<ReturnType<typeof toVector>>;
  uHazeDensity: IUniform<number>;
};

/** Bütün sahne malzemeleri aynı uniform nesnesini paylaşır: tek yazma hepsini günceller. */
export const createSceneUniforms = (): SceneUniforms => ({
  uTime: { value: 0 },
  uGlow: { value: new Float32Array(GLOW_SLOTS).fill(1) },
  uSwap: { value: new Float32Array(GLOW_SLOTS) },
  uHaze: { value: toVector(graded(HEX.haze)) },
  uZenith: { value: toVector(graded(HEX.zenith)) },
  uHorizon: { value: toVector(graded(HEX.horizon)) },
  uStreet: { value: toVector(linear(HEX.windowAmber)) },
  uHazeDensity: { value: 0.00205 },
});

export const NOISE_GLSL = /* glsl */ `
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float sum = 0.0, amp = 0.5;
  for (int i = 0; i < 4; i++) { sum += amp * noise2(p); p = p * 2.03 + 17.1; amp *= 0.5; }
  return sum;
}
`;

export const SCENE_GLSL = /* glsl */ `
#define GLOW_SLOTS ${GLOW_SLOTS}
uniform float uTime;
uniform float uGlow[GLOW_SLOTS];
uniform vec3 uHaze;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uStreet;
uniform float uHazeDensity;

/* FogExp2 + cadde seviyesinde toplanan, sokak lambalarıyla ısınan alçak pus. */
vec3 applyHaze(vec3 color, vec3 world) {
  float dist = distance(world, cameraPosition);
  float base = 1.0 - exp(-pow(dist * uHazeDensity, 2.0));
  float low = exp(-max(world.y, 0.0) * 0.042) * (1.0 - exp(-max(dist - 70.0, 0.0) * 0.0042));
  vec3 haze = mix(uHaze, uHaze * 1.25 + uStreet * 0.014, low);
  return mix(color, haze, clamp(1.0 - (1.0 - base) * (1.0 - low * 0.62), 0.0, 1.0));
}
`;

export const OUTPUT_GLSL = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
