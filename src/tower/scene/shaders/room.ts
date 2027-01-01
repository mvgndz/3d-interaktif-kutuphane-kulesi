import { ShaderChunk, type Material, type WebGLProgramParametersWithUniforms } from "three";
import { SHELF_PITCH } from "../tower/profile";
import { ONYX_GLSL } from "../../shaders/onyx";
import { LAMP_COUNT, type RoomUniforms } from "../interior/lighting";
import { NOISE_GLSL, SAFE_COLOR_GLSL, SKY_GLSL } from "./common";

/** Kaba dış görünüm ile ayrıntılı kat aynı desenle eriyerek yer değiştirir; hiçbir piksel iki kez çizilmez. */
export const DITHER_GLSL = /* glsl */ `
float dissolveNoise(vec2 pixel) { return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715)))); }
`;

export type RoomVariant = "plain" | "floor" | "paving" | "shelf" | "book" | "cover" | "glass" | "light" | "onyx" | "cap";

const VERTEX_HEAD = /* glsl */ `#include <common>
varying vec3 vRoom;
flat varying float vLift;`;
const VERTEX_TAIL = /* glsl */ `#include <project_vertex>
vec4 roomPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
roomPosition = instanceMatrix * roomPosition;
#endif
vRoom = (modelMatrix * roomPosition).xyz;
/* Yalnızca çatı grubu eksende durup yükselir; kalkan parça kesilmez, erir. */
vLift = abs(modelMatrix[3].x) + abs(modelMatrix[3].z) < 1e-4 && modelMatrix[3].y > 1e-4 ? 1.0 : 0.0;`;

const FRAGMENT_HEAD = /* glsl */ `#include <common>
varying vec3 vRoom;
uniform vec4 uLampPosition[${LAMP_COUNT}];
uniform vec3 uLampColor[${LAMP_COUNT}];
uniform vec4 uRoom;
uniform vec3 uWarm;
uniform float uDissolve;
uniform float uLamp;
/* x: çekirdek yarıçapı, y: çekirdeğin üst kotu, z: tavanın yarıçapı, w: tavan kotu. */
uniform vec4 uShadow;
/* x: cephenin ortalama yarıçapı, y: dönüş, z: dikme aralığı (rad), w: dikme var mı. */
uniform vec4 uFacade;
uniform float uOpen;
uniform float uClipY;
uniform float uRoofFade;
uniform float uCapFade;
flat varying float vLift;
${SKY_GLSL}

/** Güneşin odaya düşen payı: çekirdek, tavan ve cephe dikmeleri analitik olarak gölge yapar, gölge haritası yoktur. */
float roomSun(vec3 p) {
  vec3 d = uSunDirection;
  if (d.y < 0.004) return 0.0;
  float a = max(dot(d.xz, d.xz), 1e-4), b = dot(p.xz, d.xz), rr = dot(p.xz, p.xz);
  float lit = 1.0;
  float nearest = sqrt(max(rr - b * b / a, 0.0));
  if (b < 0.0 && nearest < uShadow.x + 0.3 && p.y < uShadow.y - 0.02) {
    float t = -b / a;
    float soft = 0.03 + 0.016 * t;
    float hit = (-b - sqrt(max(b * b - a * (rr - uShadow.x * uShadow.x), 0.0))) / a;
    float over = smoothstep(-soft, soft, p.y + d.y * hit - uShadow.y);
    lit *= mix(1.0, over, 1.0 - smoothstep(uShadow.x - soft, uShadow.x + soft, nearest));
  }
  float wide = b * b - a * (rr - uShadow.z * uShadow.z);
  if (wide > 0.0) {
    float root = sqrt(wide);
    float leave = (-b + root) / a, enter = max((-b - root) / a, 0.0);
    if (leave > 0.0) {
      float soft = 0.05 + 0.014 * leave;
      float covered = smoothstep(uShadow.w - soft, uShadow.w + soft, p.y + d.y * leave) * (1.0 - smoothstep(uShadow.w - 0.02, uShadow.w + 0.02, p.y + d.y * enter));
      lit *= 1.0 - covered * (1.0 - uOpen);
    }
  }
  if (uFacade.w > 0.5 && lit > 0.001) {
    float t = (-b + sqrt(max(b * b - a * (rr - uFacade.x * uFacade.x), 0.0))) / a;
    vec2 at = p.xz + d.xz * t;
    float phi = atan(at.y, at.x) - uFacade.y;
    float radius = uFacade.x * (1.0 + 0.13 * cos(3.0 * phi) - 0.022 * cos(6.0 * phi));
    t = (-b + sqrt(max(b * b - a * (rr - radius * radius), 0.0))) / a;
    at = p.xz + d.xz * t;
    float height = p.y + d.y * t;
    float bay = abs(fract((atan(at.y, at.x) - uFacade.y) / uFacade.z + 0.5) - 0.5);
    float soft = 0.012 + 0.010 * t;
    float bar = 1.0 - smoothstep(0.035, 0.035 + soft, bay);
    bar = max(bar, 1.0 - smoothstep(0.05, 0.05 + soft * 1.4, abs(height - uRoom.x - 3.67)));
    lit *= 1.0 - bar * 0.82 / (1.0 + soft * 9.0) * step(height, uClipY);
  }
  return lit;
}
#ifdef ROOM_FLOOR
uniform sampler2D uShade;
#endif
${DITHER_GLSL}`;

