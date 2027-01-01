import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { ModelRig } from "@/tower/controls/model-rig";
import { PANO_PITCH, PanoRig } from "@/tower/controls/pano-rig";
import { createPose } from "@/tower/controls/pose";
import { Cutaway, CUT, powerInOut } from "@/tower/scene/cutaway";
import type { FloorInterior } from "@/tower/scene/interior/floor-interior";
import { createFloorPlan, headingOf } from "@/tower/scene/interior/plan";
import { planFor } from "@/tower/scene/interior/plan-for";
import { createRoofPlan } from "@/tower/scene/interior/roof-plan";
import { Journey, type Place } from "@/tower/scene/journey";
import { compassPoint, createPanoramaGeometry } from "@/tower/scene/room-viewer";
import { createSceneUniforms, writeDaylight } from "@/tower/scene/shaders/common";
import { STOPS } from "@/tower/scene/street";
import { createProfile, FLOOR_HEIGHT, SECTION_HEIGHT, SLAB_THICKNESS } from "@/tower/scene/tower/profile";
import { clockLabel, dayPartOf, DEFAULT_TIME, timeAtMinutes, TowerClock } from "@/tower/time/clock";
import { createDaylight, sampleDaylight } from "@/tower/time/daylight";
import { addressOf, parseView, type TowerView } from "@/tower/ui/use-tower-address";

describe("saat", () => {
  it("dört durak istenen saatleri gösterir; varsayılan altın saattir", () => {
    expect([0, 0.5, 0.72, 1].map(clockLabel)).toEqual(["10:30", "17:45", "18:55", "21:30"]);
    expect(clockLabel(DEFAULT_TIME)).toBe("17:45");
    expect(clockLabel(timeAtMinutes(18 * 60 + 40))).toBe("18:40");
    expect([0, 0.5, 0.72, 1].map(dayPartOf)).toEqual(["gunduz", "altin", "alaca", "gece"]);
  });

  it("sürükleme anında, simge yumuşakça geçer; dinleyici yalnızca değişince çağrılır", () => {
    const clock = new TowerClock();
    const listener = vi.fn();
    const stop = clock.subscribe(listener);
    clock.set(0.2);
    expect(clock.value).toBe(0.2);
    clock.set(1, true);
    expect(clock.value).toBe(0.2);
    clock.update(0.5);
    expect(clock.value).toBeGreaterThan(0.2);
    expect(clock.value).toBeLessThan(1);
    for (let i = 0; i < 20; i += 1) clock.update(0.1);
    expect(clock.value).toBe(1);
    const calls = listener.mock.calls.length;
    clock.update(1);
    clock.set(1);
    expect(listener).toHaveBeenCalledTimes(calls);
    stop();
  });

  it("ışık kesintisiz akar: hiçbir uniform sıçramaz, geçersiz değer üretmez", () => {
    const uniforms = createSceneUniforms();
    const light = createDaylight();
    let previous: number[] | null = null;
    let direction = new Vector3();
    for (let i = 0; i <= 400; i += 1) {
      writeDaylight(uniforms, sampleDaylight(i / 400, light));
      const values = [light.haze, light.horizon, light.zenith, light.sun, light.sky, light.glow, light.cool].flatMap((color) => color.toArray()).concat(light.night, light.lamp, light.onyx, light.bloom / 4);
      for (const value of values) expect(Number.isFinite(value) && value >= 0).toBe(true);
      if (previous) values.forEach((value, index) => expect(Math.abs(value - previous![index]!), `t=${i / 400} #${index}`).toBeLessThan(0.05));
      // Güneşten aya geçerken yön değişir ama o an ışık sönüktür.
      if (i > 0 && light.direction.angleTo(direction) > 0.05) expect(light.sun.length()).toBeLessThan(0.02);
      expect(light.direction.length()).toBeCloseTo(1, 5);
      previous = values;
      direction = light.direction.clone();
    }
    expect(uniforms.uNight.value).toBe(1);
  });

  it("gece oniks ve lambalar güçlenir, gündüz geri çekilir", () => {
    const [day, night] = [sampleDaylight(0, createDaylight()), sampleDaylight(1, createDaylight())];
    expect(night.onyx).toBeGreaterThan(day.onyx * 2);
    expect(night.lamp).toBeGreaterThan(day.lamp * 2);
    expect(day.sun.length()).toBeGreaterThan(night.sun.length() * 5);
  });
});

const fakeInterior = (level: number) => {
  const plan = createFloorPlan(createProfile(5), level);
  const uniform = (value: unknown) => ({ value });
  return {
    plan, cap: { visible: false }, roofGroup: { visible: true, position: { y: 0 } },
    lighting: { uniforms: { uOpen: uniform(0), uClipY: uniform(0), uRoofFade: uniform(0), uCapFade: uniform(0), uShadow: uniform({ x: 0, y: 0, z: 0, w: 0 }) } },
  } as unknown as FloorInterior;
};

