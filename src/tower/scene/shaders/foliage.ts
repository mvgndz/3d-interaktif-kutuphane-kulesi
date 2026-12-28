import { ShaderMaterial } from "three";
import { NOISE_GLSL, OUTPUT_GLSL, SCENE_GLSL, type SceneUniforms } from "./common";

/** Alttan amber ışıkla aydınlanan ağaçlar. aMeta.y: 0 gövde, 1 yaprak. */
export const createFoliageMaterial = (uniforms: SceneUniforms) =>
  new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute vec2 aMeta;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vLeaf;
      varying float vHeight;
      void main() {
        vec3 p = position;
        vec4 origin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        p.xz += sin(uTime * 0.7 + origin.x + p.y * 1.3) * 0.025 * p.y * aMeta.y;
        vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        vNormalW = normalize(mat3(instanceMatrix) * normal);
        vLeaf = aMeta.y;
        vHeight = position.y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${SCENE_GLSL}
      ${NOISE_GLSL}
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vLeaf;
      varying float vHeight;
      void main() {
        vec3 normal = normalize(vNormalW);
        float clump = noise2(vWorld.xy * 4.2) * noise2(vWorld.zy * 4.6 + 7.0) * 2.4;
        vec3 leaf = vec3(0.030, 0.043, 0.022), bark = vec3(0.070, 0.045, 0.028);
        vec3 albedo = mix(bark, leaf * (0.45 + clump), vLeaf);
        float under = max(0.0, 0.42 - normal.y * 0.72) * exp(-max(vHeight - 1.3, 0.0) * 0.85);
        vec3 fromTower = normalize(vec3(-vWorld.x, 8.0, -vWorld.z));
        float warm = max(dot(normal, fromTower), 0.0) * 0.42;
        vec3 color = albedo * (uHaze * 2.6 * (0.6 + 0.4 * normal.y) + vec3(1.0, 0.60, 0.26) * (under * 2.1 + warm * 1.5 * uGlow[1]));
        gl_FragColor = vec4(applyHaze(color, vWorld), 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
