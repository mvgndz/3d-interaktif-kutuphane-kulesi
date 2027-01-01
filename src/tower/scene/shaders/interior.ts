import { ShaderMaterial } from "three";
import { FLOOR_HEIGHT, GALLERY_HEIGHT, PODIUM_HEIGHT } from "../tower/profile";
import { DITHER_GLSL } from "./room";
import { CUT_GLSL, NOISE_GLSL, OUTPUT_GLSL, SCENE_GLSL, type SceneUniforms } from "./common";

/** aMeta.y değerleri. */
export const KIND = { floor: 0, ceiling: 1, books: 2, wood: 3, plain: 4, light: 5 } as const;

const vertexShader = /* glsl */ `
${CUT_GLSL}
attribute vec2 aMeta;
varying float vLift;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTint;
varying vec2 vUvM;
flat varying float vGlow;
flat varying float vKind;
varying float vRise;
flat varying float vFloor;
uniform float uGlow[GLOW_SLOTS];
uniform float uSwap[GLOW_SLOTS];
flat varying float vSwap;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  float above = step(uCut.x - 0.001, world.y);
  vLift = above * uCut.z;
  vWorld = world.xyz + vec3(0.0, above * uCut.y, 0.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vTint = color;
  vUvM = uv;
  vFloor = aMeta.x;
  vKind = aMeta.y;
  vGlow = uGlow[int(aMeta.x + 0.5)];
  vRise = aMeta.x < 0.5 ? 0.5 : (world.y - PODIUM_H - (aMeta.x - 1.0) * FLOOR_H) / FLOOR_H;
  vSwap = uSwap[int(aMeta.x + 0.5)];
  gl_Position = vSwap > 0.999 || vLift > 0.999 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

const fragmentShader = /* glsl */ `
${SCENE_GLSL}
${NOISE_GLSL}
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTint;
varying vec2 vUvM;
flat varying float vGlow;
flat varying float vKind;
varying float vRise;
flat varying float vFloor;

flat varying float vSwap;
varying float vLift;
${DITHER_GLSL}
const vec3 LAMP = vec3(1.0, 0.735, 0.445);
const float PITCH = 0.52;

vec3 clothColor(float h) {
  if (h < 0.18) return vec3(0.135, 0.066, 0.036);
  if (h < 0.32) return vec3(0.150, 0.030, 0.026);
  if (h < 0.44) return vec3(0.034, 0.072, 0.048);
  if (h < 0.57) return vec3(0.030, 0.050, 0.098);
  if (h < 0.72) return vec3(0.500, 0.400, 0.260);
  if (h < 0.84) return vec3(0.330, 0.175, 0.055);
  if (h < 0.93) return vec3(0.050, 0.042, 0.038);
  return vec3(0.620, 0.560, 0.440);
}

/* Raf: gerçek raf tahtalarının arasına dizilen, genişliği ve boyu değişen sırtlar. Uzakta ortalama renge döner, titremez. */
vec3 shelves(vec2 uv) {
  float row = floor(uv.y / PITCH);
  float y = uv.y - row * PITCH;
  float x = uv.x / 0.092 + hash11(row + vFloor * 19.0) * 61.0;
  float id = floor(x), f = x - id;
  float left = hash21(vec2(id, row)) * 0.58, right = 1.0 + hash21(vec2(id + 1.0, row)) * 0.58;
  float start = id + left, end = id + right;
  if (f < left) { end = start; id -= 1.0; start = id + hash21(vec2(id, row)) * 0.58; }
  float across = (x - start) / max(end - start, 0.01);
  vec2 key = vec2(id, row + vFloor * 31.0);
  float series = hash21(vec2(floor(id / 6.0), key.y));
  vec3 cloth = clothColor(series > 0.52 ? series * 1.9 - 0.9 : hash21(key + 7.7));
  cloth *= 0.75 + 0.5 * hash21(key + 3.1);
  float top = PITCH * (0.60 + 0.27 * hash21(key + 1.7));
  float spine = 1.0 - 0.62 * pow(abs(across * 2.0 - 1.0), 5.0);
  float gilt = step(0.5, hash21(key + 5.3)) * (step(abs(y - top * 0.80), 0.012) + step(abs(y - top * 0.22), 0.010));
  vec3 book = mix(cloth * spine, vec3(0.75, 0.48, 0.17), clamp(gilt, 0.0, 1.0) * 0.8);
  float filled = step(y, top) * step(hash21(key + 9.9), 0.95);
  vec3 recess = vec3(0.055, 0.030, 0.017);
  vec3 near = mix(recess, book, filled);
  vec3 mean = mix(recess, vec3(0.215, 0.150, 0.095), smoothstep(PITCH * 0.92, PITCH * 0.55, y));
  float blur = smoothstep(0.35, 1.5, fwidth(uv.x) / 0.092);
  vec3 color = mix(near, mean * (0.8 + 0.4 * hash21(vec2(floor(uv.x / 0.55), key.y))), blur);
  float led = 0.30 + 1.55 * exp(-(PITCH - y) * 6.2);
  float rowBlur = smoothstep(0.25, 0.9, fwidth(uv.y) / PITCH);
  return color * mix(led, 0.82, rowBlur);
}