describe("kat kesiti", () => {
  const profile = createProfile(5);
  const run = (cut: Cutaway, seconds: number, wanted: number | null, isReady = true) => { for (let t = 0; t < seconds; t += 1 / 60) cut.update(1 / 60, wanted, isReady); };

  it("kat hazır olmadan açılmaz, yaklaşık bir saniyede açılır", () => {
    const cut = new Cutaway(profile);
    run(cut, 1, 3, false);
    expect(cut.progress).toBe(0);
    run(cut, 0.5, 3);
    expect(cut.progress).toBeGreaterThan(0);
    expect(cut.isOpen).toBe(false);
    run(cut, CUT.open, 3);
    expect(cut.isOpen).toBe(true);
    expect([0, 0.5, 1].map(powerInOut)).toEqual([0, 0.5, 1]);
  });

  it("kattan kata geçerken önce eski çatı oturur, sonra yenisi kalkar", () => {
    const cut = new Cutaway(profile);
    run(cut, 2, 2);
    const seen: (number | null)[] = [];
    for (let i = 0; i < 150; i += 1) {
      cut.update(1 / 60, 4, true);
      if (seen.at(-1) !== cut.level) { seen.push(cut.level); if (cut.level === 4) expect(cut.progress).toBe(0); }
    }
    expect(seen).toEqual([2, 4]);
    expect(cut.isOpen).toBe(true);
  });

  it("açıkken üst katlar kalkıp erir, duvarlar kesit düzleminde biter; maskeliyken sahne kapalı çizilir", () => {
    const [cut, uniforms, interior] = [new Cutaway(profile), createSceneUniforms(), fakeInterior(2)];
    run(cut, 2, 2);
    cut.apply(uniforms, interior);
    expect(uniforms.uCut.value.x).toBeCloseTo(profile.floorY(2) + FLOOR_HEIGHT - SLAB_THICKNESS);
    expect(uniforms.uCut.value.y).toBeCloseTo(CUT.lift);
    expect(uniforms.uCut.value.z).toBe(1);
    expect(uniforms.uClip.value).toBeCloseTo(profile.floorY(2) + SECTION_HEIGHT);
    expect(interior.roofGroup.visible).toBe(false);
    expect(interior.cap!.visible).toBe(true);
    cut.isMasked = true;
    cut.apply(uniforms, interior);
    expect(uniforms.uCut.value.y).toBe(0);
    expect(interior.roofGroup.visible).toBe(true);
    expect(interior.cap!.visible).toBe(false);
  });

  it("çatı kesitinde taç dikmeleri korkulukta biter", () => {
    const [cut, uniforms] = [new Cutaway(profile), createSceneUniforms()];
    run(cut, 2, 6);
    cut.apply(uniforms, null);
    expect(uniforms.uCut.value.w).toBe(0);
    expect(uniforms.uClip.value - profile.roofY).toBeCloseTo(1.3);
  });
});

describe("maket kamerası", () => {
  const plans = [...[1, 2, 3, 4, 5].map((level) => createFloorPlan(createProfile(5), level)), createRoofPlan(createProfile(5))];
  it.each(plans)("$level. katın planı her ekranda kadraja sığar, açı 40 derecedir", (plan) => {
    for (const [width, height] of [[1440, 900], [1024, 640], [390, 844]] as const) {
      const insets = width > 700 ? { top: 0.13, right: 0, bottom: 0.19, left: 0 } : { top: 0.16, right: 0, bottom: 0.28, left: 0 };
      const rig = new ModelRig();
      rig.setViewport(width, height, insets);
      const pose = rig.settle(plan);
      const look = pose.target.clone().sub(pose.position);
      expect((Math.asin(-look.y / look.length()) * 180) / Math.PI).toBeCloseTo(40, 1);
      const [forward, right] = [look.clone().normalize(), new Vector3()];
      right.crossVectors(forward, new Vector3(0, 1, 0)).normalize();
      const up = new Vector3().crossVectors(right, forward);
      const span = Math.tan((pose.fov * Math.PI) / 360);
      for (let i = 0; i < 24; i += 1) {
        const theta = (i / 24) * Math.PI * 2;
        const radius = plan.frame.outer(theta);
        const point = new Vector3(Math.cos(theta) * radius, plan.frame.y + 0.5, Math.sin(theta) * radius).sub(pose.position);
        const depth = point.dot(forward);
        const [x, y] = [point.dot(right) / (depth * span * (width / height)), point.dot(up) / (depth * span)];
        expect(Math.abs(x)).toBeLessThan(1 - insets.left - insets.right);
        expect(Math.abs(y)).toBeLessThan(1 - insets.top - insets.bottom + 0.06);
      }
    }
  });

  it("kamera planın altına inemez, tepesine de çıkamaz", () => {
    const rig = new ModelRig();
    rig.reducedMotion = true;
    rig.setViewport(1200, 800, { top: 0, right: 0, bottom: 0, left: 0 });
    rig.settle(plans[1]!);
    for (const dy of [-5, 5]) {
      rig.drag(0, dy, false);
      const { position, target } = rig.update(1 / 60);
      const angle = (Math.asin((position.y - target.y) / position.distanceTo(target)) * 180) / Math.PI;
      expect(angle).toBeGreaterThan(20);
      expect(angle).toBeLessThan(68);
    }
  });
});

