import { DoubleSide, ShaderMaterial } from "three";
import { CUT_GLSL, NOISE_GLSL, OUTPUT_GLSL, SCENE_GLSL, type SceneUniforms } from "./common";
import { DITHER_GLSL } from "./room";

/** Gündüz güneşle, gece dipten amber ışıkla aydınlanan zeytinler. aMeta.y: 0 kabuk, 1 yaprak, 2 taş, 3 toprak. */
export const createFoliageMaterial = (uniforms: SceneUniforms) =>
  new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    vertexColors: true,
    vertexShader: /* glsl */ `
      ${CUT_GLSL}
      uniform float uTime;
      attribute vec2 aMeta;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec2 vTone;
      flat varying float vKind;
      varying float vHeight;
      varying float vLift;
      void main() {
        vec3 p = position;
        vec4 origin = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float isLeaf = step(0.5, aMeta.y) * step(aMeta.y, 1.5);
        p.xz += sin(uTime * 0.8 + origin.x + p.y * 1.3 + p.x * 4.0) * 0.012 * p.y * isLeaf;
        vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
        /* Çatıdaki saksılar, altlarındaki kat kesilince çatıyla birlikte kalkar. */
        float above = step(uCut.x, origin.y);
        world.y += above * uCut.y;
        vLift = above * uCut.z;
        vWorld = world.xyz;
        vNormalW = normalize(mat3(instanceMatrix) * normal);
        vKind = aMeta.y;
        vTone = color.rg;
        vHeight = position.y;
        gl_Position = vLift > 0.999 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${SCENE_GLSL}
      ${NOISE_GLSL}
      ${DITHER_GLSL}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec2 vTone;
      flat varying float vKind;
      varying float vHeight;
      varying float vLift;
      void main() {
        if (vLift > 0.001 && dissolveNoise(gl_FragCoord.xy) < vLift) discard;
        vec3 normal = normalize(vNormalW);
        vec3 albedo;
        float isLeaf = step(0.5, vKind) * step(vKind, 1.5);
        if (vKind < 0.5) albedo = vec3(0.19, 0.145, 0.105) * (0.65 + 0.7 * noise2(vec2(vWorld.x * 21.0 + vWorld.z * 17.0, vWorld.y * 7.0)));
        else if (vKind < 1.5) {
          albedo = mix(vec3(0.072, 0.098, 0.044), vec3(0.235, 0.265, 0.190), (gl_FrontFacing ? 0.12 : 0.62) * (0.5 + 0.5 * vTone.y)) * vTone.x;
          /* Tacın içi dışından koyudur. */
          albedo *= 0.55 + 0.45 * smoothstep(-0.4, 0.8, normal.y);
        } else if (vKind < 2.5) albedo = vec3(0.50, 0.455, 0.385) * (0.85 + 0.25 * noise2(vWorld.xz * 9.0 + vWorld.y * 14.0));
        else albedo = vec3(0.045, 0.032, 0.022);
        float facing = dot(normal, uSunDirection);
        float direct = mix(max(facing, 0.0), 0.35 + 0.65 * max(facing, 0.0), isLeaf);
        /* Yaprağın arkasından süzülen güneş. */
        vec3 through = vec3(0.55, 0.62, 0.14) * isLeaf * pow(max(dot(normalize(vWorld - cameraPosition), uSunDirection), 0.0), 3.0) * 0.55;
        vec3 color = albedo * (uSky * (0.85 + 0.45 * normal.y) * mix(1.0, 1.7, uNight) + uSunColor * direct) + albedo * uSunColor * through * 3.0;
        float under = max(0.0, 0.55 - normal.y * 0.6) * exp(-max(vHeight - 0.9, 0.0) * 0.8);
        vec3 fromTower = normalize(vec3(-vWorld.x, 8.0, -vWorld.z));
        float warm = max(dot(normal, fromTower), 0.0) * 0.42;
        color += albedo * vec3(1.0, 0.60, 0.26) * (under * 1.5 + warm * 0.9 * uGlow[1]) * uNight;
        gl_FragColor = vec4(applyHaze(color, vWorld), 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
