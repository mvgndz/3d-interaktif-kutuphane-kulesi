import { Vector3 } from "three";
import { enterFlight, Flight, leaveFlight, strollFlight, switchFlight } from "../controls/flight";
import { LookRig } from "../controls/look-rig";
import { ModelRig, type BookView } from "../controls/model-rig";
import { OrbitRig } from "../controls/orbit-rig";
import { copyPose, createPose, type CameraPose, type ViewInsets } from "../controls/pose";
import { outsideRoute } from "../controls/routes";
import { WalkRig } from "../walk/walk-rig";
import type { FloorPlan, ViewId } from "./interior/plan";
import { stopOf, type StopId } from "./street";
import type { TowerProfile } from "./tower/profile";

/**
 * Okurun bulunduğu yer. `frame` yoksa kat numarası içeride olduğunu gösterir; "model" aynı katın dışarıdan
 * görünen kesiti, "street" meydandaki duruşlardır.
 */
export type Place = { level: number | null; view: ViewId; /** Okur sabit bakışta değil, yürüyor. */ walking?: boolean; frame?: "model" | "street"; stop?: StopId; /** Rafta gösterilecek kitap; yerini sahne bulur. */ book?: string };
/** Kitabın başında duruş; kesitte kamera yaklaşır, içeride okur rafın önüne gider. */
export type BookStand = BookView & { position: { x: number; y: number; z: number }; target: { x: number; y: number; z: number }; fov: number };
/** Arayüzün bilmesi gereken an. */
export type Phase = "outside" | "moving" | "inside" | "model" | "street";
type Seat = "orbit" | "look" | "walk" | "model" | "street";

const VEIL = { close: 0.24, open: 0.42 };
type Jump = { clock: number; hasLanded: boolean };

/**
 * Kameranın nerede olduğunu ve nereye gittiğini yöneten durum makinesi. Uçuş ortasında hedef değişirse
 * yeni yol, kameranın o anki yerinden çizilir.
 */
export class Journey {
  readonly orbit: OrbitRig;
  readonly look = new LookRig();
  readonly walk = new WalkRig();
  readonly model = new ModelRig();
  /** Meydandaki sabit duruşlar. */
  readonly street = new LookRig();
  readonly pose = createPose();
  place: Place = { level: null, view: "salon" };
  phase: Phase = "outside";
  /** Gözün o an içinde bulunduğu kat; dışarıdaysa null. */
  inside: number | null = null;
  /** Uçuşla ayrılınan kat; kamera varana kadar ayrıntılı kalır, okurun gözünün önünde erimez. */
  private departed: number | null = null;
  /** 0 açık, 1 kapalı. Hareket azaltma açıkken ve doğrudan bağlantıyla girişte kullanılır. */
  veil = 0;
  reducedMotion = false;
  private flight: Flight | null = null;
  private jump: Jump | null = null;
  /** Uçuş yokken pozu veren kamera. */
  private seat: Seat = "orbit";
  /** Oda görünümünden doğrudan yürümeye inişte kameranın yeri. */
  private arrival: CameraPose | null = null;
  private wasStarted = false;
  /** Sabit bakışta önünde durulan kitap. */
  private stand: BookStand | null = null;

  constructor(private readonly profile: TowerProfile, private readonly plans: readonly FloorPlan[], private readonly isReady: (level: number) => boolean) {
    this.orbit = new OrbitRig(profile);
  }

  setViewport(width: number, height: number, insets: ViewInsets) {
    this.orbit.setViewport(width, height, insets);
    this.look.setViewport(width, height, insets);
    this.walk.setViewport(width, height, insets);
    this.model.setViewport(width, height, insets);
    this.street.setViewport(width, height, insets);
  }

  setReducedMotion(value: boolean) {
    this.reducedMotion = value;
    this.orbit.reducedMotion = value;
    this.look.reducedMotion = value;
    this.walk.reducedMotion = value;
    this.model.reducedMotion = value;
    this.street.reducedMotion = value;
  }

