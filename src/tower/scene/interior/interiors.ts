import { DirectionalLight, HalfFloatType, HemisphereLight, Scene, Vector3, WebGLRenderTarget, type Group, type PerspectiveCamera, type PMREMGenerator, type Texture, type WebGLRenderer } from "three";
import { graded, HEX } from "../palette";
import type { SceneUniforms } from "../shaders/common";
import { TaskQueue, type Task } from "../tasks";
import { loadFonts } from "../textures/lettering";
import { INTERIOR_SURFACES, type TextureLibrary } from "../textures/library";
import type { TowerProfile } from "../tower/profile";
import { buildFloorInterior, type FloorContent, type FloorInterior } from "./floor-interior";
import type { FloorPlan } from "./plan";

/** Bellekte tutulan ayrıntılı kat sayısı: bulunulan kat ve geçilmekte olan. */
const KEPT_FLOORS = 2;

type Gpu = { renderer: WebGLRenderer; camera: PerspectiveCamera; generator: PMREMGenerator; environment: Texture; parent: Group };
type Room = { interior: FloorInterior; reflection: WebGLRenderTarget };

/** Sözü (promise) kare kare bekler; kuyruk bu sırada ana iş parçacığını meşgul etmez. */
function* waitFor(promise: Promise<unknown>): Task {
  let isSettled = false;
  void promise.catch(() => undefined).then(() => { isSettled = true; });
  while (!isSettled) yield "wait";
}

/**
 * Katları talep üzerine kurar: dokular, geometri, gölgelendirici derlemesi ve kata özgü yansıma haritası.
 * Her şey karelere yayılır; kat hazır olmadan uçuş camı geçmez (bkz. controls/flight.ts).
 */
export class Interiors {
  private readonly queue = new TaskQueue();
  private readonly rooms = new Map<number, Room>();
  private readonly uploaded = new Set<Texture>();
  private gpu: Gpu | null = null;
  private areFontsReady = false;
  /** Ekrandaki katlar ve en son istenen kat; bellekten bunlar silinmez. */
  private shown: readonly number[] = [];
  private wanted: number | null = null;
  /** Efekt zincirinin örnek sayısı; null ise ekrana doğrudan çizilir. Derlenen program buna göre değişir. */
  samples: number | null = 4;

  constructor(
    private readonly profile: TowerProfile,
    private readonly plans: readonly FloorPlan[],
    private readonly contents: readonly FloorContent[],
    private readonly library: TextureLibrary,
    private readonly uniforms: SceneUniforms,
  ) {}

  connect(gpu: Gpu): () => void {
    this.gpu = gpu;
    return () => {
      this.queue.clear();
      for (const level of [...this.rooms.keys()]) this.release(level);
      this.uploaded.clear();
      this.gpu = null;
    };
  }

  get(level: number): FloorInterior | null {
    return this.rooms.get(level)?.interior ?? null;
  }

  /** Dokuları ve istenirse bir katı sıraya alır. Aynı kat ikinci kez istenirse öne geçer. */
  prepare(level: number) {
    this.wanted = level;
    if (this.rooms.has(level)) return;
    const key = `kat-${level}`;
    // Fare katların üzerinden hızla geçerken yalnızca son bakılan kat kurulur.
    this.queue.dropWaiting((other) => other.startsWith("kat-") && other !== key && !this.shown.some((shown) => other === `kat-${shown}`));
    if (this.queue.has(key)) this.queue.prioritize(key);
    else {
      this.queue.add(key, this.build(level));
      this.queue.prioritize(key);
    }
  }

  prepareTextures() {
    this.queue.add("dokular", this.loadSurfaces());
  }

  get isIdle() {
    return this.queue.isIdle;
  }

  run(budget: number) {
    if (this.gpu) this.queue.run(budget);
  }

  /** Gösterilen katlar dışındakileri, en eskiden başlayarak bırakır. */
  keep(levels: readonly number[]) {
    this.shown = levels;
    this.trim();
  }

  private trim() {
    const spare = [...this.rooms.keys()].filter((level) => !this.shown.includes(level) && level !== this.wanted);
    while (this.rooms.size > KEPT_FLOORS && spare.length > 0) this.release(spare.shift()!);
  }

  private release(level: number) {
    const room = this.rooms.get(level);
    if (!room) return;
    room.interior.group.removeFromParent();
    room.interior.dispose();
    room.reflection.dispose();
    this.rooms.delete(level);
  }

  private *upload(texture: Texture | null): Task {
    if (!texture || this.uploaded.has(texture)) return;
    this.uploaded.add(texture);
    this.gpu!.renderer.initTexture(texture);
    yield;
  }

  private *loadSurfaces(): Task {
    for (const name of INTERIOR_SURFACES) {
      const { map, roughnessMap, bumpMap } = yield* this.library.load(name);
      yield* this.upload(map);
      yield* this.upload(roughnessMap);
      yield* this.upload(bumpMap);
    }
    if (!this.areFontsReady) {
      yield* waitFor(loadFonts("Kat Rehberi ğşıİöüç"));
      this.areFontsReady = true;
    }
  }

  private *build(level: number): Task {
    yield* this.loadSurfaces();
    const plan = this.plans[level - 1]!;
    const interior = yield* buildFloorInterior(plan, this.profile, this.library, this.contents[level - 1]!, this.uniforms);
    const { renderer, camera, generator, environment, parent } = this.gpu!;

    // Sahnedeki ışık sayısı program anahtarına girer; prova sahnesi aynı sayıda ışık taşır.
    const stage = new Scene();
    stage.environment = environment;
    stage.background = graded(HEX.horizon, 1.4);
    stage.add(interior.group, new HemisphereLight(), new DirectionalLight());
    interior.materials.setEnvironment(environment);
    interior.lighting.uniforms.uDissolve.value = 1;
    // Kesit kapağının programı da provada derlenir; kat açılırken takılma olmaz.
    if (interior.cap) interior.cap.visible = true;
    interior.update(0, 900);
    yield;

    const target = this.samples === null ? null : new WebGLRenderTarget(32, 32, { type: HalfFloatType, samples: this.samples });
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const compiled = renderer.compileAsync(stage, camera);
    renderer.setRenderTarget(previous);
    yield* waitFor(compiled);
    if (target) {
      // Prova: köşe verisi yüklenir, sürücü boru hattını kurar. Uçuşun ilk karesine bu yük kalmaz.
      renderer.setRenderTarget(target);
      renderer.render(stage, camera);
      renderer.setRenderTarget(previous);
      target.dispose();
      yield;
    }
    if (interior.cap) interior.cap.visible = false;

    // Salonun ortasından bir kez küp çekim: pirinç ve camda odanın kendisi yansır, dolaylı ışık da buradan gelir.
    const { fire } = plan.furniture;
    const eye = plan.frame.at((-24 * Math.PI) / 180, fire.radius - 0.4);
    interior.materials.glass.visible = false;
    const reflection = generator.fromScene(stage, 0.02, 0.05, 80, { position: new Vector3(eye.x, plan.frame.y + 2, eye.z) });
    interior.materials.glass.visible = true;
    interior.materials.setEnvironment(reflection.texture);
    yield;

    interior.lighting.uniforms.uDissolve.value = 0;
    interior.group.visible = false;
    parent.add(interior.group);
    this.rooms.set(level, { interior, reflection });
    this.trim();
  }
}