describe("360° bakış", () => {
  const room = createFloorPlan(createProfile(5), 2).rooms[0]!;
  it("yatayda sınırsız döner, dikeyde güvenli kalır, bırakınca süzülerek durur", () => {
    const rig = new PanoRig();
    rig.settle(room);
    expect(rig.view.heading).toBeCloseTo(room.defaultHeadingDeg);
    for (let i = 0; i < 20; i += 1) { rig.drag(-0.3, 0.4, false); rig.update(1 / 60, true); }
    expect(rig.pitch).toBe(PANO_PITCH.up);
    expect(rig.heading - room.defaultHeadingDeg).toBeGreaterThan(360);
    const released = rig.heading;
    rig.update(1 / 60, false);
    expect(rig.heading).toBeGreaterThan(released);
    for (let i = 0; i < 400; i += 1) rig.update(1 / 60, false);
    const rest = rig.heading;
    rig.update(1 / 60, false);
    expect(Math.abs(rig.heading - rest)).toBeLessThan(0.01);
    for (let i = 0; i < 20; i += 1) { rig.drag(0, -0.5, false); rig.update(1 / 60, true); }
    expect(rig.pitch).toBe(PANO_PITCH.down);
  });
  it("pusula yönleri", () => {
    expect([0, 45, 90, 114, 180, 225, 270, 337, 359].map(compassPoint)).toEqual(["K", "KD", "D", "GD", "G", "GB", "B", "KB", "K"]);
    expect([headingOf(0, -1), headingOf(1, 0), headingOf(0, 1), headingOf(-1, 0)].map(Math.round)).toEqual([0, 90, 180, 270]);
  });
});

it("panorama görseli içeriden görünür, düz okunur; ortası kuzey, sağı doğudur", () => {
  const sphere = new Mesh(createPanoramaGeometry(), new MeshBasicMaterial());
  // Işın yalnızca ön yüzlere çarpar; yüzey dışa baksaydı hiçbir şey bulunmazdı.
  const at = (x: number, y: number, z: number) => new Raycaster(new Vector3(), new Vector3(x, y, z).normalize()).intersectObject(sphere)[0]?.uv;
  expect(at(0.01, 0, -1)!.x).toBeCloseTo(0.5, 1);
  expect(at(1, 0.01, 0.01)!.x).toBeCloseTo(0.75, 1);
  expect(at(-1, 0.01, 0.01)!.x).toBeCloseTo(0.25, 1);
  expect(at(0.01, 1, -1)!.y).toBeCloseTo(0.75, 1);
});

describe("odalar ve adres", () => {
  it("her katta dört oda; numara, kamera ve sınır bilgisi eksiksizdir", () => {
    const floors = [1, 2, 3, 4, 5].map((level) => ({ level, theme: "literature" as const })).concat({ level: 6, theme: "literature", isRoof: true } as never);
    for (const { level } of floors) {
      const plan = planFor(floors, level);
      expect(plan.rooms).toHaveLength(4);
      expect(new Set(plan.rooms.map((room) => room.title)).size).toBe(4);
      for (const { bounds, cameraPose360, defaultHeadingDeg, pin } of plan.rooms) {
        expect(bounds.to).toBeGreaterThan(bounds.from);
        expect(bounds.outer).toBeGreaterThan(bounds.inner);
        expect(cameraPose360.y).toBeCloseTo(plan.frame.y + 1.62);
        expect(defaultHeadingDeg).toBeGreaterThanOrEqual(0);
        expect(defaultHeadingDeg).toBeLessThan(360);
        expect(pin.y).toBeGreaterThan(plan.frame.y);
      }
    }
    expect(planFor(floors, 6).design.isRoof).toBe(true);
  });

  it("adres ve görünüm birbirine birebir çevrilir; bozuk adres kuleyi açar", () => {
    const views: TowerView[] = [{ scene: "hero" }, { scene: "inside", level: 2 }, { scene: "model", level: 3 }, { scene: "model", level: 6 }, { scene: "inside", level: 6 }, { scene: "street" }];
    expect(views.map((view) => addressOf(view, 6))).toEqual(["/", "/?kat=2", "/?kat=3&gorunum=kesit", "/?gorunum=cati", "/?kat=6", "/?gorunum=giris"]);
    for (const view of views) expect(parseView(new URL(addressOf(view, 6), "http://x").searchParams, 6, 6)).toEqual(view);
    expect(addressOf({ scene: "street" }, 6, "?perf=1&kat=3")).toBe("/?perf=1&gorunum=giris");
    for (const query of ["kat=42", "gorunum=kesit", "gorunum=uydurma", "kat=abc&gorunum=kesit"]) expect(parseView(new URLSearchParams(query), 6, 6)).toEqual({ scene: "hero" });
    expect(parseView(new URLSearchParams("gorunum=cati"), 5, null)).toEqual({ scene: "hero" });
  });
});

