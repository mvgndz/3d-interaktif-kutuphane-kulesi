import { BufferGeometry, Float32BufferAttribute, Mesh, type IUniform, type MeshStandardMaterial } from "three";
import type { FloorPlan, Range } from "./plan";

const SAMPLES = 24;
const [COLUMNS, ROWS] = [132, 10];

/** Kapalıyken tam genişlik, toplanınca bunun küçük bir payı. */
const GATHERED = 0.36;

const VERTEX_HEAD = /* glsl */ `
uniform float uTrack[${SAMPLES}];
uniform vec2 uTrackRange;
uniform vec2 uSpan;
uniform vec2 uDrop;
uniform float uGather;
uniform float uSway;
float railRadius(float theta) {
  float at = clamp((theta - uTrackRange.x) / uTrackRange.y, 0.0, 1.0) * ${(SAMPLES - 1).toFixed(1)};
  int low = int(floor(min(at, ${(SAMPLES - 2).toFixed(1)})));
  return mix(uTrack[low], uTrack[low + 1], at - float(low));
}`;

/** Kumaş her karede açı-yükseklik düzleminden raya asılır; açılıp kapanması tek uniform ister. */
const VERTEX_NORMAL = /* glsl */ `
float along = uv.x, hang = uv.y;
float cover = uSpan.y * mix(1.0, ${GATHERED}, uGather);
float theta = uSpan.x + cover * along;
float phase = along * 6.28318 * 9.0;
float loose = mix(1.0, 0.72, hang);
float depth = mix(0.045, 0.115, uGather) * loose;
float ripple = sin(phase) * depth + sin(phase * 0.5 + 1.3) * depth * 0.28;
float rail = railRadius(theta);
float slope = (cos(phase) * depth * 56.5 + cos(phase * 0.5 + 1.3) * depth * 7.9) / (cover * rail);
vec3 radialOut = vec3(cos(theta), 0.0, sin(theta)), tangent = vec3(-sin(theta), 0.0, cos(theta));
vec3 objectNormal = normalize(-radialOut + tangent * slope);
/* Kıvrımın cama bakan dibi az ışık alır. */
vFold = 0.5 - 0.5 * ripple / (depth * 1.28);`;

const VERTEX_POSITION = /* glsl */ `
float drift = sin(uSway * 0.6 + along * 5.0) * 0.010 * (1.0 - hang);
vec3 transformed = radialOut * (rail - 0.07 + ripple + drift) + vec3(0.0, mix(uDrop.x, uDrop.y, hang), 0.0);`;

function createCloth(length: number, height: number, isReversed: boolean): BufferGeometry {
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= ROWS; row += 1) for (let column = 0; column <= COLUMNS; column += 1) uvs.push(column / COLUMNS, row / ROWS);
  for (let row = 0; row < ROWS; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      const a = row * (COLUMNS + 1) + column;
      const [b, c, d] = [a + 1, a + COLUMNS + 2, a + COLUMNS + 1];
      if (isReversed) indices.push(a, c, b, a, d, c);
      else indices.push(a, b, c, a, c, d);
    }
  }
  const geometry = new BufferGeometry();
  // Konumu gölgelendirici hesaplar; three.js yalnızca köşe sayısını buradan okur.
  geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array((uvs.length / 2) * 3), 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(new Float32Array((uvs.length / 2) * 3), 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.userData.scale = [length, height];
  return geometry;
}

export type Curtain = { side: "left" | "right"; mesh: Mesh; /** 0 kapalı, 1 kenarda toplanmış. */ gather: IUniform<number> };

/** İki yana kayan perde çifti. Her yan ayrı ağdır; Faz 5 yalnızca `gather` değerini canlandırır. */
export function createCurtains({ frame, furniture }: FloorPlan, linen: MeshStandardMaterial): { curtains: Curtain[]; update: (time: number) => void; dispose: () => void } {
  const { from, to, left, right } = furniture.curtains;
  const middle = (from + to) / 2;
  const track = Array.from({ length: SAMPLES }, (_, i) => frame.plumb(from + ((to - from) * i) / (SAMPLES - 1)));
  const sway: IUniform<number> = { value: 0 };
  const base = linen.onBeforeCompile;

  const make = (side: "left" | "right", range: Range): Curtain => {
    const isLeft = range.from < middle;
    const [anchor, reach] = isLeft ? [from, middle - from] : [to, middle - to];
    const gather: IUniform<number> = { value: 1 };
    const material = linen.clone();
    const [length, height] = [Math.abs(reach) * frame.plumb(middle) * 1.7, frame.height - 0.34];
    material.customProgramCacheKey = () => "oda-perde";
    material.onBeforeCompile = (shader, renderer) => {
      base.call(material, shader, renderer);
      Object.assign(shader.uniforms, {
        uTrack: { value: track }, uTrackRange: { value: [from, to - from] }, uSpan: { value: [anchor, reach] },
        uDrop: { value: [frame.y + 0.02, frame.y + frame.height - 0.34] }, uGather: gather, uSway: sway, uCloth: { value: [length, height] },
      });
      shader.vertexShader = shader.vertexShader
        .replace("varying vec3 vRoom;", `varying vec3 vRoom;\nvarying float vFold;\nuniform vec2 uCloth;${VERTEX_HEAD}`)
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = (mapTransform * vec3(uv * uCloth, 1.0)).xy;\nvBumpMapUv = (bumpMapTransform * vec3(uv * uCloth, 1.0)).xy;\nvRoughnessMapUv = (roughnessMapTransform * vec3(uv * uCloth, 1.0)).xy;")
        .replace("#include <beginnormal_vertex>", VERTEX_NORMAL)
        .replace("#include <begin_vertex>", VERTEX_POSITION);
      shader.fragmentShader = shader.fragmentShader
        .replace("varying vec3 vRoom;", "varying vec3 vRoom;\nvarying float vFold;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix(0.34, 1.0, smoothstep(0.0, 0.85, vFold));");
    };
    const mesh = new Mesh(createCloth(length, height, !isLeft), material);
    mesh.frustumCulled = false;
    mesh.name = `perde-${side}`;
    return { side, mesh, gather };
  };

  const curtains = [make("left", left), make("right", right)];
  return {
    curtains,
    update: (time) => { sway.value = time; },
    dispose: () => curtains.forEach(({ mesh }) => { mesh.geometry.dispose(); (mesh.material as MeshStandardMaterial).dispose(); }),
  };
}
