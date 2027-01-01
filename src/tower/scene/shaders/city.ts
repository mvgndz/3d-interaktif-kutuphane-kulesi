import { AdditiveBlending, ShaderMaterial } from "three";
import { NOISE_GLSL, OUTPUT_GLSL, SCENE_GLSL, type SceneUniforms } from "./common";

/** Bütün binalar tek InstancedMesh; pencereler gerçek metre ölçüsünde gölgelendiricide açılır. */
export const createCityMaterial = (uniforms: SceneUniforms) =>
  new ShaderMaterial({
    uniforms,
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
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec2 vFace;
      flat varying vec2 vSize;
      flat varying vec2 vStyle;
      void main() {
        float seed = vStyle.x;
        float id = fract(floor(seed * 1000.0) * 0.0713);
        vec3 normal = normalize(vNormalW);
        /* Kireçtaşı, tuğla ve beton tonları; alçak güneşte sokak dipleri gölgede kalır. */
        vec3 albedo = mix(mix(vec3(0.40, 0.38, 0.36), vec3(0.58, 0.50, 0.41), fract(id * 7.3)), vec3(0.44, 0.31, 0.24), step(0.82, fract(id * 11.9)) * 0.8);
        albedo = mix(albedo, vec3(0.42, 0.47, 0.56), uNight * 0.8);
        float shadeTop = (1.0 - clamp(uSunDirection.y * 1.7, 0.0, 0.94)) * (15.0 + 13.0 * noise2(vWorld.xz * 0.021 + 3.0));
        float open = smoothstep(shadeTop * 0.72, shadeTop, vWorld.y);
        float sunlit = max(dot(normal, uSunDirection), 0.0) * open;
        vec3 light = uSky * (0.62 + 0.38 * normal.y + 0.25 * id) + uSunColor * sunlit;
        vec3 color = albedo * light;
        float fromTop = normal.y > 0.5 ? 9.0 : vSize.y - vFace.y;

        if (normal.y > 0.5) {
          /* Teras: parapet, membran şeritleri ve birkaç aydınlık çatı feneri. */
          vec2 edge = min(vFace, vSize - vFace);
          float parapet = 1.0 - smoothstep(0.25, 0.55, min(edge.x, edge.y));
          float seams = smoothstep(0.42, 0.5, abs(fract(vFace.x / 2.4) - 0.5)) * (1.0 - smoothstep(0.1, 0.4, fwidth(vFace.x)));
          color = albedo * light * (0.62 + 0.2 * noise2(vFace * 0.6 + id * 30.0) - 0.1 * seams + 0.3 * parapet);
          vec2 lantern = abs(vFace - vSize * vec2(0.3 + 0.4 * id, 0.5)) - vec2(1.3, 0.7);
          float glow = 1.0 - smoothstep(-0.1, 0.1, max(lantern.x, lantern.y));
          color += vec3(0.80, 0.44, 0.17) * glow * step(0.62, fract(id * 9.1)) * step(6.0, min(vSize.x, vSize.y)) * 0.55 * uNight;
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
          on *= step(1.1, fromTop) * step(0.8, vFace.y) * smoothstep(0.0, 0.5, uNight - 0.55 * hash21(wid + 2.3 + seed * 17.0) * (1.0 - uNight));
          float tone = hash21(wid + 4.7 + seed * 31.0);
          vec3 lamp = mix(vec3(0.82, 0.38, 0.13), vec3(0.92, 0.58, 0.26), tone);
          lamp = mix(lamp, vec3(0.50, 0.62, 0.78), step(0.93, tone));
          float strength = 0.22 + 0.95 * pow(hash21(wid + 11.0 + seed * 13.0), 2.0);
          float far = smoothstep(0.22, 0.62, max(aa.x, aa.y));
          vec3 lit = lamp * strength * (0.7 + 0.5 * f.y);
          vec3 glassRay = reflect(normalize(vWorld - cameraPosition), normal);
          vec3 paneSky = skyColor(vec3(glassRay.x, abs(glassRay.y) * 0.8 + 0.06, glassRay.z));
          float glint = pow(max(dot(glassRay, uSunDirection), 0.0), 340.0) * open;
          vec3 unlit = mix(paneSky * (0.20 + 0.26 * hash21(wid + 8.1)) + albedo * uSky * 0.10, color * 0.58, smoothstep(0.55, 1.0, uNight)) + uSunColor * glint * 2.2 * (1.0 - uNight);
          vec3 sharp = mix(unlit, lit * mix(0.8, 1.0, uNight), on);
          color = mix(mix(color, sharp, pane), color * mix(0.84, 1.0, uNight) + paneSky * 0.07 * (1.0 - uNight) + uNight * vec3(0.72, 0.40, 0.16) * occupancy * 0.42 * (0.55 + 0.9 * noise2(cell * 0.21 + seed * 40.0)), far);
        }
        /* Çatı kenarında gökyüzünden, tabanda caddeden gelen ışık. */
        color += uHaze * 0.55 * uNight * exp(-max(fromTop, 0.0) * 1.6) * step(normal.y, 0.5);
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
        vColor = aColor * blink * dim * (1.0 - seen) * 1.7 * smoothstep(0.02, 0.85, uNight);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor * pow(max(1.0 - d, 0.0), 1.6), 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
