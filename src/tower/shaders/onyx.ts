/**
 * Arkadan aydınlatmalı oniks: bükülmüş gürültüden damarlar, iki katman arasındaki kaymadan taş derinliği,
 * kenarlarda ışığın ulaşamadığı koyuluk. Parlaklık saatle gelir (uOnyx).
 */
export const ONYX_GLSL = /* glsl */ `
uniform float uOnyx;
vec3 onyxGlow(vec2 uv, vec3 world, vec3 eye) {
  vec3 toEye = normalize(eye - world);
  vec2 around = normalize(world.xz);
  float slant = dot(toEye, vec3(-around.y, 0.0, around.x));
  vec2 p = vec2(uv.x * 2.3, uv.y * 2.5) + floor(world.y / 7.0) * 3.7;
  vec2 warp = vec2(fbm(p * 1.15 + 3.1), fbm(p * 1.15 + 11.7));
  /* Arka katman bakış açısıyla kayar: ışık taşın içinden geliyormuş gibi durur. */
  vec2 deep = p + vec2(slant * 0.16, toEye.y * 0.10);
  float cloud = fbm(deep * 1.4 + warp * 2.4);
  float band = fbm(vec2(p.x * 0.7 + p.y * 1.9, p.y * 0.9 - p.x * 0.5) + warp * 1.9);
  float dark = 1.0 - smoothstep(0.0, 0.055, abs(band - 0.47));
  float pale = 1.0 - smoothstep(0.0, 0.035, abs(cloud - 0.56));
  vec3 color = mix(vec3(0.30, 0.095, 0.016), vec3(0.80, 0.36, 0.062), smoothstep(0.22, 0.62, cloud));
  color = mix(color, vec3(1.0, 0.68, 0.27), smoothstep(0.50, 0.80, cloud + band * 0.25) * 0.85);
  color = mix(color, vec3(0.16, 0.040, 0.008), dark * 0.72);
  color += vec3(0.55, 0.38, 0.17) * pale * 0.55;
  vec2 edge = min(uv, 1.0 - uv);
  float vignette = smoothstep(0.0, 0.20, edge.x) * smoothstep(0.0, 0.16, edge.y);
  float lamps = 0.82 + 0.18 * sin(uv.x * 18.8) * sin(uv.y * 12.5);
  return color * (0.20 + 0.80 * vignette) * lamps * uOnyx;
}
`;