const DISSOLVE = /* glsl */ `
float roomNoise = dissolveNoise(gl_FragCoord.xy);
if (uDissolve < 0.999 && roomNoise >= uDissolve) discard;
#ifdef ROOM_CAP
if (roomNoise >= uCapFade) discard;
#else
if (vLift > 0.5) { if (roomNoise < uRoofFade) discard; }
else if (vRoom.y > uClipY) discard;
#endif
`;

/** Dış sahnenin three.js ışıkları duvarların içinden geçmesin diye kapatılır; lambalar, güneş ve gök burada hesaplanır. */
const LIGHTS = `${ShaderChunk.lights_fragment_begin.replace(/NUM_(DIR|HEMI)_LIGHTS/g, "0")}
{
  float rise = vRoom.y - uRoom.x;
  float radial = length(vRoom.xz);
  vec3 worldNormal = inverseTransformDirection(geometryNormal, viewMatrix);
  if (!(dot(worldNormal, worldNormal) > 0.5)) worldNormal = vec3(0.0, 1.0, 0.0);
  #ifndef ROOM_GLASS
  for (int i = 0; i < ${LAMP_COUNT}; i++) {
    vec3 toLamp = (viewMatrix * vec4(uLampPosition[i].xyz, 1.0)).xyz - geometryPosition;
    float d2 = dot(toLamp, toLamp);
    float reach2 = uLampPosition[i].w * uLampPosition[i].w;
    /* Öteki bölgelerin lambaları hiç hesaplanmaz. */
    if (d2 >= reach2) continue;
    float window = 1.0 - d2 / reach2;
    directLight.direction = toLamp * inversesqrt(d2);
    directLight.color = uLampColor[i] * (window * window / (d2 + 0.45));
    directLight.visible = true;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
  {
    float sunFacing = dot(worldNormal, uSunDirection);
    if (sunFacing > 0.0) {
      directLight.direction = normalize((viewMatrix * vec4(uSunDirection, 0.0)).xyz);
      directLight.color = uSunColor * mix(3.4, 4.6, uOpen) * roomSun(vRoom + worldNormal * 0.01);
      directLight.visible = true;
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
    /* Camdan giren gök ışığı cepheye yaklaştıkça artar; kesit açıkken bütün plan göğü görür. */
    float window = 0.16 + 0.62 * smoothstep(uRoom.w, uFacade.x, radial) * smoothstep(uRoom.y + 0.4, uRoom.y * 0.25, rise);
    window = mix(window, 0.62 + 0.38 * worldNormal.y, max(uOpen, smoothstep(uShadow.z - 0.6, uShadow.z + 1.2, radial)));
    irradiance += uSky * 2.6 * window * (1.0 + 1.1 * uOpen) * mix(1.0, 0.35, uNight);
    /* Alçak güneş parkede yatık ve uzun kalır; yerden seken sıcak pay planı okunur tutar. */
    irradiance += uSunColor * 0.42 * uOpen * (0.35 + 0.65 * max(worldNormal.y, 0.0));
  }
  #endif
  /* Asma katın ve tavan kovasının gizli ışığı duvarları yıkar. */
  float cove = exp(-max(uRoom.y - rise, 0.0) * 0.85) * 0.55;
  irradiance += uWarm * uLamp * (0.26 + cove * 1.6 * (1.0 - uOpen) + 0.16 * smoothstep(0.0, 3.0, rise));

  #ifdef ROOM_SHELF
  /* Her rafın altında, ön kenara gizlenmiş çizgi ışık: aydınlatma 1/d ile azalır. */
  float fromTop = ${SHELF_PITCH.toFixed(3)} - mod(rise, ${SHELF_PITCH.toFixed(3)});
  vec2 toStrip = vec2(uRoom.w - 0.02 - radial, fromTop - 0.03);
  float stripDistance = length(toStrip) + 0.035;
  vec2 radialNormal = vec2(dot(worldNormal.xz, vRoom.xz / radial), worldNormal.y);
  float facing = max(dot(radialNormal, toStrip / stripDistance), 0.0) * 0.8 + 0.2;
  float inShelf = step(radial, uRoom.w + 0.015) * step(rise, uRoom.y);
  reflectedLight.directDiffuse += material.diffuseColor * uWarm * uLamp * inShelf * facing * 0.30 / stripDistance;
  #endif
  #ifdef ROOM_FLOOR
  if (worldNormal.y > 0.6 && rise < 0.12) {
    /* R: temas gölgesi, G: lambaların zemine düşen havuzu. */
    vec4 shade = texture2D(uShade, vRoom.xz / 22.0 + 0.5);
    reflectedLight.directDiffuse *= shade.r;
    reflectedLight.directSpecular *= shade.r;
    reflectedLight.directDiffuse += material.diffuseColor * uWarm * uLamp * shade.g * 0.9;
    irradiance *= shade.r;
  }
  #endif
}`;

