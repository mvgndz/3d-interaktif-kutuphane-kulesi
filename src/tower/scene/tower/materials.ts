import { Color, CustomBlending, DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, type Material } from "three";
import { HEX } from "../palette";
import { CUT_GLSL, GLOW_SLOTS, SAFE_COLOR_GLSL, SKY_GLSL, type SceneUniforms } from "../shaders/common";
import { DITHER_GLSL } from "../shaders/room";
import type { TextureLibrary } from "../textures/library";
import { FLOOR_HEIGHT, PODIUM_HEIGHT, SLAB_THICKNESS } from "./profile";

const VERTEX_HEAD = /* glsl */ `#include <common>
attribute vec2 aMeta;
uniform float uGlow[${GLOW_SLOTS}];
uniform float uSwap[${GLOW_SLOTS}];
${CUT_GLSL}
varying float vTowerLift;
varying float vTowerSwap;
varying float vTowerGlow;
varying float vTowerFloor;
varying float vTowerKind;
varying vec3 vTowerWorld;
varying float vTowerCut;`;

const VERTEX_BODY = /* glsl */ `#include <begin_vertex>
vTowerFloor = aMeta.x;
vTowerKind = aMeta.y;
vTowerGlow = uGlow[int(aMeta.x + 0.5)];
vTowerSwap = uSwap[int(aMeta.x + 0.5)];
/* Kesilen katın dikmeleri (tür 1) kalkmaz, kesit düzleminde biter; üstündeki her şey çatıyla yükselir. */
float towerAbove = step(uCut.x - 0.001, position.y) * (1.0 - step(0.5, aMeta.y) * step(aMeta.y, 1.5) * step(abs(aMeta.x - uCut.w), 0.5));
vTowerLift = towerAbove * uCut.z;
transformed.y += towerAbove * uCut.y;
vTowerWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vTowerCut = towerAbove > 0.5 ? -1.0 : 1.0;`;

const VERTEX_END = /* glsl */ `#include <project_vertex>
if (vTowerLift > 0.999) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`;

const FRAGMENT_HEAD = /* glsl */ `#include <common>
${DITHER_GLSL}
${CUT_GLSL}
${SKY_GLSL}
uniform float uLamp;
varying float vTowerLift;
varying float vTowerCut;
varying float vTowerSwap;
varying float vTowerGlow;
varying float vTowerKind;
varying float vTowerFloor;
varying vec3 vTowerWorld;`;

const FRAGMENT_CUT = /* glsl */ `#include <clipping_planes_fragment>
if (vTowerLift > 0.001 && dissolveNoise(gl_FragCoord.xy) < vTowerLift) discard;
if (vTowerCut > 0.5 && vTowerWorld.y > uClip) discard;`;

/** Yansıma haritası geceden kalır; gündüzün göğü aynı yönden analitik olarak eklenir, harita yeniden çekilmez. */
const FRAGMENT_SKY = /* glsl */ `#include <lights_fragment_maps>
{
  float day = 1.0 - uNight;
  vec3 skyNormal = inverseTransformDirection(geometryNormal, viewMatrix);
  vec3 skyRay = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
  vec3 mirrored = mix(uSky * 0.34 + uSunColor * 0.10, skyColor(vec3(skyRay.x, max(skyRay.y, 0.02), skyRay.z)), smoothstep(-0.10, 0.06, skyRay.y));
  radiance = radiance * mix(0.22, 1.0, uNight) + mirrored * day * SKY_GAIN;
  iblIrradiance = iblIrradiance * mix(0.3, 1.0, uNight) + uSky * (0.62 + 0.38 * skyNormal.y) * day * 2.3;
  #ifdef USE_CLEARCOAT
  clearcoatRadiance = clearcoatRadiance * mix(0.22, 1.0, uNight) + mirrored * day * 0.6;
  #endif
}`;

/** Standart malzemeye kat bilgisini taşır; ışık şeritlerinin metale vuran payı burada eklenir. */
function patch(material: MeshStandardMaterial, uniforms: SceneUniforms, key: string, edit: (fragment: string) => string) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", VERTEX_HEAD).replace("#include <begin_vertex>", VERTEX_BODY).replace("#include <project_vertex>", VERTEX_END);
    shader.fragmentShader = edit(shader.fragmentShader.replace("#include <common>", FRAGMENT_HEAD).replace("#include <clipping_planes_fragment>", FRAGMENT_CUT).replace("#include <lights_fragment_maps>", FRAGMENT_SKY).replace("#include <opaque_fragment>", `${SAFE_COLOR_GLSL}\n#include <opaque_fragment>`));
  };
  material.customProgramCacheKey = () => key;
}

export type TowerMaterials = { metal: MeshStandardMaterial; stone: MeshStandardMaterial; glass: MeshPhysicalMaterial; all: Material[]; dispose: () => void };

