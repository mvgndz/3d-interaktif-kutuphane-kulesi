import { AdditiveBlending, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, PMREMGenerator, RingGeometry, Vector2, Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from "three";
import { DragInput } from "../controls/drag-input";
import { applyPose, type ViewInsets } from "../controls/pose";
import type { WalkInput } from "../walk/walk-rig";
import { createEnvironment } from "./environment";
import type { FloorContent } from "./interior/floor-interior";
import type { Point } from "./interior/colliders";
import { Interiors } from "./interior/interiors";
import { ladderCollider, LADDER_TRAVEL, zoneAt, type Hotspot, type HotspotId, type SurfaceType, type ZoneId } from "./interior/plan";
import { Journey, type Phase, type Place } from "./journey";
import { createSceneUniforms } from "./shaders/common";
import { createSkyline, type Skyline } from "./skyline/skyline";
import { TextureLibrary } from "./textures/library";
import { FLOOR_HEIGHT } from "./tower/profile";
import { createTower, type Tower } from "./tower/tower";

export type Highlight = { hovered: number | null; selected: number | null };
/** Sahnenin sese verdiği bilgi: cam içinde miyiz ve ne hızla gidiyoruz (m/sn). */
export type AmbienceListener = (indoor: number, speed: number) => void;

/** Kat içinde olup bitenler: arayüz bunları dinler. */
export type InsideListener = {
  onHotspot: (id: HotspotId | null) => void;
  onActivate: (id: HotspotId) => void;
  onZone: (zone: ZoneId) => void;
  onStep: (surface: SurfaceType) => void;
  onWalked: () => void;
};
/** Etkileşim tuşunun ve etiketin menzili (m). */
const REACH = 2.7;

/** Hazırlık işine kare başına ayrılan süre (ms). */
const BUDGET = { idle: 4, moving: 5 };
/** Açılıştan bu kadar kare sonra dokular ve lobi sessizce hazırlanmaya başlar. */
const WARM_UP_FRAMES = 45;
const REVEAL_SECONDS = 0.55;

function createRing(inner: number, outer: number) {
  const material = new MeshBasicMaterial({ color: "#ffd18a", transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending });
  const ring = new Mesh(new RingGeometry(inner, outer, 56).rotateX(-Math.PI / 2), material);
  ring.position.y = -100;
  ring.renderOrder = 3;
  return ring;
}

/** Sahnenin tamamı: nesneleri kurar, her karede günceller, kapanışta bırakır. React'ten bağımsızdır. */
export class TowerWorld {
  readonly group = new Group();
  readonly tower: Tower;
  readonly input = new DragInput();
  /** Zeminde iki halka: üzerine gelinen nesnenin altında ve gidilen yerde. */
  private readonly halo = createRing(0.86, 1);
  private readonly mark = createRing(0.62, 1);
  private inside: InsideListener | null = null;
  private pointer: Vector2 | null = null;
  private hotspot: HotspotId | null = null;
  private zone: ZoneId | null = null;
  private hasWalked = false;
  private label: HTMLElement | null = null;
  private radar: SVGGElement | null = null;
  private readonly ray = new Vector3();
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
    this.tower = createTower(contents.map(({ theme }) => theme), brand, this.uniforms, this.library);
    this.skyline = createSkyline(this.uniforms, contents.length, this.tower.profile.roofY);
    this.interiors = new Interiors(this.tower.profile, this.tower.plans, contents, this.library);
    this.journey = new Journey(this.tower.profile, this.tower.plans, (level) => this.interiors.get(level) !== null);
    this.reveal = Array.from({ length: contents.length + 1 }, () => 0);
    const moon = new DirectionalLight("#9db8e6", 0.75);
    moon.position.set(-60, 55, -40);
    this.journey.walk.obstacles = () => {
      const { level } = this.journey.place;
      return level === null ? [] : [ladderCollider(this.tower.plans[level - 1]!, this.interiors.get(level)?.ladder.value ?? 0)];
    };
    this.journey.walk.onStep = (surface) => this.inside?.onStep(surface);
    this.group.add(this.skyline.group, this.tower.group, this.halo, this.mark, new HemisphereLight("#33486e", "#2a1c10", 0.9), moon);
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
      for (const ring of [this.halo, this.mark]) { ring.geometry.dispose(); ring.material.dispose(); }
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

  listenInside(listener: InsideListener): () => void {
    this.inside = listener;
    return () => { this.inside = null; };
  }

  /** Nesne etiketi ve radardaki oyuncu; konumları her karede burada yazılır. */
  setInsideOverlay(label: HTMLElement | null) {
    this.label = label;
  }

  setRadar(player: SVGGElement | null) {
    this.radar = player;
  }

  get walkInput(): WalkInput {
    return this.journey.walk.input;
  }

  private get plan() {
    const { level } = this.journey.place;
    return level === null ? null : this.tower.plans[level - 1]!;
  }

  /** Ekrandaki imleç (-1..1); tuvalden çıkınca null. */
  point(at: { x: number; y: number } | null) {
    this.pointer = at ? (this.pointer ?? new Vector2()).set(at.x, at.y) : null;
  }

  /** Tıklama: önce nesne, yürürken boş zemin. */
  click() {
    if (this.journey.phase !== "inside" || !this.pointer || this.input.isDragging) return;
    const { spot, ground } = this.aim(this.pointer);
    if (spot) this.activate(spot.id);
    else if (ground && this.journey.isWalking) this.walkTo(ground);
  }

  /** `E` tuşu: karşıdaki en yakın nesne. */
  interact() {
    if (this.hotspot && this.journey.isWalking) this.activate(this.hotspot);
  }

  private activate(id: HotspotId) {
    if (id === "merdiven") this.slideLadder();
    this.inside?.onActivate(id);
  }

  slideLadder() {
    const ladder = this.interiors.get(this.journey.place.level ?? 0)?.ladder;
    if (ladder) ladder.goal = ladder.goal > 0 ? -LADDER_TRAVEL : LADDER_TRAVEL;
  }

  walkTo(target: Point, gaze: Hotspot["position"] | null = null) {
    const interior = this.interiors.get(this.journey.place.level ?? 0);
    if (!interior || !this.journey.isWalking) return;
    if (this.journey.walk.walkTo(interior.walkGrid, target, gaze)) this.markWalked();
  }

  /** Nesnenin başına yürür ve ona döner. */
  visit(id: HotspotId) {
    const spot = this.plan?.hotspots.find((item) => item.id === id);
    if (spot) this.walkTo(spot.stand, spot.position);
  }

  private markWalked() {
    if (this.hasWalked) return;
    this.hasWalked = true;
    this.inside?.onWalked();
  }

  /** Bakış ışınının değdiği nesne ve zemin. Çekirdeğin arkasındaki şey seçilemez. */
  private aim({ x, y }: Vector2): { spot: Hotspot | null; ground: Point | null } {
    const plan = this.plan!;
    const eye = this.camera.position;
    const ray = this.ray.set(x, y, 0.5).unproject(this.camera).sub(eye).normalize();
    const flat = ray.x ** 2 + ray.z ** 2;
    const toward = eye.x * ray.x + eye.z * ray.z;
    const reach = toward ** 2 - flat * (eye.x ** 2 + eye.z ** 2 - (plan.frame.core + 0.2) ** 2);
    const wall = reach > 0 && toward < 0 ? (-toward - Math.sqrt(reach)) / flat : Infinity;
    let spot: Hotspot | null = null;
    let nearest = Math.min(wall, 9);
    for (const item of this.hotspotsOf(plan)) {
      const [dx, dy, dz] = [item.position.x - eye.x, item.position.y - eye.y, item.position.z - eye.z];
      const along = dx * ray.x + dy * ray.y + dz * ray.z;
      if (along <= 0 || along > nearest || dx ** 2 + dy ** 2 + dz ** 2 - along ** 2 > item.radius ** 2) continue;
      nearest = along;
      spot = item;
    }
    const drop = ray.y < -0.02 ? (plan.frame.y - eye.y) / ray.y : Infinity;
    return { spot, ground: drop < Math.min(wall, 14) ? { x: eye.x + ray.x * drop, z: eye.z + ray.z * drop } : null };
  }

  /** Merdiven rayda kaydıkça tıklanan yeri de kayar. */
  private hotspotsOf(plan: NonNullable<TowerWorld["plan"]>): Hotspot[] {
    const turn = this.interiors.get(plan.level)?.ladder.value ?? 0;
    return plan.hotspots.map((item) => {
      if (item.id !== "merdiven") return item;
      const [radius, theta] = [Math.hypot(item.position.x, item.position.z), Math.atan2(item.position.z, item.position.x) + turn];
      return { ...item, position: { ...item.position, x: Math.cos(theta) * radius, z: Math.sin(theta) * radius } };
    });
  }

  private updateInside(delta: number) {
    const { journey } = this;
    const plan = journey.phase === "inside" ? this.plan : null;
    let spot: Hotspot | null = null;
    if (plan) {
      if (this.pointer && !this.input.isDragging) spot = this.aim(this.pointer).spot;
      if (!spot && journey.isWalking) {
        const { x, z } = journey.walk.position;
        const [sin, cos] = [Math.sin(journey.walk.heading), Math.cos(journey.walk.heading)];
        let least = REACH;
        for (const item of this.hotspotsOf(plan)) {
          const [dx, dz] = [item.position.x - x, item.position.z - z];
          const distance = Math.hypot(dx, dz);
          if (distance < least && (dx * sin + dz * cos) / distance > 0.72) { least = distance; spot = item; }
        }
      }
      if (journey.isWalking && Math.hypot(this.walkInput.forward, this.walkInput.side) > 0.05) this.markWalked();
      const zone = zoneAt(plan, journey.walk.position);
      if (journey.isWalking && zone !== this.zone) { this.zone = zone; this.inside?.onZone(zone); }
    }
    if (!journey.isWalking) this.zone = null;
    if ((spot?.id ?? null) !== this.hotspot) {
      this.hotspot = spot?.id ?? null;
      this.inside?.onHotspot(this.hotspot);
    }

    const show = (ring: typeof this.halo, at: Point | null, radius: number, opacity: number) => {
      const goal = at ? opacity : 0;
      ring.material.opacity += (goal - ring.material.opacity) * (1 - Math.exp(-delta * 9));
      if (at && plan) { ring.position.set(at.x, plan.frame.y + 0.028, at.z); ring.scale.setScalar(radius); }
    };
    show(this.halo, spot ? spot.position : null, spot ? spot.radius : 1, 0.5);
    show(this.mark, journey.isWalking ? journey.walk.destination : null, 0.2, 0.75);

    if (this.label && spot) {
      const { x, y, z } = this.anchor.set(spot.position.x, spot.position.y + Math.min(0.62, spot.radius * 0.72), spot.position.z).project(this.camera);
      const { width, height } = this.size;
      const left = MathUtils.clamp((x * 0.5 + 0.5) * width, 150, Math.max(150, width - 150));
      if (z < 1) this.label.style.transform = `translate3d(${left.toFixed(1)}px, ${MathUtils.clamp((0.5 - y * 0.5) * height, 96, height - 180).toFixed(1)}px, 0)`;
    }
    if (this.radar && journey.isWalking) {
      const { x, z } = journey.walk.position;
      this.radar.setAttribute("transform", `translate(${x.toFixed(2)} ${z.toFixed(2)}) rotate(${(90 - (journey.walk.heading * 180) / Math.PI).toFixed(1)})`);
    }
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
    this.input.handler = journey.handler;
    const pose = journey.update(step, this.input.isPressed);
    applyPose(this.camera, pose, this.size.width, this.size.height);

    if (this.frames === WARM_UP_FRAMES) this.interiors.prepareTextures();
    // "İçeri Gir" lobiye götürür; okur henüz bir şey seçmediyse önce orası hazırlanır.
    if (this.frames > WARM_UP_FRAMES && journey.phase === "outside" && this.interiors.isIdle) this.interiors.prepare(this.highlight.selected ?? 1);
    this.interiors.run(journey.phase === "moving" ? BUDGET.moving : BUDGET.idle);

    this.updateFloors(step);
    this.updateGlow(step);
    this.updateTag();
    this.updateInside(step);
    if (this.veil) this.veil.style.opacity = journey.veil.toFixed(3);

    if (journey.phase !== this.lastPhase) {
      this.lastPhase = journey.phase;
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
