import { AdditiveBlending, ShaderMaterial } from "three";
import { graded, toVector } from "../palette";
import { NOISE_GLSL, OUTPUT_GLSL, SCENE_GLSL, type SceneUniforms } from "./common";

/** Bütün binalar tek InstancedMesh; pencereler gerçek metre ölçüsünde gölgelendiricide açılır. */
export const createCityMaterial = (uniforms: SceneUniforms) =>
  new ShaderMaterial({
    uniforms: { ...uniforms, uFacade: { value: toVector(graded("#1a2538")) } },
    vertexShader: /* glsl */ `
      attribute vec2 aStyle;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec2 vFace;
      flat varying vec2 vSize;
      flat varying vec2 vStyle;
      void main() {
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vNormalW = normalize(mat3(instanceMatrix) * (normal / (size * size)));
        vec3 metres = position * size;
        bool alongX = abs(normal.z) > 0.5;
        bool isRoof = normal.y > 0.5;
        vFace = isRoof ? metres.xz + size.xz * 0.5 : vec2((alongX ? metres.x : metres.z) + (alongX ? size.x : size.z) * 0.5, metres.y);
        vSize = isRoof ? size.xz : vec2(alongX ? size.x : size.z, size.y);
        vStyle = vec2(aStyle.x + (alongX ? 0.0 : 0.113) + (normal.x + normal.z > 0.0 ? 0.0 : 0.271), aStyle.y);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${SCENE_GLSL}
      ${NOISE_GLSL}
      uniform vec3 uFacade;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec2 vFace;
      flat varying vec2 vSize;
      flat varying vec2 vStyle;
      void main() {
        float seed = vStyle.x;
        float id = fract(floor(seed * 1000.0) * 0.0713);
        vec3 normal = normalize(vNormalW);
        float moon = max(dot(normal, normalize(vec3(-0.55, 0.45, -0.35))), 0.0);
        vec3 color = uFacade * (0.55 + 0.35 * id + 0.75 * moon);
        float fromTop = normal.y > 0.5 ? 9.0 : vSize.y - vFace.y;

        if (normal.y > 0.5) {
          /* Teras: parapet, membran şeritleri ve birkaç aydınlık çatı feneri. */
          vec2 edge = min(vFace, vSize - vFace);
          float parapet = 1.0 - smoothstep(0.25, 0.55, min(edge.x, edge.y));
          float seams = smoothstep(0.42, 0.5, abs(fract(vFace.x / 2.4) - 0.5)) * (1.0 - smoothstep(0.1, 0.4, fwidth(vFace.x)));
          color = uFacade * (0.34 + 0.12 * noise2(vFace * 0.6 + id * 30.0) - 0.07 * seams + 0.42 * parapet);
          vec2 lantern = abs(vFace - vSize * vec2(0.3 + 0.4 * id, 0.5)) - vec2(1.3, 0.7);
          float glow = 1.0 - smoothstep(-0.1, 0.1, max(lantern.x, lantern.y));
          color += vec3(0.80, 0.44, 0.17) * glow * step(0.62, fract(id * 9.1)) * step(6.0, min(vSize.x, vSize.y)) * 0.55;
        } else if (vStyle.y > 0.5) {
          float style = fract(id * 5.7);
          float columns = max(1.0, floor(vSize.x / mix(1.5, 2.4, id)));
          vec2 cell = vec2(vFace.x / vSize.x * columns, vFace.y / 2.9);
          vec2 wid = floor(cell), f = fract(cell);
          vec2 aa = fwidth(cell);
          vec2 margin = style < 0.4 ? vec2(0.24, 0.27) : (style < 0.72 ? vec2(0.04, 0.30) : vec2(0.13, 0.07));
          vec2 inside = smoothstep(margin - aa, margin + aa, f) * smoothstep(margin - aa, margin + aa, 1.0 - f);
          float pane = inside.x * inside.y;
          float occupancy = mix(0.03, 0.20, pow(fract(id * 3.3), 1.5)) * mix(0.6, 1.2, smoothstep(12.0, 30.0, vSize.y));
          float floorOn = step(0.955, hash21(vec2(wid.y, seed * 91.0)));
          float random = hash21(wid + floor(seed * 977.0));
          float on = max(step(1.0 - occupancy, random), floorOn * step(0.22, random));
          on *= step(1.1, fromTop) * step(0.8, vFace.y);
          float tone = hash21(wid + 4.7 + seed * 31.0);
          vec3 lamp = mix(vec3(0.82, 0.38, 0.13), vec3(0.92, 0.58, 0.26), tone);
          lamp = mix(lamp, vec3(0.50, 0.62, 0.78), step(0.93, tone));
          float strength = 0.22 + 0.95 * pow(hash21(wid + 11.0 + seed * 13.0), 2.0);
          float far = smoothstep(0.22, 0.62, max(aa.x, aa.y));
          vec3 lit = lamp * strength * (0.7 + 0.5 * f.y);
          vec3 sharp = mix(color * 0.58, lit, on);
          color = mix(mix(color, sharp, pane), color + vec3(0.72, 0.40, 0.16) * occupancy * 0.42 * (0.55 + 0.9 * noise2(cell * 0.21 + seed * 40.0)), far);
        }
        /* Çatı kenarında gökyüzünden, tabanda caddeden gelen ışık. */
        color += uHaze * 0.55 * exp(-max(fromTop, 0.0) * 1.6) * step(normal.y, 0.5);
        color += uStreet * 0.045 * exp(-vWorld.y * 0.16);
        gl_FragColor = vec4(applyHaze(color, vWorld), 1.0);
        ${OUTPUT_GLSL}
      }`,
  });

/** Uzak ışık noktaları: ekranda en az bir piksel kalır, sise karışır. */
export const createCityLightMaterial = (uniforms: SceneUniforms) =>
  new ShaderMaterial({
    uniforms: { ...uniforms, uPixelScale: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      ${SCENE_GLSL}
      attribute vec3 aColor;
      attribute vec2 aLight;
      uniform float uPixelScale;
      varying vec3 vColor;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec4 view = viewMatrix * world;
        gl_Position = projectionMatrix * view;
        float size = aLight.x * 900.0 * uPixelScale / -view.z;
        gl_PointSize = max(size, 2.0);
        float dim = min(1.0, (size * size) / 4.0);
        float blink = aLight.y > 0.0 ? smoothstep(0.55, 1.0, sin(uTime * 1.7 + aLight.y * 40.0)) * 1.5 : 1.0;
        float seen = 1.0 - exp(-pow(distance(world.xyz, cameraPosition) * uHazeDensity * 0.82, 2.0));
        vColor = aColor * blink * dim * (1.0 - seen) * 1.7;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor * pow(max(1.0 - d, 0.0), 1.6), 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