  /** Yolculuk sırasında ayrıntısı görünmesi gereken katlar. */
  get shownLevels(): number[] {
    return [...new Set([this.place.level, this.inside, this.departed].filter((level) => level !== null))];
  }

  private planOf(level: number) {
    return this.plans[level - 1]!;
  }

  private viewOf({ level, view }: Place) {
    if (this.stand) return this.stand;
    const plan = this.planOf(level!);
    return plan.waypoints.find((point) => point.id === view) ?? plan.waypoints[0]!;
  }

  go(next: Place) {
    const previous = this.place;
    const isIndoors = next.level !== null && next.frame === undefined;
    if (previous.level === next.level && previous.frame === next.frame && previous.stop === next.stop && (!isIndoors || (previous.view === next.view && Boolean(previous.walking) === Boolean(next.walking)))) return;
    this.place = next;
    this.stand = null;
    if (this.arrival && next.walking) {
      copyPose(this.arrival, this.pose);
      this.arrival = null;
      this.land();
      return;
    }
    // Kesitten kesite geçerken uçuş yoktur: kamera bina boyunca kayar, çatıyı Cutaway indirip kaldırır.
    if (next.frame === "model" && previous.frame === "model" && this.phase === "model" && !this.reducedMotion) {
      this.model.setPlan(this.planOf(next.level!));
      return;
    }
    // Yürümeye geçmek bir yolculuk değildir: okur olduğu yerden adım atar. Yoldaysa inişte yürümeye başlar.
    if (next.walking && previous.level === next.level && previous.frame === next.frame) {
      if (this.phase === "inside") this.land();
      return;
    }
    // İlk açılışta (?kat= bağlantısı) uçacak bir yer yoktur; perde açılınca okur zaten içeridedir.
    if (this.reducedMotion || !this.wasStarted) {
      this.jump = { clock: this.wasStarted ? 0 : VEIL.close, hasLanded: false };
      this.veil = this.wasStarted ? this.veil : 1;
      this.phase = "moving";
      return;
    }
    this.jump = null;
    this.veil = 0;
    this.departed = this.inside ?? this.departed;
    this.flight = this.plot(next);
    this.phase = "moving";
  }

  /** Bulunulan katta bir kitaba gider; null kattaki olağan bakışa döner. Kat değişmez. */
  showBook(stand: BookStand | null) {
    if (this.phase === "model") {
      this.model.setFocus(stand);
      return;
    }
    if (this.phase !== "inside" || this.place.walking || this.stand?.id === stand?.id) return;
    this.stand = stand;
    if (this.reducedMotion) {
      this.jump = { clock: 0, hasLanded: false };
      this.phase = "moving";
      return;
    }
    const to = this.look.poseFor(this.viewOf(this.place), createPose());
    this.flight = strollFlight(this.planOf(this.place.level!), this.pose, to);
    this.phase = "moving";
  }

  /** Odadaki kameradan, aynı yerde ve aynı yöne bakarak yürümeye geçmek için bir sonraki `go` çağrısını hazırlar. */
  arriveAt(pose: CameraPose) {
    this.arrival = copyPose(pose, createPose());
  }

  private seatFor({ level, frame, walking }: Place): Seat {
    if (frame) return frame;
    return level === null ? "orbit" : walking ? "walk" : "look";
  }

