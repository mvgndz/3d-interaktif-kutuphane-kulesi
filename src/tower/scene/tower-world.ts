import { AdditiveBlending, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, PMREMGenerator, RingGeometry, Vector2, Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from "three";
import { Bookcase, type Viewport } from "../books/bookcase";
import { DragInput } from "../controls/drag-input";
import { applyPose, createPose, type CameraPose, type ViewInsets } from "../controls/pose";
import type { SnapshotStudio } from "../snapshots/studio";
import type { WalkInput } from "../walk/walk-rig";
import { createEnvironment } from "./environment";
import type { FloorContent } from "./interior/floor-interior";
import type { Point } from "./interior/colliders";
import { Interiors } from "./interior/interiors";
import { ladderCollider, LADDER_TRAVEL, zoneAt, type Hotspot, type HotspotId, type SurfaceType, type ZoneId } from "./interior/plan";
import { Journey, type Phase, type Place } from "./journey";
import type { Pick } from "../books/book-display";
import { dayPartOf, towerClock } from "../time/clock";
import { createDaylight, sampleDaylight } from "../time/daylight";
import { closeInterior, Cutaway } from "./cutaway";
import { createSceneUniforms, writeDaylight } from "./shaders/common";
import { RoomViewer } from "./room-viewer";
import { createSkyline, type Skyline } from "./skyline/skyline";
import { STOPS, type StopId } from "./street";
import { TextureLibrary } from "./textures/library";
import { FLOOR_HEIGHT, SECTION_HEIGHT } from "./tower/profile";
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
  /** Kesit tam açıldığında kat numarası, kapanmaya başlayınca null. */
  onOpen: (level: number | null) => void;
  /** Öne çekilen kitap: imlecin altındaki ya da "Rafta Göster" ile gösterilen. */
  onBook: (id: string | null) => void;
  onBookOpen: (id: string) => void;
};
/** Etkileşim tuşunun ve etiketin menzili (m). */
const REACH = 2.7;
/** İçerideyken kitap seçilebilen en uzak mesafe (m); kesitte sınırı kitabın ekrandaki boyu koyar. */
const BOOK_REACH = 6.5;
/** Merdivenin yarı genişliği, parmak payıyla (m). */
const LADDER_HALF = 0.28;

