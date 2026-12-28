import { BackSide, ShaderMaterial } from "three";
import { NOISE_GLSL, OUTPUT_GLSL, SCENE_GLSL, type SceneUniforms } from "./common";

export const createSkyMaterial = (uniforms: SceneUniforms) =>
  new ShaderMaterial({
    uniforms,
    side: BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        vec4 clip = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: /* glsl */ `
      ${SCENE_GLSL}
      ${NOISE_GLSL}
      varying vec3 vDirection;
      void main() {
        vec3 dir = normalize(vDirection);
        float up = max(dir.y, 0.0);
        vec3 color = mix(uHaze, uHorizon, smoothstep(0.0, 0.16, up));
        color = mix(color, uZenith, smoothstep(0.10, 0.62, up));

        /* Şehrin ufka vuran ışığı: her yönde aynı değil. */
        float azimuth = atan(dir.z, dir.x);
        float patch1 = 0.55 + 0.45 * sin(azimuth * 2.0 + 0.7) * sin(azimuth * 3.0 + 2.1);
        color += uStreet * 0.050 * patch1 * exp(-up * 13.0);

        /* Alttan aydınlanan ince bulutlar. */
        vec2 plane = dir.xz / (up + 0.16);
        float cloud = smoothstep(0.42, 0.86, fbm(plane * 1.15 + vec2(uTime * 0.0035, 3.0)));
        float band = smoothstep(0.03, 0.16, up) * (1.0 - smoothstep(0.42, 0.80, up));
        color = mix(color, uHaze * 1.55 + uStreet * 0.012, cloud * band * 0.42);

        /* Seyrek yıldız. */
        vec2 cell = vec2(azimuth * 90.0, dir.y * 160.0);
        float seed = hash21(floor(cell));
        float star = step(0.9925, seed) * smoothstep(0.26, 0.02, length(fract(cell) - 0.5));
        color += vec3(0.75, 0.85, 1.0) * star * 0.32 * smoothstep(0.18, 0.5, up) * (1.0 - cloud) * (0.7 + 0.3 * sin(uTime * 1.3 + seed * 900.0));

        gl_FragColor = vec4(color, 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
