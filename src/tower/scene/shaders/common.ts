import { Vector3, Vector4, type IUniform } from "three";
import { MAX_FLOORS } from "../../adapters/floors";
import { createDaylight, sampleDaylight, STREET_LIGHT, type Daylight } from "../../time/daylight";
import { DEFAULT_TIME } from "../../time/clock";

/** uGlow[0] kat dışı parçalar içindir; en üstteki yer çatı katınındır. */
export const GLOW_SLOTS = MAX_FLOORS + 2;

export type SceneUniforms = {
  uTime: IUniform<number>;
  uGlow: IUniform<Float32Array>;
  /** Kat başına 0-1: ayrıntılı iç mekân bu katın kaba hâlinin yerini ne kadar aldı. */
  uSwap: IUniform<Float32Array>;
  uHaze: IUniform<Vector3>;
  uZenith: IUniform<Vector3>;
  uHorizon: IUniform<Vector3>;
  /** Sokak ışığının o anki rengi ve şiddeti; gündüz sıfıra iner. */
  uStreet: IUniform<Vector3>;
  uHazeDensity: IUniform<number>;
  uSunDirection: IUniform<Vector3>;
  uSunColor: IUniform<Vector3>;
  uSunGlow: IUniform<Vector3>;
  uCool: IUniform<Vector3>;
  uSky: IUniform<Vector3>;
  uNight: IUniform<number>;
  uLamp: IUniform<number>;
  uOnyx: IUniform<number>;
  /** Kat kesiti. x: kalkan parçaların alt kotu, y: kalkma (m), z: saydamlaşma 0-1, w: kesilen kat. */
  uCut: IUniform<Vector4>;
  /** Kesilen kattaki dikmelerin ve camın bittiği kot. */
  uClip: IUniform<number>;
  /** Maket görünümü 0-1: çevredeki şehir pusa çekilir, kat öne çıkar. */
  uModel: IUniform<number>;
};

const FAR_ABOVE = 1e4;

/** Bütün sahne malzemeleri aynı uniform nesnesini paylaşır: tek yazma hepsini günceller. */
export const createSceneUniforms = (): SceneUniforms => {
  const uniforms: SceneUniforms = {
    uTime: { value: 0 },
    uGlow: { value: new Float32Array(GLOW_SLOTS).fill(1) },
    uSwap: { value: new Float32Array(GLOW_SLOTS) },
    uHaze: { value: new Vector3() }, uZenith: { value: new Vector3() }, uHorizon: { value: new Vector3() }, uStreet: { value: new Vector3() },
    uHazeDensity: { value: 0.002 },
    uSunDirection: { value: new Vector3(0, 1, 0) }, uSunColor: { value: new Vector3() }, uSunGlow: { value: new Vector3() }, uCool: { value: new Vector3(1, 1, 1) }, uSky: { value: new Vector3() },
    uNight: { value: 1 }, uLamp: { value: 1 }, uOnyx: { value: 1 },
    uCut: { value: new Vector4(FAR_ABOVE, 0, 0, -1) },
    uClip: { value: FAR_ABOVE },
    uModel: { value: 0 },
  };
  writeDaylight(uniforms, sampleDaylight(DEFAULT_TIME, createDaylight()));
  return uniforms;
};

export function writeDaylight(uniforms: SceneUniforms, light: Daylight) {
  uniforms.uHaze.value.copy(light.haze);
  uniforms.uHorizon.value.copy(light.horizon);
  uniforms.uZenith.value.copy(light.zenith);
  uniforms.uSunDirection.value.copy(light.direction);
  uniforms.uSunColor.value.copy(light.sun);
  uniforms.uSunGlow.value.copy(light.glow);
  uniforms.uCool.value.copy(light.cool);
  uniforms.uSky.value.copy(light.sky);
  uniforms.uHazeDensity.value = light.hazeDensity;
  uniforms.uNight.value = light.night;
  uniforms.uLamp.value = light.lamp;
  uniforms.uOnyx.value = light.onyx;
  uniforms.uStreet.value.set(STREET_LIGHT.r, STREET_LIGHT.g, STREET_LIGHT.b).multiplyScalar(light.night);
}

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