const OCCLUSION = /* glsl */ `#include <aomap_fragment>
{
  float rise = vRoom.y - uRoom.x;
  float corner = mix(0.55, 1.0, smoothstep(0.0, 0.42, rise));
  #ifdef ROOM_FLOOR
  corner = texture2D(uShade, vRoom.xz / 22.0 + 0.5).r;
  #endif
  reflectedLight.indirectDiffuse *= corner;
  reflectedLight.indirectSpecular *= corner;
}`;

/** Seçilen kitap rafından öne kayar ve hafifçe yükselir. `uPick`: iki örneğin sırası ve payı; biri çekilirken öteki döner. */
const LIFT_VERTEX = (pick: string) => /* glsl */ `
float picked = float(gl_InstanceID);
vPicked = picked == ${pick}.x ? ${pick}.y : picked == ${pick}.z ? ${pick}.w : 0.0;
transformed.z += vPicked * 0.085 / max(length(instanceMatrix[2].xyz), 1e-4);
transformed.y += vPicked * 0.016 / max(length(instanceMatrix[1].xyz), 1e-4);`;
const LIFT_GLOW = /* glsl */ `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vPicked * 0.34;`;

const COVER_VERTEX = /* glsl */ `#include <begin_vertex>
vCover = vec4(uv, aCover);
vPart = aPart;${LIFT_VERTEX("uCoverPick")}`;
/** Gerçek kapak; yüklenene dek kitabın kendi bez tonu görünür. */
const COVER_FRAGMENT = /* glsl */ `#include <color_fragment>
if (vPart < 0.5) {
  vec3 art = texture(uCovers, vec3(vCover.x, 1.0 - vCover.y, floor(vCover.z + 0.5))).rgb;
  diffuseColor.rgb = mix(diffuseColor.rgb, art, vCover.w);
  diffuseColor.rgb *= 1.0 - 0.28 * smoothstep(0.022, 0.0, abs(vCover.x - 0.05));
} else if (vPart > 1.5) diffuseColor.rgb = vec3(0.74, 0.68, 0.55) * (0.9 + 0.1 * sin((vCover.x + vCover.y) * 70.0));`;

