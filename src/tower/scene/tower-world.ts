import { BoxGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PMREMGenerator, Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from "three";
import { DragInput } from "../controls/drag-input";
import { applyPose, type ViewInsets } from "../controls/pose";
import { createEnvironment } from "./environment";
import type { FloorContent } from "./interior/floor-interior";
import { Interiors } from "./interior/interiors";
import { Journey, type Phase, type Place } from "./journey";
import { createSceneUniforms } from "./shaders/common";
import { createSkyline, type Skyline } from "./skyline/skyline";
import { TextureLibrary } from "./textures/library";
import { FLOOR_HEIGHT } from "./tower/profile";
import { createTower, type Tower } from "./tower/tower";

export type Highlight = { hovered: number | null; selected: number | null };
/** Sahnenin sese verdiği bilgi: cam içinde miyiz ve ne hızla gidiyoruz (m/sn). */
export type AmbienceListener = (indoor: number, speed: number) => void;

/** Hazırlık işine kare başına ayrılan süre (ms). */
const BUDGET = { idle: 4, moving: 5 };
/** Açılıştan bu kadar kare sonra dokular ve lobi sessizce hazırlanmaya başlar. */
const WARM_UP_FRAMES = 45;
const REVEAL_SECONDS = 0.55;

/** Sahnenin tamamı: nesneleri kurar, her karede günceller, kapanışta bırakır. React'ten bağımsızdır. */
export class TowerWorld {
  readonly group = new Group();
  readonly tower: Tower;
  readonly input = new DragInput();
  /** Kat rehberi levhasının görünmez tıklama alanı; yalnızca içerideyken yerindedir. */
  readonly consoleHit = new Mesh(new BoxGeometry(0.7, 1.4, 0.7), new MeshBasicMaterial());
  private onPhase: ((phase: Phase) => void) | null = null;
  private onAmbience: AmbienceListener | null = null;
  private readonly journey: Journey;
  private readonly interiors: Interiors;
  private readonly library = new TextureLibrary();
  private readonly uniforms = createSceneUniforms();
  private readonly skyline: Skyline;
  private readonly anchor = new Vector3();
  private readonly edge = new Vector3();
  private readonly lastPosition = new Vector3();
  private readonly reveal: number[];
  private size = { width: 1, height: 1, pixelScale: 900 };
  private highlight: Highlight = { hovered: null, selected: null };
  private pointerAngle: number | null = null;
  private tag: HTMLElement | null = null;
  private veil: HTMLElement | null = null;
  private frames = 0;
  private lastPhase: Phase = "outside";
  private culled: number | null = null;

  constructor(private readonly camera: PerspectiveCamera, brand: string, contents: readonly FloorContent[]) {
    this.tower = createTower(contents.length, brand, this.uniforms, this.library);
    this.skyline = createSkyline(this.uniforms, contents.length, this.tower.profile.roofY);
    this.interiors = new Interiors(this.tower.profile, this.tower.plans, contents, this.library);
    this.journey = new Journey(this.tower.profile, this.tower.plans, (level) => this.interiors.get(level) !== null);
    this.reveal = Array.from({ length: contents.length + 1 }, () => 0);
    const moon = new DirectionalLight("#9db8e6", 0.75);
    moon.position.set(-60, 55, -40);
    this.consoleHit.visible = false;
    this.group.add(this.skyline.group, this.tower.group, this.consoleHit, new HemisphereLight("#33486e", "#2a1c10", 0.9), moon);
  }

  /** GPU'ya bağlanır; dönen işlev her şeyi bırakır. Aynı nesne yeniden bağlanabilir. */
  mount(scene: Scene, renderer: WebGLRenderer): () => void {
    const generator = new PMREMGenerator(renderer);
    const environment = createEnvironment(generator);
    scene.environment = environment.texture;
    const disconnect = this.interiors.connect({ renderer, camera: this.camera, generator, environment: environment.texture, parent: this.group });
    return () => {
      disconnect();
      scene.environment = null;
      environment.dispose();
      generator.dispose();
      this.tower.dispose();
      this.skyline.dispose();
      this.library.dispose();
    };
  }

  setViewport(width: number, height: number, pixelRatio: number, insets: ViewInsets) {
    this.size = { width, height, pixelScale: height * pixelRatio };
    this.journey.setViewport(width, height, insets);
    this.skyline.setPixelScale(this.size.pixelScale / 900);
  }

  setReducedMotion(value: boolean) {
    this.journey.setReducedMotion(value);
  }

  setSamples(samples: number | null) {
    this.interiors.samples = samples;
  }

  setHighlight(highlight: Highlight) {
    this.highlight = highlight;
    const { selected, hovered } = highlight;
    const portal = selected === null ? null : this.tower.plans[selected - 1]!.portal;
    if (this.journey.place.level === null) this.journey.orbit.setFocus(selected, portal ? Math.atan2(portal.z, portal.x) : 0);
    // Üzerine gelinen kat, tıklanmadan hazırlanmaya başlar.
    const next = selected ?? hovered;
    if (next !== null) this.interiors.prepare(next);
  }

  go(place: Place) {
    if (place.level !== null) this.interiors.prepare(place.level);
    this.journey.go(place);
  }

  listen(onPhase: (phase: Phase) => void, onAmbience: AmbienceListener): () => void {
    this.onPhase = onPhase;
    this.onAmbience = onAmbience;
    return () => {
      this.onPhase = null;
      this.onAmbience = null;
    };
  }

  /** Kat etiketini ve geçiş örtüsünü taşıyan DOM öğeleri; konum ve saydamlıkları her karede burada yazılır. */
  setOverlay(tag: HTMLElement | null, veil: HTMLElement | null) {
    this.tag = tag;
    this.veil = veil;
  }

  /** Fare kulenin üzerindeyken etiketin bağlanacağı yön; düğmeyle seçimde null. */
  setPointer(point: Vector3 | null) {
    this.pointerAngle = point ? Math.atan2(point.z, point.x) : null;
  }

  update(delta: number) {
    const step = Math.min(delta, 0.1);
    this.frames += 1;
    this.uniforms.uTime.value += step;
    const { journey } = this;
    this.input.handler = journey.phase === "inside" ? journey.look : journey.phase === "outside" ? journey.orbit : null;
    const pose = journey.update(step, this.input.isPressed);
    applyPose(this.camera, pose, this.size.width, this.size.height);

    if (this.frames === WARM_UP_FRAMES) this.interiors.prepareTextures();
    // "İçeri Gir" lobiye götürür; okur henüz bir şey seçmediyse önce orası hazırlanır.
    if (this.frames > WARM_UP_FRAMES && journey.phase === "outside" && this.interiors.isIdle) this.interiors.prepare(this.highlight.selected ?? 1);
    this.interiors.run(journey.phase === "moving" ? BUDGET.moving : BUDGET.idle);

    this.updateFloors(step);
    this.updateGlow(step);
    this.updateTag();
    if (this.veil) this.veil.style.opacity = journey.veil.toFixed(3);

    if (journey.phase !== this.lastPhase) {
      this.lastPhase = journey.phase;
      this.placeConsole();
      this.onPhase?.(journey.phase);
      this.interiors.keep(journey.shownLevels);
    }
    this.onAmbience?.(journey.indoor, step > 0 ? this.lastPosition.distanceTo(pose.position) / step : 0);
    this.lastPosition.copy(pose.position);
  }

  /** Ayrıntılı kat, kaba hâlinin yerini noktasal erimeyle alır ve dönüşte aynı yoldan geri verir. */
  private updateFloors(delta: number) {
    const { journey } = this;
    const shown = journey.shownLevels;
    const swap = this.uniforms.uSwap.value;
    for (let level = 1; level < this.reveal.length; level += 1) {
      const interior = this.interiors.get(level);
      const wanted = interior !== null && shown.includes(level);
      const speed = journey.isCut ? 1 : delta / REVEAL_SECONDS;
      const value = interior === null ? 0 : Math.min(1, Math.max(0, this.reveal[level]! + (wanted ? speed : -speed)));
      this.reveal[level] = value;
      swap[level] = value;
      if (!interior) continue;
      interior.lighting.uniforms.uDissolve.value = value;
      interior.group.visible = value > 0;
      if (value > 0) interior.update(this.uniforms.uTime.value, this.size.pixelScale);
    }

    // Camı geçip oturunca dışarının görünmeyen katları çizimden çıkar.
    const level = journey.phase === "inside" ? journey.place.level : null;
    if (level === this.culled) return;
    this.culled = level;
    this.tower.setInside(level);
  }

  private updateGlow(delta: number) {
    const { hovered } = this.highlight;
    const selected = this.journey.place.level ?? this.highlight.selected;
    const glow = this.uniforms.uGlow.value;
    const blend = 1 - Math.exp(-delta * 6.5);
    for (let level = 0; level < glow.length; level += 1) {
      let goal = 1;
      if (selected !== null) goal = level === selected ? 1.12 : 0.36;
      else if (hovered !== null) goal = level === hovered ? 1.7 : 0.74;
      glow[level]! += (goal - glow[level]!) * blend;
    }
  }

  private placeConsole() {
    const { phase, place } = this.journey;
    if (phase !== "inside" || place.level === null) {
      this.consoleHit.position.set(0, -100, 0);
      return;
    }
    const { frame, furniture } = this.tower.plans[place.level - 1]!;
    this.consoleHit.position.set(furniture.console.x, frame.y + 0.75, furniture.console.z);
  }

  private updateTag() {
    const { hovered, selected } = this.highlight;
    if (!this.tag || hovered === null || selected !== null || this.journey.phase !== "outside") return;
    const { profile } = this.tower;
    const y = profile.floorY(hovered) + FLOOR_HEIGHT * 0.46;
    // Düğmeden gelen seçimde etiket, kulenin ekranda sağa bakan kenarına tutunur.
    const angle = this.pointerAngle ?? Math.atan2(this.camera.position.z, this.camera.position.x) - 0.95;
    profile.point(angle, y, 1, 0.6, this.anchor).project(this.camera);
    const { width, height } = this.size;
    const [x, top] = [(this.anchor.x * 0.5 + 0.5) * width, (0.5 - this.anchor.y * 0.5) * height];
    // Çizgi, etiketi kulenin siluetinin dışına taşıyacak kadar uzar.
    const toRight = x <= width - 380;
    const rim = profile.point(Math.atan2(-this.camera.position.x, this.camera.position.z) + (toRight ? 0 : Math.PI), y, 1, 0.8, this.edge).project(this.camera);
    const reach = Math.max(40, Math.abs((rim.x * 0.5 + 0.5) * width - x) + 26);
    this.tag.style.setProperty("--uzunluk", `${reach.toFixed(1)}px`);
    this.tag.style.transform = `translate3d(${x.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
    this.tag.dataset.side = toRight ? "right" : "left";
  }
}