  private plot(next: Place): Flight {
    const from = this.pose;
    const leaving = this.inside === null ? null : this.planOf(this.inside);
    const isIndoors = next.level !== null && next.frame === undefined;
    if (!isIndoors) {
      const to = next.frame === "model" ? this.model.settle(this.planOf(next.level!))
        : next.frame === "street" ? this.street.poseFor(stopOf(next.stop ?? "giris"), createPose())
        : this.orbit.settleOutside(leaving ? Math.PI / 2 - Math.atan2(leaving.portal.z, leaving.portal.x) + 0.42 : Math.atan2(from.position.x, from.position.z));
      if (leaving) return leaveFlight(leaving, from, to);
      const points = [...outsideRoute(from.position, to.position), to.position.clone()];
      const length = points.reduce((sum, point, i) => (i ? sum + point.distanceTo(points[i - 1]!) : 0), 0);
      return new Flight(from, to, { points, crossings: [] }, () => [], Math.min(2.6, 1.35 + length * 0.012));
    }
    const plan = this.planOf(next.level!);
    const to = this.look.poseFor(this.viewOf(next), createPose());
    if (this.inside === null) return enterFlight(plan, from, to);
    return this.inside === next.level ? strollFlight(plan, from, to) : switchFlight(this.planOf(this.inside), plan, from, to);
  }

  private land() {
    const { level, frame } = this.place;
    this.flight = null;
    this.departed = null;
    this.seat = this.seatFor(this.place);
    this.phase = frame ?? (level === null ? "outside" : "inside");
    if (frame === "model") this.model.settle(this.planOf(level!));
    if (frame === "street") this.street.settle(stopOf(this.place.stop ?? "giris"));
    if (frame || level === null) return;
    if (!this.place.walking) this.look.settle(this.viewOf(this.place));
    else if (this.jump) this.walk.start(this.planOf(level), this.look.poseFor(this.viewOf(this.place), createPose()));
    else this.walk.start(this.planOf(level), this.pose);
  }

  private updateJump(delta: number) {
    const jump = this.jump!;
    const { level } = this.place;
    jump.clock += delta;
    if (!jump.hasLanded) {
      this.veil = Math.min(1, Math.max(this.veil, jump.clock / VEIL.close));
      if (this.veil < 1 || (level !== null && !this.isReady(level))) return;
      if (level === null && !this.place.frame) this.orbit.settleOutside(0.36);
      this.land();
      this.phase = "moving";
      jump.hasLanded = true;
      jump.clock = 0;
      return;
    }
    this.veil = Math.max(0, 1 - jump.clock / VEIL.open);
    if (this.veil > 0) return;
    this.jump = null;
    this.phase = this.place.frame ?? (level === null ? "outside" : "inside");
  }

  update(delta: number, isPressed: boolean): CameraPose {
    this.wasStarted = true;
    if (this.jump) this.updateJump(delta);
    if (this.flight) {
      const isReady = this.place.level === null || this.place.frame !== undefined || this.isReady(this.place.level);
      copyPose(this.flight.update(delta, isReady), this.pose);
      if (this.flight.isDone) this.land();
    } else {
      const { seat } = this;
      copyPose(seat === "orbit" ? this.orbit.update(delta, isPressed) : this[seat].update(delta), this.pose);
    }
    this.inside = this.locate(this.pose.position);
    return this.pose;
  }

  /** Cephe çizgisinin içindeyse hangi katta. */
  private locate({ x, y, z }: Vector3): number | null {
    if (Math.hypot(x, z) > this.profile.radius(Math.atan2(z, x), y)) return null;
    return Math.min(this.plans.length, Math.max(1, 1 + Math.floor((y - this.profile.floorY(1)) / (this.profile.floorY(2) - this.profile.floorY(1)))));
  }

  /** O an girdiyi alan kamera. */
  get handler() {
    if (this.phase === "moving") return null;
    return this[this.seat];
  }

  get isWalking() {
    return this.phase === "inside" && this.seat === "walk";
  }

  /** Örtü kapalıyken yer değiştiriliyor; katlar erimeden, bir anda yer değiştirir. */
  get isCut() {
    return this.jump !== null;
  }

  /** Camın dışında 0, içinde 1; ses filtresi bu değerle kayar. */
  get indoor(): number {
    const { x, y, z } = this.pose.position;
    const gap = Math.hypot(x, z) - this.profile.radius(Math.atan2(z, x), Math.min(y, this.profile.roofY));
    return Math.min(1, Math.max(0, (1.6 - gap) / 3.2));
  }
}
