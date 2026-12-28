import { BackSide, BoxGeometry, Color, Mesh, MeshBasicMaterial, Scene, ShaderMaterial, SphereGeometry, type PMREMGenerator, type Texture } from "three";
import { graded, HEX, linear, toVector } from "./palette";

/**
 * Metal ve cam yansımaları için stüdyo: gece göğü, ufuktaki şehir ışığı, soğuk bir ay perdesi ve
 * komşu kulelerin sıcak pencereleri. HDR dosyası indirilmez, sahne bir kez küp haritaya çizilir.
 */
export function createEnvironment(generator: PMREMGenerator): { texture: Texture; dispose: () => void } {
  const scene = new Scene();
  const sky = new ShaderMaterial({
    side: BackSide,
    uniforms: { uZenith: { value: toVector(graded(HEX.zenith, 1.3)) }, uHorizon: { value: toVector(graded(HEX.haze, 2.6)) }, uCity: { value: toVector(linear(HEX.windowAmber)) } },
    vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uCity; varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        float azimuth = atan(dir.z, dir.x);
        vec3 color = mix(uHorizon, uZenith, smoothstep(-0.02, 0.5, dir.y));
        float glitter = step(0.62, fract(sin(floor(azimuth * 34.0) * 12.9898) * 43758.5453)) * step(0.35, fract(sin(floor(dir.y * 46.0) * 78.233 + floor(azimuth * 34.0)) * 43758.5453));
        color += uCity * (exp(-pow(dir.y * 9.0, 2.0)) * 0.22 + glitter * smoothstep(0.26, 0.0, abs(dir.y - 0.06)) * 0.55);
        color = mix(color, uHorizon * 0.35 + uCity * 0.05, smoothstep(0.0, -0.12, dir.y));
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
  const dome = new Mesh(new SphereGeometry(50, 48, 24), sky);
  scene.add(dome);

  const box = new BoxGeometry(1, 1, 1);
  const panels: MeshBasicMaterial[] = [];
  const panel = (color: Color, position: [number, number, number], scale: [number, number, number]) => {
    const material = new MeshBasicMaterial({ color });
    const mesh = new Mesh(box, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.lookAt(0, 0, 0);
    panels.push(material);
    scene.add(mesh);
  };
  panel(new Color(0.55, 0.78, 1.25), [-26, 24, -16], [13, 9, 0.2]);
  panel(new Color(0.22, 0.34, 0.6), [28, 18, 22], [18, 5, 0.2]);
  for (const [x, z, height] of [[-30, 14, 9], [-22, 27, 15], [24, -26, 12], [33, 6, 7], [6, 34, 6]] as const) panel(linear(HEX.windowWarm, 1.5), [x, height * 0.3, z], [1.6, height, 0.2]);

  const target = generator.fromScene(scene, 0.015);
  dome.geometry.dispose();
  sky.dispose();
  box.dispose();
  panels.forEach((material) => material.dispose());
  return { texture: target.texture, dispose: () => target.dispose() };
}