export function createTowerMaterials(uniforms: SceneUniforms, library: TextureLibrary): TowerMaterials {
  const { roughnessMap, bumpMap } = library.now("brushedMetal");
  const travertine = library.now("travertine");

  // Pürüzlülük haritası ortalama 0,8'dir; 0,35 ile çarpınca hedef 0,28 elde edilir.
  const metal = new MeshStandardMaterial({ color: HEX.bronze, metalness: 0.88, roughness: 0.35, roughnessMap, bumpMap, bumpScale: 0.1, envMapIntensity: 1.9, side: DoubleSide });
  metal.defines = { ...metal.defines, SKY_GAIN: "1.15" };
  patch(metal, uniforms, "kule-metal", (fragment) =>
    fragment.replace(
      "#include <emissivemap_fragment>",
      /* glsl */ `#include <emissivemap_fragment>
      /* Arka yüzdeki kanatlar iki kat camın ardında kalır; çizilirse ön cepheyi kafese çevirir. */
      if (vTowerKind > 0.5 && vTowerKind < 1.5 && vTowerFloor > 0.5 && length(cameraPosition.xz) > 13.0 && dot(vTowerWorld.xz, cameraPosition.xz - vTowerWorld.xz) < 0.0 && abs(vTowerFloor - uCut.w) > 0.5) discard;
      if (vTowerKind > 1.5 && dissolveNoise(gl_FragCoord.xy) < vTowerSwap) discard;
      if (vTowerFloor > 0.5) {
        float base = ${PODIUM_HEIGHT.toFixed(2)} + (vTowerFloor - 1.0) * ${FLOOR_HEIGHT.toFixed(2)};
        float below = base + ${(FLOOR_HEIGHT - SLAB_THICKNESS).toFixed(2)} - vTowerWorld.y;
        float above = vTowerWorld.y - base;
        float spill = exp(-max(below, 0.0) * 1.5) * step(-0.05, below) * 0.62 + exp(-max(above, 0.0) * 1.9) * 0.24;
        spill += step(below, -0.02) * 0.05;
        /* Üzerine gelinen katın bronz alnı kendiliğinden parlar. */
        float chosen = smoothstep(1.16, 1.62, vTowerGlow) * step(below, 0.05);
        totalEmissiveRadiance += vec3(1.0, 0.64, 0.30) * diffuseColor.rgb * (spill * vTowerGlow * mix(0.5, 1.0, uNight) * uLamp + chosen * 0.85);
      } else {
        totalEmissiveRadiance += vec3(1.0, 0.64, 0.30) * diffuseColor.rgb * 0.035 * vTowerGlow * uNight;
      }`,
    ),
  );

  const stone = new MeshStandardMaterial({ color: new Color(HEX.travertine).multiplyScalar(1.05), metalness: 0, roughness: 1, ...travertine, bumpScale: 0.25, envMapIntensity: 0.7 });
  stone.defines = { ...stone.defines, SKY_GAIN: "0.5" };
  patch(stone, uniforms, "kule-tas", (fragment) =>
    fragment.replace(
      "#include <emissivemap_fragment>",
      /* glsl */ `#include <emissivemap_fragment>
      float fromAxis = length(vTowerWorld.xz);
      float lobby = vTowerWorld.y < 4.0 ? exp(-abs(fromAxis - 10.5) * 0.24) * 0.78 + 0.04 : 0.07;
      totalEmissiveRadiance += vec3(1.0, 0.70, 0.42) * diffuseColor.rgb * lobby * uTowerLobby * uLamp * mix(0.25, 1.0, uNight);`,
    ).replace("varying vec3 vTowerWorld;", "varying vec3 vTowerWorld;\n#define uTowerLobby vTowerGlow"),
  );

  /**
   * Füme cam. Saydamlık fresnel ile değişir: karşıdan bakınca içerisi görünür, yandan bakınca gece göğü
   * yansır. Yansıma opaklıkla çarpılmaz, bu yüzden harmanlama ön çarpımlıdır; transmission geçişi yoktur.
   */
  const glass = new MeshPhysicalMaterial({
    color: "#0b1220", metalness: 0, roughness: 0.045, ior: 1.52, clearcoat: 0.6, clearcoatRoughness: 0.03, envMapIntensity: 1.7,
    transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  });
  glass.defines = { ...glass.defines, SKY_GAIN: "1.0" };
  patch(glass, uniforms, "kule-cam", (fragment) =>
    fragment
      .replace(
        "#include <normal_fragment_begin>",
        /* glsl */ `#include <normal_fragment_begin>
        /* Levhalar kusursuz hizalı değildir; her cam göğü biraz farklı yansıtır. */
        vec3 paneSeed = fract(sin(floor(vTowerWorld.y / 3.6) * 17.3 + floor(atan(vTowerWorld.z, vTowerWorld.x) * 8.6) * vec3(12.98, 78.23, 37.71)) * 43758.5453) - 0.5;
        normal = normalize(normal + (viewMatrix * vec4(paneSeed * 0.055, 0.0)).xyz);`,
      )
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        if (dissolveNoise(gl_FragCoord.xy) < vTowerSwap) discard;
        float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 4.5);
        float tint = mix(0.13, 0.90, fresnel);
        vec3 paneRay = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
        vec3 paneSky = skyColor(vec3(paneRay.x, max(paneRay.y, 0.015), paneRay.z));
        /* Göğün geniş, yumuşak yansıması: iç mekânın sıcaklığına karşı camın soğuk tonu. */
        float slope = fract(sin(dot(floor(vec2(vTowerWorld.y / 3.6, atan(vTowerWorld.z, vTowerWorld.x) * 6.7)), vec2(41.3, 289.1))) * 43758.5453);
        vec3 skySheen = vec3(0.030, 0.052, 0.098) * (0.05 + 0.34 * slope * slope * slope + 1.7 * fresnel) * uNight;
        skySheen += paneSky * (0.09 + 0.10 * slope + 0.72 * fresnel) * (1.0 - uNight);
        skySheen += uSunColor * pow(max(dot(paneRay, uSunDirection), 0.0), 520.0) * 3.5 * (1.0 - uNight);
        gl_FragColor = vec4(outgoingLight * (0.7 + 0.3 * fresnel) + skySheen, tint);`,
      )
      .replace("#include <premultiplied_alpha_fragment>", ""),
  );

  const all = [metal, stone, glass];
  return {
    metal, stone, glass, all,
    dispose: () => {
      all.forEach((material) => material.dispose());
    },
  };
}