const BOOK_VERTEX = /* glsl */ `#include <begin_vertex>
vBook = vec4(position.y, position.x, aBook);${LIFT_VERTEX("uSpinePick")}`;
/** Cilt süslemesi: yaldız çizgiler ve etiket zemini. Uydurma başlık yazılmaz. */
const BOOK_FRAGMENT = /* glsl */ `#include <color_fragment>
{
  float h = vBook.x, seed = vBook.z;
  float gilt = step(0.42, fract(seed * 7.7)) * (step(abs(h - 0.86), 0.012) + step(abs(h - 0.82), 0.006) + step(abs(h - 0.12), 0.012));
  float label = step(vBook.w, 0.5) * step(0.72, fract(seed * 3.1)) * step(abs(h - 0.66), 0.09) * step(abs(vBook.y), 0.42);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.42, label * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.42, 0.17), clamp(gilt, 0.0, 1.0) * 0.85);
  bookGilt = clamp(gilt, 0.0, 1.0);
  /* Gerçek kitabın adı ve yazarı, yukarıdan aşağıya. */
  if (vBook.w > 0.5) {
    float entry = vBook.w - 0.5;
    vec2 cell = vec2(floor(entry / 25.0), mod(floor(entry), 25.0));
    float run = (0.8 - h) / 0.64;
    vec2 at = vec2(clamp(run, 0.0, 1.0), clamp(vBook.y + 0.5, 0.0, 1.0));
    vec2 atlas = vec2((cell.x + at.x) * 0.5, 1.0 - (cell.y + 1.0 - at.y) / 25.0);
    /* Hücre sınırında türev sıçramaz: küçültme katmanı kesintisiz koordinattan seçilir. */
    vec2 smoothAt = vec2(run * 0.5, vBook.y / 25.0);
    float mark = textureGrad(uTitles, atlas, dFdx(smoothAt), dFdy(smoothAt)).r * step(0.0, run) * step(run, 1.0);
    float tone = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    vec3 ink = tone > 0.22 ? vec3(0.03, 0.018, 0.01) : vec3(0.84, 0.66, 0.38);
    diffuseColor.rgb = mix(diffuseColor.rgb, ink, mark * 0.95);
  }
}`;

/** 120 x 60 cm şaşırtmalı plakaların ince derzleri. */
const PAVING_JOINTS = /* glsl */ `#include <color_fragment>
{
  vec2 tile = vRoom.xz / vec2(1.2, 0.6);
  tile.x += step(1.0, mod(tile.y, 2.0)) * 0.5;
  vec2 cell = floor(tile), edge = min(fract(tile), 1.0 - fract(tile)) * vec2(1.2, 0.6);
  vec2 width = fwidth(vRoom.xz) * 0.7 + 0.0022;
  float joint = max(1.0 - smoothstep(0.0, width.x, edge.x), 1.0 - smoothstep(0.0, width.y, edge.y));
  float tone = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  diffuseColor.rgb *= (0.93 + 0.11 * tone) * (1.0 - 0.42 * joint * min(1.0, 0.0044 / max(width.x, width.y) + 0.35));
}`;

const GLASS_OUTPUT = /* glsl */ `
float glassFacing = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
float glassFresnel = 0.04 + 0.96 * pow(1.0 - glassFacing, 5.0);
/* Kamera levhanın içinden geçerken cam erir: kesit parlaması ve siyah kare oluşmaz. */
float glassNear = smoothstep(0.35, 1.9, length(vViewPosition));
float glassTint = mix(0.07, 0.62, glassFresnel) * glassNear;
vec3 glassRay = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
vec3 glassSky = skyColor(vec3(glassRay.x, max(glassRay.y, 0.02), glassRay.z)) * glassFresnel * (1.0 - uNight) * 0.6;
gl_FragColor = vec4((outgoingLight + glassSky) * glassNear, glassTint * mix(0.7, 1.0, uNight));`;

const ONYX_EMISSION = /* glsl */ `#include <emissivemap_fragment>
totalEmissiveRadiance += onyxGlow(vOnyx, vRoom, cameraPosition);`;