describe("yolculuk", () => {
  const profile = createProfile(5);
  const plans = [...[1, 2, 3, 4, 5].map((level) => createFloorPlan(profile, level)), createRoofPlan(profile)];
  const travel = (journey: Journey, place: Place) => {
    journey.go(place);
    for (let i = 0; i < 1500 && journey.phase === "moving"; i += 1) {
      const { position } = journey.update(1 / 60, false);
      expect(position.toArray().every(Number.isFinite)).toBe(true);
      expect(position.y).toBeGreaterThan(1.2);
    }
  };
  it("kule, kesit, çatı, içerisi ve meydan arasında her yere varılır", () => {
    const journey = new Journey(profile, plans, () => true);
    journey.setViewport(1200, 800, { top: 0, right: 0, bottom: 0, left: 0 });
    journey.update(1 / 60, false);
    const steps: [Place, string][] = [
      [{ level: 2, view: "salon", frame: "model" }, "model"], [{ level: 2, view: "salon" }, "inside"], [{ level: 6, view: "salon", frame: "model" }, "model"], [{ level: 6, view: "salon" }, "inside"],
      [{ level: null, view: "salon", frame: "street", stop: "giris" }, "street"], [{ level: null, view: "salon", frame: "street", stop: "havuz" }, "street"], [{ level: 1, view: "salon" }, "inside"], [{ level: null, view: "salon" }, "outside"],
    ];
    for (const [place, phase] of steps) {
      travel(journey, place);
      expect(journey.phase).toBe(phase);
    }
  });
  it("kesitten kesite uçuş yoktur: kamera aynı evrede düşey kayar", () => {
    const journey = new Journey(profile, plans, () => true);
    journey.setViewport(1200, 800, { top: 0, right: 0, bottom: 0, left: 0 });
    journey.update(1 / 60, false);
    travel(journey, { level: 2, view: "salon", frame: "model" });
    const from = journey.pose.target.y;
    journey.go({ level: 5, view: "salon", frame: "model" });
    expect(journey.phase).toBe("model");
    for (let i = 0; i < 300; i += 1) journey.update(1 / 60, false);
    // Katların yarıçapı değişir, kamera ona göre uzaklaşır; düşey kaymayı bakılan nokta gösterir.
    expect(journey.pose.target.y - from).toBeCloseTo(plans[4]!.frame.y - plans[1]!.frame.y, 0);
  });
  it("oda penceresinden yürümeye aynı noktada ve aynı yöne bakarak inilir", () => {
    const journey = new Journey(profile, plans, () => true);
    journey.setViewport(1200, 800, { top: 0, right: 0, bottom: 0, left: 0 });
    journey.update(1 / 60, false);
    travel(journey, { level: 3, view: "salon", frame: "model" });
    const room = plans[2]!.rooms[3]!;
    const pose = Object.assign(createPose(), { position: new Vector3(room.cameraPose360.x, room.cameraPose360.y, room.cameraPose360.z), target: new Vector3(room.cameraPose360.x + 5, room.cameraPose360.y, room.cameraPose360.z) });
    journey.arriveAt(pose);
    journey.go({ level: 3, view: "salon", walking: true });
    expect(journey.phase).toBe("inside");
    expect(journey.isWalking).toBe(true);
    const { position, target } = journey.update(1 / 60, false);
    expect(position.distanceTo(pose.position)).toBeLessThan(0.1);
    expect(target.clone().sub(position).normalize().x).toBeGreaterThan(0.99);
  });
});

it("meydandaki duruşlar sudan ve kaideden uzak, göz hizasındadır", () => {
  for (const { id, position, mark } of STOPS) {
    const radius = Math.hypot(position.x, position.z);
    const isOnPath = Math.abs(position.x) < 3 && position.z > 0;
    expect(isOnPath || radius < 15.6 || radius > 35 || position.y > 3, id).toBe(true);
    expect(position.y).toBeGreaterThan(1.9);
    expect(Math.hypot(mark.x, mark.z)).toBeLessThan(36);
  }
});
