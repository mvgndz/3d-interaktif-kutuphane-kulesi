import { HalfFloatType, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderTarget, type Object3D, type WebGLRenderer } from "three";
import { applyPose, type CameraPose } from "../controls/pose";
import { EXPOSURE } from "../scene/palette";
import type { DayPart } from "../time/clock";

export const SNAPSHOT = { width: 320, height: 180 };

/** Ekrandakiyle aynı ton eşleme; ara hedefe çizerken three.js bunu uygulamaz. */
const fragmentShader = /* glsl */ `
uniform sampler2D tImage; varying vec2 vUv;
vec3 fit(vec3 v) { return (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081); }
void main() {
  vec3 c = texture2D(tImage, vUv).rgb * ${(EXPOSURE / 0.6).toFixed(5)};
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * fit(c);
  c = clamp(c, 0.0, 1.0);
  gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
}`;

type Shot = { key: string; part: DayPart; url: string };
export type SnapshotRequest = { key: string; part: DayPart; pose: CameraPose; /** Çekimden hemen önce sahneyi hazırlar, dönen işlev geri alır. */ stage: () => () => void };

/**
 * Mini görseller: sahnenin kendisi küçük bir ara hedefe bir kez çizilir ve tarayıcı belleğinde saklanır.
 * Dışarıdan görsel indirilmez; gün dilimi değişince eskisi dururken yenisi arkada çekilir.
 */
export class SnapshotStudio {
  private readonly shots = new Map<string, Shot>();
  private readonly queue = new Map<string, SnapshotRequest>();
  private readonly camera = new PerspectiveCamera(60, SNAPSHOT.width / SNAPSHOT.height, 0.06, 2600);
  private readonly listeners = new Set<() => void>();
  private gpu: { renderer: WebGLRenderer; scene: Object3D; linear: WebGLRenderTarget; output: WebGLRenderTarget; quad: Mesh<PlaneGeometry, ShaderMaterial>; stage: Scene; flat: OrthographicCamera } | null = null;
  private isBusy = false;
  private version = 0;

  connect(renderer: WebGLRenderer, scene: Object3D, samples: number | null): () => void {
    const size = [SNAPSHOT.width, SNAPSHOT.height] as const;
    const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { tImage: { value: null } }, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader, depthTest: false, depthWrite: false, toneMapped: false }));
    const stage = new Scene();
    stage.add(quad);
    this.gpu = { renderer, scene, linear: new WebGLRenderTarget(...size, { type: HalfFloatType, samples: samples ?? 0 }), output: new WebGLRenderTarget(...size), quad, stage, flat: new OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    return () => {
      const { linear, output } = this.gpu!;
      linear.dispose();
      output.dispose();
      quad.geometry.dispose();
      quad.material.dispose();
      for (const { url } of this.shots.values()) URL.revokeObjectURL(url);
      this.shots.clear();
      this.queue.clear();
      this.gpu = null;
    };
  }

  request(request: SnapshotRequest) {
    if (this.shots.get(request.key)?.part === request.part) return;
    this.queue.set(request.key, request);
  }

  get(key: string): string | null {
    return this.shots.get(key)?.url ?? null;
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  readonly read = () => this.version;

  get isIdle() {
    return this.queue.size === 0 && !this.isBusy;
  }

  /** Karede en çok bir çekim; piksel okuma beklemeden yapılır. */
  run() {
    if (!this.gpu || this.isBusy || this.queue.size === 0) return;
    const request = this.queue.values().next().value!;
    this.queue.delete(request.key);
    this.isBusy = true;
    void this.shoot(request).finally(() => { this.isBusy = false; });
  }

  /** Görünen karenin kendisi: oda penceresinin arkasındaki bulanık zemin. Sıra beklemez. */
  capture(key: string, pose: CameraPose, part: DayPart) {
    void this.shoot({ key, part, pose, stage: () => () => undefined });
  }

  private async shoot({ key, part, pose, stage }: SnapshotRequest): Promise<void> {
    if (!this.gpu) return;
    const { renderer, scene, linear, output, quad, stage: flatStage, flat } = this.gpu;
    const restore = stage();
    applyPose(this.camera, { ...pose, shiftX: 0, shiftY: 0 }, SNAPSHOT.width, SNAPSHOT.height);
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(linear);
    // Efekt zinciri otomatik temizlemeyi kapatır; temizlenmezse önceki çekimin derinliği kalır.
    renderer.clear();
    renderer.render(scene, this.camera);
    quad.material.uniforms.tImage!.value = linear.texture;
    renderer.setRenderTarget(output);
    renderer.clear();
    renderer.render(flatStage, flat);
    renderer.setRenderTarget(previous);
    restore();
    const pixels = new Uint8Array(SNAPSHOT.width * SNAPSHOT.height * 4);
    try {
      await renderer.readRenderTargetPixelsAsync(output, 0, 0, SNAPSHOT.width, SNAPSHOT.height, pixels);
      await this.store(key, part, pixels);
    } catch {
      // Okunamayan görsel gösterilmez; kart yazısıyla kalır.
    }
  }

  private async store(key: string, part: DayPart, pixels: Uint8Array) {
    const canvas = document.createElement("canvas");
    Object.assign(canvas, SNAPSHOT);
    const image = new ImageData(SNAPSHOT.width, SNAPSHOT.height);
    const row = SNAPSHOT.width * 4;
    // WebGL satırları alttan başlar.
    for (let y = 0; y < SNAPSHOT.height; y += 1) image.data.set(pixels.subarray((SNAPSHOT.height - 1 - y) * row, (SNAPSHOT.height - y) * row), y * row);
    canvas.getContext("2d")!.putImageData(image, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob || !this.gpu) return;
    const old = this.shots.get(key);
    this.shots.set(key, { key, part, url: URL.createObjectURL(blob) });
    if (old) setTimeout(() => URL.revokeObjectURL(old.url), 2000);
    this.version += 1;
    this.listeners.forEach((listener) => listener());
  }
}
