import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { easeInOut, enterFlight, leaveFlight, switchFlight, type Flight } from "@/tower/controls/flight";
import { createPose, type CameraPose } from "@/tower/controls/pose";
import { clearance, distanceTo } from "@/tower/scene/interior/colliders";
import { designFor } from "@/tower/scene/interior/design";
import { createFloorPlan, overlaps, surfaceAt, zoneAt, type FloorPlan } from "@/tower/scene/interior/plan";
import { Journey, type Place } from "@/tower/scene/journey";
import { finish, TaskQueue, type Task } from "@/tower/scene/tasks";
import { createProfile, FLOOR_HEIGHT, GALLERY_HEIGHT, type TowerProfile } from "@/tower/scene/tower/profile";
import { buildFloorGlass, buildGlassGeometry } from "@/tower/scene/tower/shell-geometry";
import { parseFloor } from "@/tower/ui/use-tower-address";

const towers = [4, 5, 6].map((count) => ({ count, profile: createProfile(count) }));
const every = towers.flatMap(({ count, profile }) => Array.from({ length: count }, (_, i) => ({ name: `${count} katlı kulenin ${i + 1}. katı`, profile, plan: createFloorPlan(profile, i + 1) })));

describe.each(every)("kat planı: $name", ({ profile, plan }) => {
  it("mobilyalar birbirine ve cama girmez", () => {
    expect(overlaps(plan)).toEqual([]);
    for (const collider of plan.colliders) {
      if (collider.shape === "arc") continue;
      const reach = collider.shape === "circle" ? collider.radius : collider.halfDepth;
      expect(plan.frame.outer(Math.atan2(collider.z, collider.x)) - Math.hypot(collider.x, collider.z), collider.id).toBeGreaterThan(reach * 0.5);
      expect(Math.hypot(collider.x, collider.z) - plan.frame.inner, collider.id).toBeGreaterThan(reach * 0.5);
    }
  });

  it("perde kapandığında locadaki hiçbir eşyaya değmez", () => {
    const { curtains, daybed, telescope, tables, lamps } = plan.furniture;
    const span = curtains.to - curtains.from;
    const room = (theta: number) => plan.frame.plumb(theta) - 0.18;
    for (const share of [0, 0.25, 0.5, 0.75, 1]) expect(room(daybed.from + (daybed.to - daybed.from) * share) - daybed.radius).toBeGreaterThan(daybed.depth / 2);
    for (const [item, reach] of [[telescope, 0.42], [tables[1], 0.2], [lamps[1]!, 0.22]] as const) {
      expect((((item.theta - curtains.from) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).toBeLessThan(span);
      expect(room(item.theta) - item.radius).toBeGreaterThan(reach);
    }
  });

  it("bakış noktaları boş zemindedir ve kendi bölgesine bakar", () => {
    for (const point of plan.waypoints) expect(clearance(plan.frame, plan.colliders, point.position), point.id).toBeGreaterThan(0.3);
    expect(plan.waypoints.filter((point) => point.isMain).map((point) => point.id)).toEqual(["salon", "galeri", "loca", "kitaplik"]);
    expect(zoneAt(plan, plan.waypoints.find((point) => point.id === "salon")!.position)).toBe("salon");
    expect(zoneAt(plan, plan.furniture.telescope)).toBe("loca");
    expect(zoneAt(plan, plan.furniture.console)).toBe("rehber");
  });

  it("giriş penceresi cephenin üstünde, kayıtlardan ve tavandan uzaktadır", () => {
    const { portal, frame } = plan;
    expect(Math.hypot(portal.x, portal.z)).toBeCloseTo(profile.radius(Math.atan2(portal.z, portal.x), portal.y), 3);
    expect(portal.clearance).toBeGreaterThan(0.4);
    expect(portal.y - frame.y).toBeLessThan(GALLERY_HEIGHT - 1);
    expect(portal.x * portal.normal.x + portal.z * portal.normal.z).toBeGreaterThan(0);
    // Geçiş hattında mobilya yoktur.
    for (const collider of plan.colliders) expect(distanceTo(collider, { x: portal.x - portal.normal.x * 0.4, z: portal.z - portal.normal.z * 0.4 }), collider.id).toBeGreaterThan(0.2);
  });

  it("zemin türleri bölgelerle örtüşür", () => {
    const { fire, pedestals, ladder } = plan.furniture;
    expect(surfaceAt(plan, fire)).toBe("carpet");
    expect(pedestals.every((item) => surfaceAt(plan, item) === "stone")).toBe(true);
    expect(surfaceAt(plan, { x: Math.cos(ladder) * (plan.frame.inner + 0.5), z: Math.sin(ladder) * (plan.frame.inner + 0.5) })).toBe("wood");
  });

  it("kitap kancaları benzersizdir, raflar taş duvara ve asansöre taşmaz", () => {
    const { anchors, design, shelfBays, wall, frame } = plan;
    expect(new Set(anchors.map((anchor) => anchor.id)).size).toBe(anchors.length);
    expect(anchors.filter((anchor) => anchor.kind === "pedestal")).toHaveLength(design.pedestals);
    expect(anchors.filter((anchor) => anchor.kind === "shelf")).toHaveLength(shelfBays.length * 2);
    // Taş duvar, asansör ve oniks pano dışında kalan her göz raftır.
    expect(shelfBays.length).toBeGreaterThanOrEqual(12);
    const inside = (theta: number, { from, to }: { from: number; to: number }) => ((((theta - from) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) < to - from;
    for (const { theta } of shelfBays) expect(inside(theta, wall.stone) || inside(theta, wall.lift) || inside(theta, wall.onyx)).toBe(false);
    for (const { position, kind } of anchors) {
      // Sehpadaki seçki alçaktır; öteki kitaplar göz hizasındadır.
      expect(position.y).toBeGreaterThan(frame.y + (kind === "table" ? 0.45 : 0.9));
      expect(position.y).toBeLessThan(frame.y + 2.2);
    }
  });
});

it("komşu katlar birbirinin kopyası değildir", () => {
  for (let level = 1; level < 6; level += 1) {
    const [a, b] = [designFor(level), designFor(level + 1)];
    expect(a.wood).not.toBe(b.wood);
    expect(a.carpet.field).not.toBe(b.carpet.field);
    expect(a.pendant === b.pendant && a.hand === b.hand).toBe(false);
  }
  expect(designFor(1)).toMatchObject({ isLobby: true, pedestals: 7 });
});

it("içeriden görünen cam, dış cephenin camıyla köşe köşe aynıdır", () => {
  const profile = createProfile(5);
  const key = (values: ArrayLike<number>, i: number) => [0, 1, 2].map((axis) => values[i * 3 + axis]!.toFixed(4)).join();
  const outside = buildGlassGeometry(profile, 11).getAttribute("position").array;
  const known = new Set(Array.from({ length: outside.length / 3 }, (_, i) => key(outside, i)));
  const inside = buildFloorGlass(profile, 3).getAttribute("position").array;
  for (let i = 0; i < inside.length / 3; i += 1) expect(known.has(key(inside, i))).toBe(true);
});

const poseAt = (position: Vector3, target: Vector3): CameraPose => Object.assign(createPose(), { position, target });
const seat = (plan: FloorPlan) => { const { position, target } = plan.waypoints[0]!; return poseAt(new Vector3(position.x, position.y, position.z), new Vector3(target.x, target.y, target.z)); };
const orbit = (azimuth: number) => poseAt(new Vector3(Math.sin(azimuth) * 95, 17, Math.cos(azimuth) * 95), new Vector3(0, 19, 0));

/** Yol boyunca sık örnek alır ve kameranın hiçbir yüzeyin içinden geçmediğini doğrular. */
function expectClear(flight: Flight, profile: TowerProfile, portals: FloorPlan[]) {
  let previous: Vector3 | null = null;
  for (let i = 0; i <= 700; i += 1) {
    const { position, target } = flight.sample(i / 700);
    const radius = Math.hypot(position.x, position.z);
    const gap = radius - profile.radius(Math.atan2(position.z, position.x), Math.min(position.y, profile.topY));
    expect(position.y).toBeGreaterThan(2);
    // Cam çizgisine yalnızca giriş penceresinin içinden yaklaşılır.
    if (Math.abs(gap) < 0.25) expect(Math.min(...portals.map(({ portal }) => position.distanceTo(new Vector3(portal.x, portal.y, portal.z))))).toBeLessThan(0.75);
    if (gap < 0) {
      const level = Math.floor((position.y - profile.floorY(1)) / FLOOR_HEIGHT) + 1;
      const height = position.y - profile.floorY(level);
      expect(radius).toBeGreaterThan(profile.coreRadius(level) + 0.5);
      expect(height).toBeGreaterThan(1.2);
      expect(height).toBeLessThan(GALLERY_HEIGHT - 0.5);
    }
    // Bakış hiçbir an kameranın dibine düşmez; yön birden savrulmaz.
    expect(position.distanceTo(target)).toBeGreaterThan(1.2);
    const direction = target.clone().sub(position).normalize();
    if (previous) expect(direction.dot(previous)).toBeGreaterThan(0.985);
    previous = direction;
  }
}

describe("uçuş", () => {
  const profile = createProfile(5);
  const plans = [1, 2, 3, 4, 5].map((level) => createFloorPlan(profile, level));

  it.each(plans)("$level. kata her yönden camın ortasından girer ve bakış noktasına tam oturur", (plan) => {
    for (const azimuth of [0.36, 1.6, 3.1, 4.7]) {
      const [from, to] = [orbit(azimuth), seat(plan)];
      const flight = enterFlight(plan, from, to);
      expectClear(flight, profile, [plan]);
      expect(flight.sample(0).position.distanceTo(from.position)).toBeLessThan(0.01);
      expect(flight.sample(1).position.distanceTo(to.position)).toBeLessThan(0.01);
      expect(flight.sample(1).target.distanceTo(to.target)).toBeLessThan(0.01);
    }
  });

  it("dönüş ve kattan kata geçiş de aynı kurala uyar", () => {
    for (const plan of plans) expectClear(leaveFlight(plan, seat(plan), orbit(2.2)), profile, [plan]);
    for (const [a, b] of [[0, 1], [1, 4], [4, 0], [2, 3]] as const) expectClear(switchFlight(plans[a]!, plans[b]!, seat(plans[a]!), seat(plans[b]!)), profile, [plans[a]!, plans[b]!]);
  });

  it("kat hazır değilse camın önünde bekler, hazır olunca girer", () => {
    const flight = enterFlight(plans[1]!, orbit(0.36), seat(plans[1]!));
    for (let i = 0; i < 1200; i += 1) flight.update(1 / 60, false);
    const waiting = flight.update(1 / 60, false).position;
    expect(flight.isDone).toBe(false);
    expect(Math.hypot(waiting.x, waiting.z)).toBeGreaterThan(profile.radius(Math.atan2(waiting.z, waiting.x), waiting.y) + 0.5);
    for (let i = 0; i < 600; i += 1) flight.update(1 / 60, true);
    expect(flight.isDone).toBe(true);
  });

  it("hız eğrisi kesintisizdir: tekdüze artar, sıfır hızla kalkar ve durur", () => {
    const values = Array.from({ length: 1001 }, (_, i) => easeInOut(i / 1000));
    const speeds = values.slice(1).map((value, i) => value - values[i]!);
    expect(values[0]).toBe(0);
    expect(values.at(-1)).toBe(1);
    expect(Math.min(...speeds)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...speeds.slice(1).map((speed, i) => Math.abs(speed - speeds[i]!)))).toBeLessThan(5e-5);
    expect(speeds[0]).toBeLessThan(1e-6);
    expect(speeds.at(-1)).toBeLessThan(1e-6);
  });
});

describe("yolculuk", () => {
  const profile = createProfile(5);
  const plans = [1, 2, 3, 4, 5].map((level) => createFloorPlan(profile, level));
  const setup = (isReady: (level: number) => boolean = () => true) => {
    const journey = new Journey(profile, plans, isReady);
    journey.setViewport(1440, 900, { top: 0, right: 0, bottom: 0, left: 0 });
    journey.go({ level: null, view: "salon" });
    const run = (seconds: number) => { for (let i = 0; i < seconds * 60; i += 1) journey.update(1 / 60, false); };
    run(1);
    return { journey, run };
  };
  const at = (level: number | null, view: Place["view"] = "salon"): Place => ({ level, view });

  it("girer, bakış değiştirir, kat değiştirir ve kuleye döner", () => {
    const { journey, run } = setup();
    expect(journey.phase).toBe("outside");
    expect(journey.indoor).toBe(0);
    journey.go(at(2));
    expect(journey.phase).toBe("moving");
    run(6);
    expect(journey).toMatchObject({ phase: "inside", inside: 2, indoor: 1 });
    journey.go(at(2, "loca"));
    run(4);
    expect(journey.inside).toBe(2);
    journey.go(at(5));
    expect(journey.shownLevels.toSorted()).toEqual([2, 5]);
    run(7);
    expect(journey).toMatchObject({ phase: "inside", inside: 5 });
    journey.go(at(null));
    run(6);
    expect(journey).toMatchObject({ phase: "outside", inside: null, indoor: 0, shownLevels: [] });
  });

  it("uçuşun ortasında vazgeçilirse bulunduğu yerden döner, sıçramaz", () => {
    const { journey, run } = setup();
    for (const wait of [0.7, 2, 3.3, 4.1]) {
      journey.go(at(3));
      run(wait);
      const before = journey.pose.position.clone();
      journey.go(at(null));
      journey.update(1 / 60, false);
      expect(journey.pose.position.distanceTo(before)).toBeLessThan(0.6);
      run(7);
      expect(journey.phase).toBe("outside");
    }
  });

  it("hareket azaltmada uçmaz; örtü kapanır, yer değişir, örtü açılır", () => {
    const { journey, run } = setup();
    journey.setReducedMotion(true);
    run(0.1);
    const outside = journey.pose.position.clone();
    journey.go(at(4));
    let covered = 0;
    for (let i = 0; i < 90; i += 1) {
      const before = journey.pose.position.clone();
      journey.update(1 / 60, false);
      if (journey.pose.position.distanceTo(before) > 0.5) {
        expect(journey.veil).toBe(1);
        covered += 1;
      }
    }
    expect(covered).toBe(1);
    expect(journey.pose.position.distanceTo(outside)).toBeGreaterThan(20);
    run(1);
    expect(journey).toMatchObject({ phase: "inside", veil: 0 });
  });

  it("doğrudan bağlantıda kat hazır olana kadar örtü kapalı kalır", () => {
    let isReady = false;
    const journey = new Journey(profile, plans, () => isReady);
    journey.setViewport(1440, 900, { top: 0, right: 0, bottom: 0, left: 0 });
    journey.go(at(3));
    for (let i = 0; i < 200; i += 1) journey.update(1 / 60, false);
    expect(journey).toMatchObject({ veil: 1, phase: "moving" });
    isReady = true;
    for (let i = 0; i < 60; i += 1) journey.update(1 / 60, false);
    expect(journey).toMatchObject({ veil: 0, phase: "inside", inside: 3 });
  });
});

describe("iş kuyruğu", () => {
  const spin = (ms: number) => { const end = performance.now() + ms; while (performance.now() < end); };

  it("bütçeyi aşmaz, sırayı ve öne almayı korur", () => {
    const queue = new TaskQueue();
    const log: string[] = [];
    const job = function* (name: string): Task { for (let i = 0; i < 6; i += 1) { spin(1); log.push(name); yield; } };
    queue.add("a", job("a"));
    queue.add("a", job("yinelenen"));
    queue.add("b", job("b"));
    const start = performance.now();
    queue.run(3);
    expect(performance.now() - start).toBeLessThan(8);
    expect(log.length).toBeLessThan(6);
    queue.prioritize("b");
    while (!queue.isIdle) queue.run(50);
    expect(log.filter((name) => name === "yinelenen")).toEqual([]);
    expect(log.lastIndexOf("b")).toBeLessThan(log.lastIndexOf("a"));
  });

  it("başlamamış işten vazgeçilir, başlamış iş tamamlanır", () => {
    const queue = new TaskQueue();
    const log: string[] = [];
    const job = function* (name: string): Task { log.push(`${name}:baş`); spin(2); yield; log.push(`${name}:son`); };
    for (const name of ["kat-1", "kat-2", "kat-3"]) queue.add(name, job(name));
    queue.run(1);
    queue.dropWaiting((key) => key !== "kat-3");
    while (!queue.isIdle) queue.run(50);
    expect(log).toEqual(["kat-1:baş", "kat-1:son", "kat-3:baş", "kat-3:son"]);
  });

  it("dış olay beklerken aynı karede üstelemez", () => {
    const queue = new TaskQueue();
    let polls = 0;
    queue.add("bekleyen", (function* (): Task { while (polls < 3) { polls += 1; yield "wait"; } })());
    queue.run(50);
    expect(polls).toBe(1);
    expect(finish((function* (): Task<number> { yield; return 7; })())).toBe(7);
  });
});

it("adresteki kat yalnızca var olan bir kat numarasıysa kabul edilir", () => {
  expect(["1", "5", "6", "0", "02", "-1", "2.5", "abc", "", null].map((value) => parseFloor(value, 5))).toEqual([1, 5, null, null, null, null, null, null, null, null]);
});
