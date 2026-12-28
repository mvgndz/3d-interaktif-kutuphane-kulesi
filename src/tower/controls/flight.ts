import { CatmullRomCurve3, MathUtils, Vector3 } from "three";
import type { FloorPlan } from "../scene/interior/plan";
import { copyPose, createPose, type CameraPose } from "./pose";
import { insideRoute, outsideRoute, portalPoints } from "./routes";

/**
 * power3 giriş-çıkış; kalkışı biraz öne alınmıştır ki tıklamaya geç yanıt veriyormuş gibi durmasın.
 * `turn` anında iki eğrinin hem değeri hem hızı eşittir.
 */
const EASE = { turn: 0.42, share: 0.475, rise: 2.4, fall: 3 };
export function easeInOut(t: number): number {
  const { turn, share, rise, fall } = EASE;
  return t < turn ? share * (t / turn) ** rise : 1 - (1 - share) * ((1 - t) / (1 - turn)) ** fall;
}

type Gaze = { at: number; point: Vector3 };
type Leg = { points: Vector3[]; /** Camın denk geldiği nokta dizinleri. */ crossings: number[] };

const interior = ({ furniture, frame }: FloorPlan) => new Vector3(furniture.fire.x, frame.y + 1.1, furniture.fire.z);

/** Tek uçuş: konum eğrisi, bakış durakları ve hazır olmayan kat için bekleme noktası. */
export class Flight {
  private readonly curve: CatmullRomCurve3;
  private readonly gaze: Gaze[];
  private readonly from: CameraPose;
  private readonly to: CameraPose;
  private readonly pose = createPose();
  private clock = 0;
  private pace = 1;
  /** Camın geçildiği yol oranları. */
  readonly crossings: number[];

  constructor(from: CameraPose, to: CameraPose, leg: Leg, gaze: (crossings: number[]) => Gaze[], readonly seconds: number) {
    this.from = copyPose(from, createPose());
    this.to = copyPose(to, createPose());
    this.curve = new CatmullRomCurve3(leg.points, false, "centripetal");
    this.curve.arcLengthDivisions = Math.max(200, leg.points.length * 40);
    const lengths = this.curve.getLengths();
    const total = lengths.at(-1)!;
    this.crossings = leg.crossings.map((index) => lengths[Math.round((index / (leg.points.length - 1)) * (lengths.length - 1))]! / total);
    this.gaze = [{ at: 0, point: this.from.target }, ...gaze(this.crossings), { at: 1, point: this.to.target }];
  }

  get isDone() {
    return this.clock >= this.seconds;
  }

  /**
   * `isReady` yanlışsa kat hâlâ kuruluyordur: kamera camın önüne kadar gider ve orada süzülerek bekler,
   * boş bir odaya girmez.
   */
  update(delta: number, isReady: boolean): CameraPose {
    const gate = this.crossings.at(-1);
    const here = easeInOut(this.clock / this.seconds);
    const wanted = isReady || gate === undefined ? 1 : MathUtils.clamp((gate * 0.9 - here) / (gate * 0.45), 0, 1);
    this.pace += (wanted - this.pace) * (1 - Math.exp(-delta * 5));
    this.clock = Math.min(this.seconds, this.clock + delta * this.pace);
    return this.sample(easeInOut(this.clock / this.seconds));
  }

  sample(share: number): CameraPose {
    this.curve.getPointAt(MathUtils.clamp(share, 0, 1), this.pose.position);
    let index = 0;
    while (index < this.gaze.length - 2 && this.gaze[index + 1]!.at <= share) index += 1;
    const [a, b] = [this.gaze[index]!, this.gaze[index + 1]!];
    this.pose.target.lerpVectors(a.point, b.point, MathUtils.smootherstep(share, a.at, b.at));
    const settle = MathUtils.smootherstep(share, 0.25, 1);
    this.pose.fov = MathUtils.lerp(this.from.fov, this.to.fov, settle);
    this.pose.shiftX = MathUtils.lerp(this.from.shiftX, this.to.shiftX, settle);
    this.pose.shiftY = MathUtils.lerp(this.from.shiftY, this.to.shiftY, settle);
    return this.pose;
  }
}