void main() {
  if (vSwap > 0.001 && dissolveNoise(gl_FragCoord.xy) < vSwap) discard;
  if (vLift > 0.001 && dissolveNoise(gl_FragCoord.xy) < vLift) discard;
  vec3 color;
  float toCeiling = 1.0 - vRise;
  float underGallery = (GALLERY_H - vRise * FLOOR_H);
  /* Tavan kovasından ve galerinin altından inen gizli ışık. */
  float wash = 0.52 + 1.75 * exp(-toCeiling * 7.0) + (underGallery > 0.0 ? 0.75 * exp(-underGallery * 1.5) : 0.0);

  if (vKind > 4.5) {
    color = vTint;
  } else if (vKind > 3.5) {
    float form = 0.55 + 0.45 * abs(vNormalW.y);
    color = vTint * LAMP * wash * form * 1.35;
  } else if (vKind > 2.5) {
    float grain = 0.8 + 0.4 * noise2(vec2(vUvM.x * 1.5, vUvM.y * 30.0) + vWorld.y);
    color = vec3(0.115, 0.064, 0.036) * grain * vTint * LAMP * (wash * 1.75 + 0.4);
  } else if (vKind > 1.5) {
    color = shelves(vUvM) * vTint * LAMP * (wash * 2.1 + 0.85);
  } else if (vKind > 0.5) {
    /* Tavan: ışınsal ahşap çıtalar. */
    float angle = atan(vWorld.z, vWorld.x);
    float slats = angle * 72.0 / 3.14159;
    float width = fwidth(slats);
    float slat = mix(smoothstep(0.0, 0.18, abs(fract(slats) - 0.5) - 0.12), 0.72, smoothstep(0.4, 1.2, width));
    color = vec3(0.285, 0.190, 0.112) * (0.35 + 0.75 * slat) * LAMP * vTint * 2.3;
  } else {
    vec2 plank = vec2(dot(vWorld.xz, vec2(0.8, 0.6)) / 0.22, dot(vWorld.xz, vec2(-0.6, 0.8)) / 1.9);
    float tone = hash21(vec2(floor(plank.x), floor(plank.y + hash11(floor(plank.x)))));
    color = vec3(0.120, 0.068, 0.038) * (0.75 + 0.55 * mix(tone, 0.5, smoothstep(0.4, 1.4, fwidth(plank.x)))) * LAMP * vTint * 2.5;
  }

  /* Gündüz lambalar geri çekilir, camdan giren gök ışığı odayı doldurur. */
  vec3 daylight = vKind > 4.5 ? vec3(0.0) : color / LAMP * (uSky * 0.9 + uSunColor * 0.16) * (1.0 - uNight) * 0.6;
  color = color * vGlow * uLamp + daylight;
  gl_FragColor = vec4(applyHaze(color, vWorld), 1.0);
  ${OUTPUT_GLSL}
}
`;

/** Dışarıdan görünen iç mekân: ışık analitiktir, sahneye gerçek lamba eklemez. */
export const createInteriorMaterial = (uniforms: SceneUniforms) =>
  new ShaderMaterial({
    uniforms,
    vertexShader: `#define GLOW_SLOTS ${uniforms.uGlow.value.length}\n${vertexShader}`,
    fragmentShader,
    vertexColors: true,
    defines: { PODIUM_H: PODIUM_HEIGHT.toFixed(3), FLOOR_H: FLOOR_HEIGHT.toFixed(3), GALLERY_H: GALLERY_HEIGHT.toFixed(3) },
  });
