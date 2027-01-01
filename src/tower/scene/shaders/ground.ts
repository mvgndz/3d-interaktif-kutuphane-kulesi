import { ShaderMaterial } from "three";
import { AVENUE_EVERY, BLOCK, BRIDGE, CITY_ANGLE, PLAZA_RADIUS, STREET } from "../skyline/layout";
import { FLOOR_HEIGHT, PODIUM_HEIGHT } from "../tower/profile";
import { NOISE_GLSL, OUTPUT_GLSL, SCENE_GLSL, type SceneUniforms } from "./common";

/**
 * Tek düzlem; meydan, havuz, sokak ağı ve trafik gölgelendiricide çizilir. Kulenin ıslak zemindeki
 * yansıması ikinci bir çizim geçişi istemez: bakış ışını kule silindiriyle analitik kesiştirilir.
 */
export const createGroundMaterial = (uniforms: SceneUniforms, floorCount: number, roofY: number) =>
  new ShaderMaterial({
    uniforms,
    defines: {
      PLAZA: PLAZA_RADIUS.toFixed(2), BLOCK: BLOCK.toFixed(2), STREET: STREET.toFixed(2), AVENUE_EVERY: AVENUE_EVERY.toFixed(1),
      CITY_COS: Math.cos(CITY_ANGLE).toFixed(6), CITY_SIN: Math.sin(CITY_ANGLE).toFixed(6),
      PODIUM_H: PODIUM_HEIGHT.toFixed(3), FLOOR_H: FLOOR_HEIGHT.toFixed(3), FLOORS: floorCount.toFixed(1), ROOF: roofY.toFixed(3),
      BRIDGE_X: BRIDGE.from.x.toFixed(2), BRIDGE_Z: BRIDGE.from.z.toFixed(2), BRIDGE_DX: (BRIDGE.to.x - BRIDGE.from.x).toFixed(2), BRIDGE_DZ: (BRIDGE.to.z - BRIDGE.from.z).toFixed(2),
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${SCENE_GLSL}
      ${NOISE_GLSL}
      varying vec3 vWorld;

      vec3 towerLight(vec3 origin, vec3 ray, float blur) {
        float a = dot(ray.xz, ray.xz), b = dot(origin.xz, ray.xz), c = dot(origin.xz, origin.xz) - 78.0;
        float disc = b * b - a * c;
        float soft = blur * 40.0 + 24.0;
        float edge = smoothstep(-soft, soft, disc / max(a, 1e-4));
        float t = (-b - sqrt(max(disc, 0.0))) / max(a, 1e-4);
        if (t < 0.0) return vec3(0.0);
        /* Dalgalı su görüntüyü dikeyde sıkıştırır: birkaç kat birden havuza sığar. */
        float y = PODIUM_H * 0.4 + (origin.y + ray.y * t) * 2.6;
        float local = (y - PODIUM_H) / FLOOR_H;
        float level = floor(local), rise = local - level;
        if (level >= FLOORS) return uStreet * 0.02 * edge * step(y, ROOF + 7.0);
        vec3 bronze = (vec3(0.34, 0.25, 0.15) * uSky + vec3(0.40, 0.28, 0.15) * uSunColor * max(dot(normalize(vec3(origin.xz + ray.xz * t, 0.0).xzy), uSunDirection), 0.0)) * (1.0 - uNight);
        level = max(level, 0.0);
        rise = local < 0.0 ? min(-local, 0.5) : rise;
        float glow = uGlow[int(level) + 1];
        float strip = exp(-pow((min(rise, 1.0 - rise)) / (0.035 + blur * 0.12), 2.0)) * 1.25 / (1.0 + blur * 3.0);
        float room = 0.17 + 0.17 * smoothstep(0.3, 1.0, rise);
        return uLamp * vec3(1.0, 0.60, 0.26) * (room * 1.15 + strip) * glow * edge * (1.0 - smoothstep(ROOF * 0.55, ROOF * 1.25, y) * 0.55) + bronze * edge;
      }

      /* Kulenin güneşe göre yere düşen gölgesi: silindirle analitik kesişim, ek çizim geçişi yok. */
      float towerShade(vec3 p) {
        vec2 away = normalize(uSunDirection.xz + 1e-5);
        float along = dot(p.xz, away), across = length(p.xz - away * along);
        float height = -along * uSunDirection.y / max(length(uSunDirection.xz), 1e-3);
        float soft = 0.25 + 0.03 * max(-along, 0.0);
        float inside = (1.0 - smoothstep(9.2 - soft, 9.2 + soft, across)) * step(along, 2.0);
        return 1.0 - inside * (1.0 - smoothstep(ROOF - 2.0, ROOF + 6.0, height)) * 0.94;
      }

      /* Gidiş geliş ışıkları: dur kalk değil, uzun pozlama hissinde akan izler. */
      float flow(float along, float speed, float seed) {
        float x = along * 0.021 - uTime * speed + seed * 13.0;
        float wave = 0.5 + 0.5 * sin(x * 6.2831) * sin(x * 2.71 + seed * 5.0);
        return 0.30 + 0.95 * pow(wave, 3.0);
      }

      void main() {
        vec3 view = vWorld - cameraPosition;
        float dist = length(view);
        vec3 ray = view / dist;
        float r = length(vWorld.xz);
        vec3 color;

        if (r < PLAZA + 6.0) {
          float angle = atan(vWorld.z, vWorld.x);
          float walk = 1.0 - smoothstep(2.05, 2.2, abs(vWorld.x)) ;
          walk *= step(0.0, vWorld.z);
          float pool = smoothstep(15.6, 15.7, r) * (1.0 - smoothstep(35.0, 35.15, r)) * (1.0 - walk);
          float fade = 1.0 / (1.0 + dist * 0.012);

          /* Granit plak derzleri. */
          float ringId = floor(r / 1.6);
          vec2 slab = vec2(r / 1.6, angle * floor(ringId * 3.2 + 6.0) / 3.14159);
          vec2 joint = abs(fract(slab) - 0.5);
          vec2 line = smoothstep(vec2(0.5) - vec2(0.02) - fwidth(slab) * 1.2, vec2(0.5), joint);
          float seam = max(line.x, line.y) * (1.0 - smoothstep(0.15, 0.5, max(fwidth(slab.x), fwidth(slab.y))));
          float tone = 0.8 + 0.4 * hash21(vec2(ringId, floor(slab.y)));
          float shade = towerShade(vWorld);
          vec3 light = uSky * 0.95 + uSunColor * max(uSunDirection.y, 0.0) * shade * 1.25 + uSunColor * 0.06 * shade;
          vec3 granite = mix(vec3(0.46, 0.42, 0.37), vec3(0.50, 0.55, 0.64), uNight);
          vec3 stone = granite * light * tone * (1.0 - 0.5 * seam);

          vec2 drift = vec2(noise2(vWorld.xz * vec2(0.9, 1.6) + uTime * 0.22), noise2(vWorld.xz * vec2(1.3, 0.8) - uTime * 0.19 + 9.0)) - 0.5;
          drift += 0.6 * (vec2(noise2(vWorld.xz * 3.1 - uTime * 0.4), noise2(vWorld.xz * 2.7 + uTime * 0.35 + 5.0)) - 0.5);
          vec2 rough = vec2(noise2(vWorld.xz * 5.0), noise2(vWorld.xz * 5.0 + 31.0)) - 0.5;
          vec3 normal = normalize(vec3(mix(rough * 0.085, drift * 0.045 * clamp(dist / 85.0, 0.3, 1.0), pool), 1.0).xzy);
          vec3 bounce = reflect(ray, normal);
          bounce.y = abs(bounce.y);
          float fresnel = 0.05 + 0.95 * pow(1.0 - clamp(dot(-ray, normal), 0.0, 1.0), 4.0);
          float wet = smoothstep(0.35, 0.75, fbm(vWorld.xz * 0.11 + 4.0));
          vec3 tower = towerLight(vWorld, bounce, mix(mix(0.85, 0.45, wet), 0.42, pool));
          float covered = clamp(dot(tower, vec3(1.2)), 0.0, 1.0) * (1.0 - uNight);
          float glitter = pow(max(dot(bounce, uSunDirection), 0.0), mix(60.0, 420.0, pool)) * shade;
          vec3 mirror = skyColor(bounce) * (1.0 - covered * 0.75) + tower + uSunColor * glitter * mix(0.5, 5.0, pool);
          vec3 water = mix(vec3(0.020, 0.042, 0.052) + uZenith * 0.10, uZenith * 0.45, uNight) + mirror * (0.16 + 0.84 * fresnel);
          vec3 paving = stone + mirror * (0.10 + 0.55 * fresnel) * mix(0.45, 1.0, wet) * mix(0.42, 1.0, uNight);
          /* Kuleden dökülen sıcak ışık. */
          paving += vec3(1.0, 0.62, 0.30) * granite * tone * 0.34 * uLamp * uNight * exp(-max(r - 11.5, 0.0) * 0.15) * uGlow[1];
          color = mix(paving, water, pool);
          /* Havuz kenarındaki ışık çizgisi. */
          float rim = exp(-pow((r - 15.5) / (0.05 + fwidth(r) * 0.8), 2.0)) + exp(-pow((r - 35.3) / (0.05 + fwidth(r) * 0.8), 2.0));
          color += uStreet * rim * 1.1 * fade * (1.0 - walk) + (granite * light * 0.5) * rim * (1.0 - uNight) * (1.0 - walk);
        }

        if (r > PLAZA - 6.0) {
          vec2 p = vec2(CITY_COS * vWorld.x + CITY_SIN * vWorld.z, -CITY_SIN * vWorld.x + CITY_COS * vWorld.z);
          vec2 cell = p / BLOCK;
          vec2 id = floor(cell + 0.5);
          vec2 offset = (cell - id) * BLOCK;
          vec2 major = 1.0 - step(0.5, abs(mod(id, AVENUE_EVERY)));
          vec2 half_ = vec2(STREET * 0.5) * (1.0 + major * 0.7);
          vec2 aa = fwidth(p) * 0.7;
          vec2 road = 1.0 - smoothstep(half_ - aa, half_ + aa, abs(offset));
          vec3 ambient = uSky * 0.55 + uSunColor * clamp(uSunDirection.y - 0.12, 0.0, 1.0) * 0.55;
          vec3 city = mix(mix(vec3(0.34, 0.33, 0.31), vec3(0.16, 0.24, 0.12), step(0.80, hash21(floor(cell + 0.5) + 0.37)) * 0.8), vec3(0.34, 0.38, 0.46), uNight) * ambient;
          vec3 asphalt = mix(vec3(0.115, 0.115, 0.12), vec3(0.34, 0.38, 0.46), uNight) * ambient;
          city = mix(city, asphalt, max(road.x, road.y));
          vec2 lampDist = vec2(length(vec2(abs(offset.x) - half_.x, (fract(p.y / 17.0) - 0.5) * 17.0)), length(vec2(abs(offset.y) - half_.y, (fract(p.x / 17.0) - 0.5) * 17.0)));
          vec2 pools = exp(-lampDist * 0.30) * road;
          city += uStreet * (pools.x + pools.y) * 0.20;
          vec2 lane = sign(offset);
          vec2 trail = exp(-pow((abs(offset) - half_ * 0.42) / (0.32 + aa * 0.9), vec2(2.0))) / (1.0 + aa * 0.8);
          vec2 stream = vec2(flow(p.y * lane.x, 0.10 + 0.05 * hash11(id.x), id.x), flow(p.x * lane.y, 0.10 + 0.05 * hash11(id.y + 40.0), id.y + 40.0));
          vec3 head = vec3(1.0, 0.70, 0.38) * smoothstep(0.05, 0.8, uNight), tail = vec3(0.85, 0.20, 0.07) * smoothstep(0.05, 0.8, uNight);
          city += (lane.x > 0.0 ? head : tail) * trail.x * stream.x * (0.10 + 0.85 * major.x) * step(0.01, road.x);
          city += (lane.y > 0.0 ? head : tail) * trail.y * stream.y * (0.10 + 0.85 * major.y) * step(0.01, road.y);
          /* Köprünün altındaki boğaz. */
          vec2 span = vec2(BRIDGE_DX, BRIDGE_DZ);
          float along = dot(vWorld.xz - vec2(BRIDGE_X, BRIDGE_Z), span) / dot(span, span);
          float water = smoothstep(0.035, 0.05, along) * (1.0 - smoothstep(0.95, 0.965, along)) * smoothstep(-226.0, -233.0, vWorld.z);
          if (water > 0.001) {
            vec2 wave = vec2(noise2(vWorld.xz * vec2(0.05, 0.16) + uTime * 0.10), noise2(vWorld.xz * vec2(0.11, 0.07) - uTime * 0.08)) - 0.5;
            vec3 up = normalize(vec3(wave.x * 0.10, 1.0, wave.y * 0.10));
            vec3 off = reflect(ray, up);
            off.y = abs(off.y) + 0.02;
            float lift = 0.05 + 0.95 * pow(1.0 - clamp(dot(-ray, up), 0.0, 1.0), 5.0);
            vec3 sea = mix(vec3(0.03, 0.07, 0.10) * (uSky * 2.0 + 0.05), uZenith * 0.5, uNight) + skyColor(normalize(off)) * lift * 0.82 + uSunColor * pow(max(dot(normalize(off), uSunDirection), 0.0), 120.0) * 1.2;
            city = mix(city, sea, water);
          }
          color = mix(color, city, smoothstep(PLAZA - 1.0, PLAZA + 1.0, r));
        }

        gl_FragColor = vec4(applyHaze(color, vWorld), 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