const DEFINES: Partial<Record<RoomVariant, Record<string, string>>> = { floor: { ROOM_FLOOR: "" }, paving: { ROOM_FLOOR: "", ROOM_JOINTS: "" }, glass: { ROOM_GLASS: "" }, shelf: { ROOM_SHELF: "" }, book: { ROOM_SHELF: "", ROOM_BOOK: "" }, cover: { ROOM_SHELF: "" }, cap: { ROOM_CAP: "" } };

/** Standart PBR malzemesini katın ışığına bağlar. Aynı türdeki malzemeler bütün katlarda tek programı paylaşır. */
export function patchRoomMaterial(material: Material, uniforms: RoomUniforms, variant: RoomVariant) {
  material.defines = { ...material.defines, ...DEFINES[variant] };
  material.customProgramCacheKey = () => `oda-${variant}`;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", VERTEX_HEAD).replace("#include <project_vertex>", VERTEX_TAIL);
    let fragment = shader.fragmentShader.replace("#include <opaque_fragment>", `${SAFE_COLOR_GLSL}\n#include <opaque_fragment>`).replace("#include <common>", FRAGMENT_HEAD).replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>${DISSOLVE}`);
    if (variant === "light") {
      shader.vertexShader = shader.vertexShader.replace("varying vec3 vRoom;", "varying vec3 vRoom;\nattribute vec2 aMeta;\nuniform float uSwitch[6];\nvarying float vPower;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPower = uSwitch[int(aMeta.y + 0.5)];");
      fragment = fragment.replace("varying vec3 vRoom;", "varying vec3 vRoom;\nvarying float vPower;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vPower * mix(0.5, 1.0, uLamp);");
    } else {
      fragment = fragment.replace("#include <lights_fragment_begin>", LIGHTS).replace("#include <aomap_fragment>", OCCLUSION);
    }
    if (variant === "book") {
      shader.vertexShader = shader.vertexShader.replace("varying vec3 vRoom;", "varying vec3 vRoom;\nattribute vec2 aBook;\nuniform vec4 uSpinePick;\nvarying vec4 vBook;\nvarying float vPicked;").replace("#include <begin_vertex>", BOOK_VERTEX);
      fragment = fragment.replace("varying vec3 vRoom;", "varying vec3 vRoom;\nvarying vec4 vBook;\nvarying float vPicked;\nuniform sampler2D uTitles;\nfloat bookGilt = 0.0;").replace("#include <color_fragment>", BOOK_FRAGMENT).replace("#include <emissivemap_fragment>", LIFT_GLOW)
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.85, bookGilt);\nroughnessFactor = mix(roughnessFactor, 0.34, bookGilt);");
    }
    if (variant === "cover") {
      shader.vertexShader = shader.vertexShader.replace("varying vec3 vRoom;", "varying vec3 vRoom;\nattribute vec2 aCover;\nattribute float aPart;\nuniform vec4 uCoverPick;\nvarying vec4 vCover;\nvarying float vPart;\nvarying float vPicked;").replace("#include <begin_vertex>", COVER_VERTEX);
      fragment = fragment.replace("varying vec3 vRoom;", "varying vec3 vRoom;\nvarying vec4 vCover;\nvarying float vPart;\nvarying float vPicked;\nuniform mediump sampler2DArray uCovers;").replace("#include <color_fragment>", COVER_FRAGMENT).replace("#include <emissivemap_fragment>", LIFT_GLOW);
    }
    if (variant === "onyx") {
      shader.vertexShader = shader.vertexShader.replace("varying vec3 vRoom;", "varying vec3 vRoom;\nvarying vec2 vOnyx;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvOnyx = uv;");
      fragment = fragment.replace("varying vec3 vRoom;", `varying vec3 vRoom;\nvarying vec2 vOnyx;\n${NOISE_GLSL}${ONYX_GLSL}`).replace("#include <emissivemap_fragment>", ONYX_EMISSION);
    }
    if (variant === "paving") fragment = fragment.replace("#include <color_fragment>", PAVING_JOINTS);
    if (variant === "glass") fragment = fragment.replace("#include <opaque_fragment>", GLASS_OUTPUT).replace("#include <premultiplied_alpha_fragment>", "");
    shader.fragmentShader = fragment;
  };
}
