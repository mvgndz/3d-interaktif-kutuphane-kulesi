import { Vector3 } from "three";
import { enterFlight, Flight, leaveFlight, strollFlight, switchFlight } from "../controls/flight";
import { LookRig } from "../controls/look-rig";
import { OrbitRig } from "../controls/orbit-rig";
import { copyPose, createPose, type CameraPose, type ViewInsets } from "../controls/pose";
import { outsideRoute } from "../controls/routes";
import { WalkRig } from "../walk/walk-rig";
import type { FloorPlan, ViewId } from "./interior/plan";
import type { TowerProfile } from "./tower/profile";

export type Place = { level: number | null; view: ViewId; /** Okur sabit bakışta değil, yürüyor. */ walking?: boolean };
/** Arayüzün bilmesi gereken an: dışarıda, yolda ya da bir katın içinde. */
export type Phase = "outside" | "moving" | "inside";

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
  private seat: "orbit" | "look" | "walk" = "orbit";
  private wasStarted = false;

  constructor(private readonly profile: TowerProfile, private readonly plans: readonly FloorPlan[], private readonly isReady: (level: number) => boolean) {
    this.orbit = new OrbitRig(profile);
  }

  setViewport(width: number, height: number, insets: ViewInsets) {
    this.orbit.setViewport(width, height, insets);
    this.look.setViewport(width, height, insets);
    this.walk.setViewport(width, height, insets);
  }

  setReducedMotion(value: boolean) {
    this.reducedMotion = value;
    this.orbit.reducedMotion = value;
    this.look.reducedMotion = value;
    this.walk.reducedMotion = value;
  }

  /** Yolculuk sırasında ayrıntısı görünmesi gereken katlar. */
  get shownLevels(): number[] {
    return [...new Set([this.place.level, this.inside, this.departed].filter((level) => level !== null))];
  }

  private planOf(level: number) {
    return this.plans[level - 1]!;
  }

  private viewOf({ level, view }: Place) {
    const plan = this.planOf(level!);
    return plan.waypoints.find((point) => point.id === view) ?? plan.waypoints[0]!;
  }

  go(next: Place) {
    const previous = this.place;
    if (previous.level === next.level && (next.level === null || (previous.view === next.view && previous.walking === next.walking))) return;
    this.place = next;
    // Yürümeye geçmek bir yolculuk değildir: okur olduğu yerden adım atar. Yoldaysa inişte yürümeye başlar.
    if (next.walking && previous.level === next.level) {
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

  private plot(next: Place): Flight {
    const from = this.pose;
    if (next.level === null) {
      const leaving = this.inside === null ? null : this.planOf(this.inside);
      const azimuth = leaving ? Math.PI / 2 - Math.atan2(leaving.portal.z, leaving.portal.x) + 0.42 : Math.atan2(from.position.x, from.position.z);
      const home = this.orbit.settleOutside(azimuth);
      return leaving ? leaveFlight(leaving, from, home) : new Flight(from, home, { points: [...outsideRoute(from.position, home.position), home.position.clone()], crossings: [] }, () => [], 2.4);
    }
    const plan = this.planOf(next.level);
    const to = this.look.poseFor(this.viewOf(next), createPose());
    if (this.inside === null) return enterFlight(plan, from, to);
    return this.inside === next.level ? strollFlight(plan, from, to) : switchFlight(this.planOf(this.inside), plan, from, to);
  }

  private land() {
    const { level } = this.place;
    this.flight = null;
    this.departed = null;
    this.seat = level === null ? "orbit" : this.place.walking ? "walk" : "look";
    this.phase = level === null ? "outside" : "inside";
    if (level === null) return;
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
      if (level === null) this.orbit.settleOutside(0.36);
      this.land();
      this.phase = "moving";
      jump.hasLanded = true;
      jump.clock = 0;
      return;
    }
    this.veil = Math.max(0, 1 - jump.clock / VEIL.open);
    if (this.veil > 0) return;
    this.jump = null;
    this.phase = level === null ? "outside" : "inside";
  }

  update(delta: number, isPressed: boolean): CameraPose {
    this.wasStarted = true;
    if (this.jump) this.updateJump(delta);
    if (this.flight) {
      copyPose(this.flight.update(delta, this.place.level === null || this.isReady(this.place.level)), this.pose);
      if (this.flight.isDone) this.land();
    } else copyPose(this.seat === "walk" ? this.walk.update(delta) : this.seat === "look" ? this.look.update(delta) : this.orbit.update(delta, isPressed), this.pose);
    this.inside = this.locate(this.pose.position);
    return this.pose;
  }

  /** Cephe çizgisinin içindeyse hangi katta. */
  private locate({ x, y, z }: Vector3): number | null {
    if (Math.hypot(x, z) > this.profile.radius(Math.atan2(z, x), y)) return null;
    return Math.min(this.profile.floorCount, Math.max(1, 1 + Math.floor((y - this.profile.floorY(1)) / (this.profile.floorY(2) - this.profile.floorY(1)))));
  }

  /** O an girdiyi alan kamera. */
  get handler() {
    if (this.phase === "moving") return null;
    return this.seat === "walk" ? this.walk : this.seat === "look" ? this.look : this.orbit;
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
