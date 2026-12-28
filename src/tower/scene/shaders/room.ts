import { ShaderChunk, type Material, type WebGLProgramParametersWithUniforms } from "three";
import { SHELF_PITCH } from "../tower/profile";
import { LAMP_COUNT, type RoomUniforms } from "../interior/lighting";

/** Kaba dış görünüm ile ayrıntılı kat aynı desenle eriyerek yer değiştirir; hiçbir piksel iki kez çizilmez. */
export const DITHER_GLSL = /* glsl */ `
float dissolveNoise(vec2 pixel) { return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715)))); }
`;

export type RoomVariant = "plain" | "floor" | "paving" | "shelf" | "book" | "glass" | "light";

const VERTEX_HEAD = /* glsl */ `#include <common>
varying vec3 vRoom;`;
const VERTEX_TAIL = /* glsl */ `#include <project_vertex>
vec4 roomPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
roomPosition = instanceMatrix * roomPosition;
#endif
vRoom = (modelMatrix * roomPosition).xyz;`;

const FRAGMENT_HEAD = /* glsl */ `#include <common>
varying vec3 vRoom;
uniform vec4 uLampPosition[${LAMP_COUNT}];
uniform vec3 uLampColor[${LAMP_COUNT}];
uniform vec4 uRoom;
uniform vec3 uWarm;
uniform float uDissolve;
#ifdef ROOM_FLOOR
uniform sampler2D uShade;
#endif
${DITHER_GLSL}`;

const DISSOLVE = /* glsl */ `
if (uDissolve < 0.999 && dissolveNoise(gl_FragCoord.xy) >= uDissolve) discard;
`;

/** Dış sahnenin ayı ve gök ışığı duvarların içinden geçmesin diye yalnızca odanın lambaları hesaplanır. */
const LIGHTS = `${ShaderChunk.lights_fragment_begin.replace(/NUM_(DIR|HEMI)_LIGHTS/g, "0")}
{
  float rise = vRoom.y - uRoom.x;
  float radial = length(vRoom.xz);
  vec3 worldNormal = inverseTransformDirection(geometryNormal, viewMatrix);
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
  #endif
  /* Asma katın ve tavan kovasının gizli ışığı duvarları yıkar. */
  float cove = exp(-max(uRoom.y - rise, 0.0) * 0.85) * 0.55;
  irradiance += uWarm * (0.26 + cove * 1.6 + 0.16 * smoothstep(0.0, 3.0, rise));

  #ifdef ROOM_SHELF
  /* Her rafın altında, ön kenara gizlenmiş çizgi ışık: aydınlatma 1/d ile azalır. */
  float fromTop = ${SHELF_PITCH.toFixed(3)} - mod(rise, ${SHELF_PITCH.toFixed(3)});
  vec2 toStrip = vec2(uRoom.w - 0.02 - radial, fromTop - 0.03);
  float stripDistance = length(toStrip) + 0.035;
  vec2 radialNormal = vec2(dot(worldNormal.xz, vRoom.xz / radial), worldNormal.y);
  float facing = max(dot(radialNormal, toStrip / stripDistance), 0.0) * 0.8 + 0.2;
  float inShelf = step(radial, uRoom.w + 0.015) * step(rise, uRoom.y);
  reflectedLight.directDiffuse += material.diffuseColor * uWarm * inShelf * facing * 0.30 / stripDistance;
  #endif
  #ifdef ROOM_FLOOR
  if (worldNormal.y > 0.6 && rise < 0.12) {
    /* R: temas gölgesi, G: lambaların zemine düşen havuzu. */
    vec4 shade = texture2D(uShade, vRoom.xz / 22.0 + 0.5);
    reflectedLight.directDiffuse *= shade.r;
    reflectedLight.directSpecular *= shade.r;
    reflectedLight.directDiffuse += material.diffuseColor * uWarm * shade.g * 0.9;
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

const BOOK_VERTEX = /* glsl */ `#include <begin_vertex>
vBook = vec4(position.y, position.x, aBook);`;
/** Cilt süslemesi: yaldız çizgiler ve etiket zemini. Uydurma başlık yazılmaz. */
const BOOK_FRAGMENT = /* glsl */ `#include <color_fragment>
{
  float h = vBook.x, seed = vBook.z;
  float gilt = step(0.42, fract(seed * 7.7)) * (step(abs(h - 0.86), 0.012) + step(abs(h - 0.82), 0.006) + step(abs(h - 0.12), 0.012));
  float label = step(0.72, fract(seed * 3.1)) * step(abs(h - 0.66), 0.09) * step(abs(vBook.y), 0.42);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.42, label * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.42, 0.17), clamp(gilt, 0.0, 1.0) * 0.85);
  bookGilt = clamp(gilt, 0.0, 1.0);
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
gl_FragColor = vec4(outgoingLight * glassNear, glassTint);`;

const DEFINES: Partial<Record<RoomVariant, Record<string, string>>> = { floor: { ROOM_FLOOR: "" }, paving: { ROOM_FLOOR: "", ROOM_JOINTS: "" }, glass: { ROOM_GLASS: "" }, shelf: { ROOM_SHELF: "" }, book: { ROOM_SHELF: "", ROOM_BOOK: "" } };

/** Standart PBR malzemesini katın ışığına bağlar. Aynı türdeki malzemeler bütün katlarda tek programı paylaşır. */
export function patchRoomMaterial(material: Material, uniforms: RoomUniforms, variant: RoomVariant) {
  material.defines = { ...material.defines, ...DEFINES[variant] };
  material.customProgramCacheKey = () => `oda-${variant}`;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", VERTEX_HEAD).replace("#include <project_vertex>", VERTEX_TAIL);
    let fragment = shader.fragmentShader.replace("#include <common>", FRAGMENT_HEAD).replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>${DISSOLVE}`);
    if (variant === "light") {
      shader.vertexShader = shader.vertexShader.replace("varying vec3 vRoom;", "varying vec3 vRoom;\nattribute vec2 aMeta;\nuniform float uSwitch[6];\nvarying float vPower;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPower = uSwitch[int(aMeta.y + 0.5)];");
      fragment = fragment.replace("varying vec3 vRoom;", "varying vec3 vRoom;\nvarying float vPower;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vPower;");
    } else {
      fragment = fragment.replace("#include <lights_fragment_begin>", LIGHTS).replace("#include <aomap_fragment>", OCCLUSION);
    }
    if (variant === "book") {
      shader.vertexShader = shader.vertexShader.replace("varying vec3 vRoom;", "varying vec3 vRoom;\nattribute vec2 aBook;\nvarying vec4 vBook;").replace("#include <begin_vertex>", BOOK_VERTEX);
      fragment = fragment.replace("varying vec3 vRoom;", "varying vec3 vRoom;\nvarying vec4 vBook;\nfloat bookGilt = 0.0;").replace("#include <color_fragment>", BOOK_FRAGMENT)
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.85, bookGilt);\nroughnessFactor = mix(roughnessFactor, 0.34, bookGilt);");
    }
    if (variant === "paving") fragment = fragment.replace("#include <color_fragment>", PAVING_JOINTS);
    if (variant === "glass") fragment = fragment.replace("#include <opaque_fragment>", GLASS_OUTPUT).replace("#include <premultiplied_alpha_fragment>", "");
    shader.fragmentShader = fragment;
  };
}