/** Gökyüzünün verilen yöndeki rengi. Kubbe, uzak pus, havuz, cam ve metal aynı göğü yansıtır. */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uHaze;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform vec3 uSunGlow;
uniform vec3 uCool;
uniform vec3 uSky;
uniform float uNight;
vec3 skyColor(vec3 dir) {
  float up = max(dir.y, 0.0);
  vec3 color = mix(uHaze, uHorizon, smoothstep(0.0, 0.17, up));
  color = mix(color, uZenith, smoothstep(0.10, 0.62, up));
  vec2 flat_ = dir.xz / max(length(dir.xz), 1e-4);
  /* Yuvarlama payı eksiye düşerse pow tanımsız olur ve tek piksel bütün yansımayı karartır. */
  float side = clamp(0.5 + 0.5 * dot(flat_, normalize(uSunDirection.xz + 1e-5)), 0.0, 1.0);
  /* Güneşin karşısı serin, güneşin altı bal rengidir. */
  color *= mix(uCool, vec3(1.0), smoothstep(0.05, 0.85, side));
  return color + uSunGlow * (pow(side, 5.0) * exp(-up * 5.5) * 0.5 + pow(side, 26.0) * exp(-up * 3.2) * 0.75);
}
`;

export const SCENE_GLSL = /* glsl */ `
#define GLOW_SLOTS ${GLOW_SLOTS}
uniform float uTime;
uniform float uGlow[GLOW_SLOTS];
uniform vec3 uStreet;
uniform float uHazeDensity;
uniform float uLamp;
uniform float uModel;
${SKY_GLSL}

/* FogExp2 + cadde seviyesinde toplanan, sokak lambalarıyla ısınan alçak pus. */
vec3 applyHaze(vec3 color, vec3 world) {
  vec3 toPoint = world - cameraPosition;
  float dist = length(toPoint);
  float base = 1.0 - exp(-pow(dist * uHazeDensity, 2.0));
  float low = exp(-max(world.y, 0.0) * 0.042) * (1.0 - exp(-max(dist - 70.0, 0.0) * 0.0042)) * mix(0.55, 1.0, uNight);
  vec3 haze = skyColor(vec3(toPoint.x, 0.0, toPoint.z) / max(dist, 1e-3));
  haze = mix(haze, haze * 1.12 + uStreet * 0.014, low);
  float amount = 1.0 - (1.0 - base) * (1.0 - low * 0.62);
  /* Maketin zemini: turuncu ufuk değil, göğün sakin orta tonu. */
  float stage = uModel * 0.78 * smoothstep(40.0, 78.0, length(world.xz));
  vec3 calm = skyColor(normalize(vec3(toPoint.x, dist * 0.42, toPoint.z))) * mix(0.72, 0.9, uNight);
  haze = mix(haze, calm, clamp(uModel * smoothstep(38.0, 60.0, length(world.xz)), 0.0, 1.0));
  amount = max(amount, stage);
  return mix(color, haze, clamp(amount, 0.0, 1.0));
}
`;

/** Kesit sırasında kalkan parçalar: köşe gölgelendiricisinde yükselir, parça gölgelendiricisinde noktasal erir. */
export const CUT_GLSL = /* glsl */ `
uniform vec4 uCut;
uniform float uClip;
`;

/**
 * Kabartma hesabı, türevi sıfır olan bir pikselde tanımsız normal üretebilir. Tek bir tanımsız piksel parlama ve
 * yansıma haritasıyla bütün kareyi karartır; renk ekrana yazılmadan önce burada süzülür.
 */
export const SAFE_COLOR_GLSL = /* glsl */ `
if (any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = vec3(0.0);
`;

export const OUTPUT_GLSL = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