/** Hazırlık işine kare başına ayrılan süre (ms). */
const BUDGET = { idle: 4, moving: 5 };
/** Açılıştan bu kadar kare sonra dokular ve lobi sessizce hazırlanmaya başlar. */
const WARM_UP_FRAMES = 45;
const REVEAL_SECONDS = 0.55;
/** Kat kartının ve sağdaki kat listesinin genişliği (piksel). */
const CARD = { width: 350, list: 310 };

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
  readonly viewer: RoomViewer;
  readonly bookcase: Bookcase;
  private book: string | null = null;
  /** Gösterilmesi istenen ve en son gösterilen kitap. */
  private wantedBook: string | null = null;
  private shownBook: string | null = null;
  private readonly cut: Cutaway;
  private openLevel: number | null = null;
  private pins: readonly (HTMLElement | null)[] = [];
  /** Oda görünümü bir sonraki karede, arka planı çekildikten sonra açılır. */
  private nextRoom: { level: number; index: number } | null = null;
  private litStop: StopId | null = null;
  private wantsStopShots = false;
  private readonly halo = createRing(0.86, 1);
  private readonly mark = createRing(0.62, 1);
  private inside: InsideListener | null = null;
  private pointer: Vector2 | null = null;
  private aimed: ReturnType<TowerWorld["aim"]> | null = null;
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
  private readonly daylight = createDaylight();
  private readonly sun = new DirectionalLight("#ffffff", 1);
  private readonly fill = new HemisphereLight("#33486e", "#2a1c10", 1);
  private shownTime = -1;
  private readonly skyline: Skyline;
  private readonly anchor = new Vector3();
  private readonly edge = new Vector3();
  private readonly lastPosition = new Vector3();
  private readonly reveal: number[];
  private size: Viewport & { pixelScale: number } = { width: 1, height: 1, left: 0, top: 0, pixelScale: 900 };
  private highlight: Highlight = { hovered: null, selected: null };
  private pointerAngle: number | null = null;
  private tag: HTMLElement | null = null;
  private veil: HTMLElement | null = null;
  private frames = 0;
  private lastPhase: Phase = "outside";
  private culled: number | null = null;
  private kept = "";

  constructor(private readonly camera: PerspectiveCamera, brand: string, contents: readonly FloorContent[], private readonly studio: SnapshotStudio) {
    this.tower = createTower(contents.map(({ theme }) => theme), contents.at(-1)?.isRoof === true, brand, this.uniforms, this.library);
    this.skyline = createSkyline(this.uniforms, this.tower.profile.floorCount, this.tower.profile.roofY);
    this.interiors = new Interiors(this.tower.profile, this.tower.plans, contents, this.library, this.uniforms);
    this.viewer = new RoomViewer(this.group);
    this.bookcase = new Bookcase(camera, (level) => this.interiors.get(level));
    this.cut = new Cutaway(this.tower.profile);
    this.journey = new Journey(this.tower.profile, this.tower.plans, (level) => this.interiors.get(level) !== null);
    this.reveal = Array.from({ length: contents.length + 1 }, () => 0);
    this.journey.walk.obstacles = () => {
      const { level } = this.journey.place;
      return level === null || this.tower.plans[level - 1]!.design.isRoof ? [] : [ladderCollider(this.tower.plans[level - 1]!, this.interiors.get(level)?.ladder.value ?? 0)];
    };
    this.journey.walk.onStep = (surface) => this.inside?.onStep(surface);
    this.group.add(this.skyline.group, this.tower.group, this.halo, this.mark, this.fill, this.sun);
  }

  /** GPU'ya bağlanır; dönen işlev her şeyi bırakır. Aynı nesne yeniden bağlanabilir. */
  mount(scene: Scene, renderer: WebGLRenderer): () => void {
    const generator = new PMREMGenerator(renderer);
    const environment = createEnvironment(generator);
    scene.environment = environment.texture;
    const disconnect = this.interiors.connect({ renderer, camera: this.camera, generator, environment: environment.texture, parent: this.group });
    const release = this.studio.connect(renderer, scene, this.interiors.samples);
    const closeBookcase = this.bookcase.connect(renderer);
    return () => {
      this.viewer.close();
      closeBookcase();
      release();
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

  setViewport({ width, height, left, top }: Viewport, pixelRatio: number, insets: ViewInsets) {
    this.size = { width, height, left, top, pixelScale: height * pixelRatio };
    this.journey.setViewport(width, height, insets);
    this.skyline.setPixelScale(this.size.pixelScale / 900);
  }

  setReducedMotion(value: boolean) {
    this.journey.setReducedMotion(value);
    this.cut.reducedMotion = value;
    this.viewer.rig.reducedMotion = value;
  }

  setSamples(samples: number | null) {
    this.interiors.samples = samples;
  }

  setHighlight(highlight: Highlight) {
    this.highlight = highlight;
    const { selected, hovered } = highlight;
    // Üzerine gelinen kat, tıklanmadan hazırlanmaya başlar.
    const next = selected ?? hovered;
    if (next !== null) this.interiors.prepare(next);
  }

  go(place: Place) {
    if (place.level !== null) this.interiors.prepare(place.level);
    this.wantedBook = place.book ?? null;
    const { place: old } = this.journey;
    // Başka yere gidilince gösterilen kitap unutulur; varınca istenen kitap yeniden aranır.
    if (old.level !== place.level || old.frame !== place.frame || old.view !== place.view || Boolean(old.walking) !== Boolean(place.walking)) this.forgetBook();
    this.journey.go(place);
  }

  private forgetBook() {
    this.shownBook = null;
    this.bookcase.highlight(0, null);
  }

  /** Kata varılınca ve raf dizilince istenen kitabın önüne gider. */
  private updateShownBook() {
    const { journey, wantedBook } = this;
    if (wantedBook === this.shownBook || journey.phase === "moving" || this.viewer.active) return;
    const { level, frame } = journey.place;
    const isThere = level !== null && (frame === "model" ? journey.phase === "model" && this.cut.isOpen : journey.phase === "inside");
    if (!isThere || (wantedBook !== null && !this.bookcase.isReady(level))) return;
    this.shownBook = wantedBook;
    const stand = wantedBook === null ? null : this.bookcase.standFor(level, wantedBook, this.plan!);
    this.bookcase.highlight(level, stand && wantedBook);
    if (!journey.isWalking) journey.showBook(stand);
    else if (stand) this.walkTo(stand.position, stand.target);
  }

  /** Kesitteki veya meydandaki numaralar; ekrandaki yerleri her karede burada yazılır. */
  setPins(elements: readonly (HTMLElement | null)[]) {
    this.pins = elements;
  }

  /** Meydandaki kart üzerine gelinen yeri aydınlatır. */
  lightStop(stop: StopId | null) {
    this.litStop = stop;
  }

  openRoom(level: number, index: number) {
    this.interiors.prepare(level);
    this.nextRoom = { level, index };
  }

  /** Oda penceresi kapanır. `isWalking` ise aynı göz aynı yöne bakarak yürümeye başlar. */
  closeRoom(isWalking: boolean) {
    this.nextRoom = null;
    if (!this.viewer.active) return;
    if (isWalking) {
      this.journey.arriveAt(this.viewer.update(0, false));
      const interior = this.interiors.get(this.cut.level ?? 0);
      if (interior) closeInterior(interior);
      this.cut.snap(null);
    }
    this.viewer.close();
  }

  /** Odanın mini görselini ister; hazırsa ve gün dilimi aynıysa bir şey yapılmaz. */
  requestRoomShot(level: number, index: number) {
    const room = this.tower.plans[level - 1]?.rooms[index];
    if (!room || !this.interiors.get(level)) return;
    const pose = createPose();
    const { x, y, z } = room.cameraPose360;
    const heading = MathUtils.degToRad(room.defaultHeadingDeg);
    pose.position.set(x, y, z);
    pose.target.set(x + Math.sin(heading) * 5, y - 0.45, z - Math.cos(heading) * 5);
    pose.fov = 66;
    this.studio.request({ key: `oda-${level}-${index}`, part: dayPartOf(towerClock.value), pose, stage: () => this.stageRoom(level) });
  }

  /** Meydan kartları; lobinin ayrıntısı camdan görünmeye başlayınca çekilir. */
  requestStopShots() {
    this.wantsStopShots = true;
  }

  private shootStops() {
    this.wantsStopShots = false;
    for (const stop of STOPS) {
      const pose = createPose();
      pose.position.set(stop.position.x, stop.position.y, stop.position.z);
      pose.target.set(stop.target.x, stop.target.y, stop.target.z);
      pose.fov = stop.fov * 0.8;
      this.studio.request({ key: `durus-${stop.id}`, part: dayPartOf(towerClock.value), pose, stage: () => () => undefined });
    }
  }

  /** Mini görsel için katı kapalı ve içeriden görünür hâle getirir; dönen işlev sahneyi olduğu gibi geri koyar. */
  private stageRoom(level: number): () => void {
    const interior = this.interiors.get(level)!;
    const { uDissolve } = interior.lighting.uniforms;
    const [dissolve, isVisible, swap] = [uDissolve.value, interior.group.visible, this.uniforms.uSwap.value[level]!];
    this.cut.isMasked = true;
    this.cut.apply(this.uniforms, this.interiors.get(this.cut.level ?? 0));
    uDissolve.value = 1;
    interior.group.visible = true;
    interior.update(this.uniforms.uTime.value, this.size.pixelScale);
    this.uniforms.uSwap.value[level] = 1;
    this.tower.setOpen(null);
    this.tower.setInside(level);
    return () => {
      this.cut.isMasked = this.viewer.active !== null;
      this.cut.apply(this.uniforms, this.interiors.get(this.cut.level ?? 0));
      uDissolve.value = dissolve;
      interior.group.visible = isVisible;
      this.uniforms.uSwap.value[level] = swap;
      this.tower.setInside(this.culled);
      this.tower.setOpen(this.cut.isOpen && !this.cut.isMasked ? this.cut.level : null);
    };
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

  /** Kitapları seçilebilen kat; 360° penceresinde de sürer. */
  private get shelfPlan() {
    return this.viewer.active ? this.tower.plans[this.viewer.active.level - 1]! : this.reachable;
  }

  /** Nesnelerine dokunulabilen kat: içinde durulan ya da kesiti açık olan. */
  private get reachable() {
    if (this.viewer.active) return null;
    const { phase } = this.journey;
    return phase === "inside" || (phase === "model" && this.cut.isOpen) ? this.plan : null;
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
    if (!this.shelfPlan || !this.pointer || this.input.wasDragged) return;
    const { spot, book, ground } = this.aim(this.pointer);
    if (spot) this.activate(spot.id);
    else if (book) this.inside?.onBookOpen(book.id);
    else if (ground && this.journey.isWalking) this.walkTo(ground);
  }

  /** `E` tuşu: karşıdaki en yakın nesne. */
  interact() {
    if (!this.journey.isWalking) return;
    if (this.hotspot) this.activate(this.hotspot);
    else if (this.book) this.inside?.onBookOpen(this.book);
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

  /**
   * Bakış ışınının değdiği nesne, kitap ve zemin. Çekirdeğin arkasındaki şey seçilemez. Tematik köşe ile sürpriz
   * masası her zaman kitaptan önce gelir; merdiven ve kat rehberi yalnızca kitabın önündeyse.
   */
  private aim({ x, y }: Vector2): { spot: Hotspot | null; book: Pick | null; ground: Point | null } {
    const plan = this.shelfPlan!;
    const eye = this.camera.position;
    const ray = this.ray.set(x, y, 0.5).unproject(this.camera).sub(eye).normalize();
    const flat = ray.x ** 2 + ray.z ** 2;
    const toward = eye.x * ray.x + eye.z * ray.z;
    const reach = toward ** 2 - flat * (eye.x ** 2 + eye.z ** 2 - (plan.frame.core + 0.2) ** 2);
    let wall = reach > 0 && toward < 0 ? (-toward - Math.sqrt(reach)) / flat : Infinity;
    const isModel = this.journey.phase === "model";
    // Maketten bakarken kesilen çekirdeğin üstünden arkası görülür.
    if (isModel && eye.y + ray.y * wall > plan.frame.y + SECTION_HEIGHT) wall = Infinity;
    let spot: Hotspot | null = null;
    let nearest = Math.min(wall, isModel ? 200 : 9);
    for (const item of this.viewer.active ? [] : this.hotspotsOf(plan)) {
      const [dx, dy, dz] = [item.position.x - eye.x, item.position.y - eye.y, item.position.z - eye.z];
      const along = dx * ray.x + dy * ray.y + dz * ray.z;
      if (along <= 0 || along > nearest) continue;
      const off = { x: dx - along * ray.x, y: dy - along * ray.y, z: dz - along * ray.z };
      // Merdiven ince ve yüksektir; yanındaki kitapları örtmez.
      const isOver = item.id === "merdiven" ? Math.hypot(off.x, off.z) < LADDER_HALF && Math.abs(off.y) < 1.3 : Math.hypot(off.x, off.y, off.z) < item.radius;
      if (!isOver) continue;
      nearest = along;
      spot = item;
    }
    const drop = ray.y < -0.02 ? (plan.frame.y - eye.y) / ray.y : Infinity;
    const isThemed = (spot as Hotspot | null)?.id === "tema" || (spot as Hotspot | null)?.id === "surpriz";
    const book = isThemed ? null : this.bookcase.aim(plan.level, ray, this.size.height, Math.min(wall, isModel ? 200 : BOOK_REACH, spot ? nearest : Infinity));
    return { spot: book ? null : spot, book, ground: drop < Math.min(wall, 14) ? { x: eye.x + ray.x * drop, z: eye.z + ray.z * drop } : null };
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
    const plan = this.reachable;
    let spot: Hotspot | null = null;
    // Kitap ve nesne seçimi iki karede bir yapılır; etiket her karede yerine oturur.
    if (this.frames % 2 === 0) this.aimed = this.shelfPlan && this.pointer && !this.input.isDragging ? this.aim(this.pointer) : null;
    if (!this.shelfPlan) this.aimed = null;
    this.bookcase.hovered = this.aimed?.book ?? null;
    if (plan) {
      spot = this.aimed?.spot ?? null;
      if (!spot && !this.aimed?.book && journey.isWalking) {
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
    const book = this.shelfPlan && !spot ? (this.bookcase.held?.id ?? null) : null;
    if (book !== this.book) {
      this.book = book;
      this.inside?.onBook(book);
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
    if (journey.phase === "street") this.showStop(delta);
    else show(this.mark, journey.isWalking ? journey.walk.destination : null, 0.2, 0.75);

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

  private showStop(delta: number) {
    const stop = STOPS.find(({ id }) => id === (this.litStop ?? this.journey.place.stop));
    const { mark } = this;
    mark.material.opacity += ((stop ? 0.8 : 0) - mark.material.opacity) * (1 - Math.exp(-delta * 6));
    if (stop) {
      mark.position.set(stop.mark.x, stop.mark.y + 0.06, stop.mark.z);
      mark.scale.setScalar(stop.id === "havuz" ? 3.2 : 1.5);
    }
  }

  /** Numaralı pinleri yerlerine koyar; kameranın arkasında kalan gizlenir. */
  private updatePins() {
    if (this.pins.length === 0) return;
    const { phase, place } = this.journey;
    const points = this.viewer.active ? [] : phase === "street" ? STOPS.map(({ mark }) => ({ x: mark.x, y: mark.y + 1.3, z: mark.z })) : phase === "model" && this.cut.isOpen ? this.tower.plans[place.level! - 1]!.rooms.map(({ pin }) => pin) : [];
    const { width, height } = this.size;
    this.pins.forEach((element, index) => {
      if (!element) return;
      const point = points[index];
      const at = point ? this.anchor.set(point.x, point.y, point.z).project(this.camera) : null;
      const isShown = at !== null && at.z < 1 && Math.abs(at.x) < 0.98 && Math.abs(at.y) < 0.98;
      element.dataset.acik = String(isShown);
      if (isShown) element.style.transform = `translate3d(${((at.x * 0.5 + 0.5) * width).toFixed(1)}px, ${((0.5 - at.y * 0.5) * height).toFixed(1)}px, 0)`;
    });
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
    this.updateTime(step);
    if (this.nextRoom) this.showNextRoom();
    this.input.handler = this.viewer.active ? this.viewer.rig : journey.handler;
    const pose = journey.update(step, this.input.isPressed);
    applyPose(this.camera, this.viewer.active ? this.viewer.update(step, this.input.isPressed) : pose, this.size.width, this.size.height);

    if (this.frames === WARM_UP_FRAMES) this.interiors.prepareTextures();
    // "İçeri Gir" lobiye götürür; okur henüz bir şey seçmediyse önce orası hazırlanır.
    if (this.frames > WARM_UP_FRAMES && journey.phase === "outside" && this.interiors.isIdle) this.interiors.prepare(this.highlight.selected ?? 1);
    this.interiors.run(journey.phase === "moving" ? BUDGET.moving : BUDGET.idle);

    this.updateCut(step);
    this.updateFloors(step);
    this.updateShownBook();
    this.updateGlow(step);
    this.updateTag();
    this.updateInside(step);
    this.bookcase.update(step, this.journey.place.frame === "street" ? null : this.journey.place.level, this.journey.reducedMotion, this.size);
    this.updatePins();
    if (this.wantsStopShots && journey.phase === "street" && (this.reveal[1] ?? 0) >= 1) this.shootStops();
    if (journey.phase !== "moving" && this.nextRoom === null) this.studio.run();
    if (this.veil) this.veil.style.opacity = journey.veil.toFixed(3);

    if (journey.phase !== this.lastPhase) {
      this.lastPhase = journey.phase;
      this.onPhase?.(journey.phase);
      if (journey.phase === "street") this.interiors.prepare(1);
    }
    this.onAmbience?.(this.viewer.active ? 1 : journey.indoor, step > 0 ? this.lastPosition.distanceTo(pose.position) / step : 0);
    this.lastPosition.copy(pose.position);
  }

  /** Ayrıntısı çizilen katlar: bulunulan, geçilen ve kesiti henüz kapanmamış olan. Meydanda lobi camdan görünür. */
  private get shownLevels(): number[] {
    const levels = [...this.journey.shownLevels, this.cut.activeLevel, this.journey.place.frame === "street" ? 1 : null].filter((level) => level !== null);
    return [...new Set(levels)];
  }

  private showNextRoom() {
    const { level, index } = this.nextRoom!;
    const room = this.tower.plans[level - 1]?.rooms[index];
    if (!room || !this.interiors.get(level)) return;
    this.nextRoom = null;
    const pose: CameraPose = { ...this.journey.pose, shiftX: 0, shiftY: 0 };
    this.studio.capture("arka", pose, dayPartOf(towerClock.value));
    this.viewer.open(level, room);
  }

  /** Kesit: kat ayrıntısı hazır olunca açılır, yer değişince önce kapanır. */
  private updateCut(delta: number) {
    const { journey, cut } = this;
    const wanted = journey.place.frame === "model" ? journey.place.level : null;
    const isReady = wanted !== null && (this.reveal[wanted] ?? 0) >= 1;
    if (journey.isCut && journey.veil > 0.99) {
      const old = this.interiors.get(cut.level ?? 0);
      if (old && cut.level !== wanted) closeInterior(old);
      cut.snap(wanted !== null && this.interiors.get(wanted) ? wanted : null);
    } else cut.update(delta, wanted, isReady);
    cut.isMasked = this.viewer.active !== null;
    cut.apply(this.uniforms, this.interiors.get(cut.level ?? 0));
    // Tam açılınca kalkan katlar hiç gönderilmez; kapanmaya başladığı karede geri gelir.
    this.tower.setOpen(cut.isOpen && !cut.isMasked ? cut.level : null);
    const open = cut.isOpen && journey.phase === "model" ? cut.level : null;
    if (open !== this.openLevel) {
      this.openLevel = open;
      this.inside?.onOpen(open);
    }
  }

  /** Saat değiştiyse bütün ışıkları yazar; tek maliyeti uniform güncellemesidir. */
  private updateTime(delta: number) {
    towerClock.update(delta);
    if (towerClock.value === this.shownTime) return;
    this.shownTime = towerClock.value;
    const light = sampleDaylight(this.shownTime, this.daylight);
    writeDaylight(this.uniforms, light);
    this.sun.position.copy(light.direction).multiplyScalar(100);
    this.sun.color.setRGB(light.sun.x, light.sun.y, light.sun.z);
    this.sun.intensity = 3.1;
    this.fill.color.setRGB(light.sky.x, light.sky.y, light.sky.z);
    this.fill.groundColor.setRGB(0.3 * light.sky.x + 0.06 * light.sun.x + 0.016, 0.28 * light.sky.y + 0.05 * light.sun.y + 0.009, 0.26 * light.sky.z + 0.04 * light.sun.z + 0.004);
    this.fill.intensity = 1.9;
  }

  get bloomThreshold() {
    return this.daylight.bloom;
  }

  /** Ayrıntılı kat, kaba hâlinin yerini noktasal erimeyle alır ve dönüşte aynı yoldan geri verir. */
  private updateFloors(delta: number) {
    const { journey } = this;
    const shown = this.shownLevels;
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

    // Ekranda olan ya da hâlâ eriyen kat bellekten bırakılmaz. Kesitten kesite geçerken evre değişmediği için
    // liste evreye değil, görünen katlara bağlıdır.
    const kept = this.reveal.flatMap((value, level) => (value > 0 || shown.includes(level) ? [level] : []));
    if (kept.join() !== this.kept) {
      this.kept = kept.join();
      this.interiors.keep(kept);
    }

    // Camı geçip oturunca dışarının görünmeyen katları çizimden çıkar.
    const level = this.viewer.active?.level ?? (journey.phase === "inside" ? journey.place.level : null);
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
      if (this.journey.place.frame === "street") goal = 1;
      else if (selected !== null) goal = level === selected ? 1.12 : 0.5;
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
    // Çizgi, kartı kulenin siluetinin dışına taşıyacak kadar uzar. Sağdaki kat listesine sığmazsa kart sola açılır.
    const silhouette = Math.abs(profile.point(Math.atan2(-this.camera.position.x, this.camera.position.z), y, 1, 0.8, this.edge).project(this.camera).x * 0.5 + 0.5) * width;
    const toRight = Math.max(x, silhouette) + CARD.width + CARD.list < width;
    const rim = profile.point(Math.atan2(-this.camera.position.x, this.camera.position.z) + (toRight ? 0 : Math.PI), y, 1, 0.8, this.edge).project(this.camera);
    const reach = Math.max(40, Math.abs((rim.x * 0.5 + 0.5) * width - x) + 26);
    this.tag.style.setProperty("--uzunluk", `${reach.toFixed(1)}px`);
    this.tag.style.transform = `translate3d(${x.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
    this.tag.dataset.side = toRight ? "right" : "left";
  }
}