const seconds = (points: Vector3[], from: number, perMetre: number, least: number, most: number) => {
  const length = points.reduce((sum, point, i) => (i ? sum + point.distanceTo(points[i - 1]!) : 0), 0);
  return MathUtils.clamp(from + length * perMetre, least, most);
};

/** Dışarıdan kata: şehir planından hızlanır, camın ortasından girer, bakış noktasına oturur. */
export function enterFlight(plan: FloorPlan, from: CameraPose, to: CameraPose): Flight {
  const portal = portalPoints(plan);
  const outside = outsideRoute(from.position, portal[0]!);
  const inside = insideRoute(plan, portal[3]!, to.position).slice(1);
  const points = [...outside, ...portal, ...inside];
  return new Flight(from, to, { points, crossings: [outside.length + 2] }, ([crossing = 0.9]) => [
    { at: crossing * 0.62, point: interior(plan) },
    { at: MathUtils.lerp(crossing, 1, 0.12), point: interior(plan) },
  ], seconds(points, 2.7, 0.017, 3.4, 5));
}

/** Kattan dışarıya: aynı yolun tersi. */
export function leaveFlight(plan: FloorPlan, from: CameraPose, to: CameraPose): Flight {
  const portal = portalPoints(plan);
  const outside = outsideRoute(to.position, portal[0]!);
  const inside = insideRoute(plan, portal[3]!, from.position).slice(1);
  const points = [...outside, ...portal, ...inside].reverse();
  return new Flight(from, to, { points, crossings: [inside.length + 1] }, ([crossing = 0.1]) => [
    { at: crossing * 0.85, point: interior(plan) },
    { at: MathUtils.lerp(crossing, 1, 0.4), point: interior(plan) },
  ], seconds(points, 2.6, 0.016, 3.2, 4.6));
}

/** Kattan kata: camdan çıkar, cephe boyunca yükselir veya alçalır, öteki kattan girer. */
export function switchFlight(a: FloorPlan, b: FloorPlan, from: CameraPose, to: CameraPose): Flight {
  const [exit, entry] = [portalPoints(a), portalPoints(b)];
  const leaving = insideRoute(a, from.position, exit[3]!).slice(0, -1);
  const across = outsideRoute(exit[0]!, entry[0]!).slice(1);
  const arriving = insideRoute(b, entry[3]!, to.position).slice(1);
  const points = [...leaving, ...exit.toReversed(), ...across, ...entry, ...arriving];
  const first = leaving.length + 1;
  const second = leaving.length + exit.length + across.length + 2;
  return new Flight(from, to, { points, crossings: [first, second] }, ([out = 0.2, back = 0.8]) => [
    { at: out * 0.8, point: interior(a) },
    { at: MathUtils.lerp(out, back, 0.22), point: interior(a) },
    { at: MathUtils.lerp(out, back, 0.72), point: interior(b) },
    { at: MathUtils.lerp(back, 1, 0.12), point: interior(b) },
  ], seconds(points, 3.4, 0.035, 4.4, 6));
}

/** Aynı katta bakış noktaları arası. Bakış, kamerayla birlikte çekirdeğin çevresinden döner. */
export function strollFlight(plan: FloorPlan, from: CameraPose, to: CameraPose): Flight {
  const points = insideRoute(plan, from.position, to.position);
  const targets = insideRoute(plan, from.target, to.target).slice(1, -1);
  return new Flight(from, to, { points, crossings: [] }, () => targets.map((point, i) => ({ at: (i + 1) / (targets.length + 1), point: point.setY(MathUtils.lerp(from.target.y, to.target.y, (i + 1) / (targets.length + 1))) })), seconds(points, 1.1, 0.17, 1.5, 3.2));
}
