import { Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { createPose } from "@/tower/controls/pose";
import { distanceTo } from "@/tower/scene/interior/colliders";
import { createFloorPlan, CURTAIN_DEPTH, EYE_HEIGHT, ladderCollider, LADDER_TRAVEL, overlaps, type FloorPlan } from "@/tower/scene/interior/plan";
import { createRoofPlan } from "@/tower/scene/interior/roof-plan";
import { finish } from "@/tower/scene/tasks";
import { createProfile } from "@/tower/scene/tower/profile";
import { THEME_IDS } from "@/tower/themes/registry";
import { BODY, move, room } from "@/tower/walk/collision";
import { createWalkGrid, findPath } from "@/tower/walk/grid";
import { WalkRig } from "@/tower/walk/walk-rig";

const every = [4, 5, 6].flatMap((count) => Array.from({ length: count }, (_, i) => THEME_IDS.map((theme) => ({ name: `${count}/${i + 1} ${theme}`, plan: createFloorPlan(createProfile(count), i + 1, theme) }))).flat());

describe.each(every)("yürünebilir kat $name", ({ plan }) => {
  it("tematik eşyalar çakışmaz; bütün bakış ve deneyim noktaları birbirine yürünerek bağlıdır", () => {
    expect(overlaps({ ...plan, colliders: [...plan.colliders, ladderCollider(plan, 0, LADDER_TRAVEL)] })).toEqual([]);
    const grid = finish(createWalkGrid(plan));
    const start = plan.waypoints[0]!.position;
    for (const { id, position } of plan.waypoints) expect(room(plan, [ladderCollider(plan, 0, LADDER_TRAVEL)], position), id).toBeGreaterThan(0);
    for (const { id, x, z } of [...plan.waypoints.map(({ id, position }) => ({ id: `bakış ${id}`, ...position })), ...plan.hotspots.map(({ id, stand }) => ({ id: `nokta ${id}`, ...stand })), ...plan.rooms.map(({ id, cameraPose360 }) => ({ id: `oda ${id}`, ...cameraPose360 }))]) {
      const end = findPath(grid, start, { x, z }).at(-1);
      expect(end, id).toBeDefined();
      expect(Math.hypot(end!.x - x, end!.z - z), id).toBeLessThan(0.32);
    }
  });
});

describe.each([4, 5, 6].map((count) => ({ count, plan: createRoofPlan(createProfile(count)) })))("$count katlı kulenin çatısı", ({ plan }) => {
  it("eşyalar çakışmaz, korkuluğun içinde kalır; bütün odalar yürünerek bağlıdır", () => {
    expect(overlaps(plan)).toEqual([]);
    for (const collider of plan.colliders) {
      if (collider.shape === "arc") continue;
      const reach = collider.shape === "circle" ? collider.radius : collider.halfDepth;
      expect(plan.frame.outer(Math.atan2(collider.z, collider.x)) + 0.46 - Math.hypot(collider.x, collider.z), collider.id).toBeGreaterThan(reach);
    }
    const grid = finish(createWalkGrid(plan));
    const start = plan.waypoints[0]!.position;
    for (const { id, x, z } of [...plan.waypoints.map(({ id, position }) => ({ id: `bakış ${id}`, ...position })), ...plan.hotspots.map(({ id, stand }) => ({ id: `nokta ${id}`, ...stand })), ...plan.rooms.map(({ id, cameraPose360 }) => ({ id: `oda ${id}`, ...cameraPose360 }))]) {
      const end = findPath(grid, start, { x, z }).at(-1);
      expect(end, id).toBeDefined();
      expect(Math.hypot(end!.x - x, end!.z - z), id).toBeLessThan(0.34);
    }
  });
});

const plan = createFloorPlan(createProfile(5), 3, "mystery");
const walker = (view = "salon", on: FloorPlan = plan) => {
  const rig = new WalkRig();
  rig.setViewport(1280, 800, { top: 0, right: 0, bottom: 0, left: 0 });
  const { position, target } = on.waypoints.find((point) => point.id === view)!;
  rig.start(on, Object.assign(createPose(), { position: new Vector3(position.x, position.y, position.z), target: new Vector3(target.x, target.y, target.z) }));
  return rig;
};

describe("yürüyüş", () => {
  it("rastgele koşan okur hiçbir engele, cama veya perde rayına girmez", () => {
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const start of plan.waypoints) {
      let at: { x: number; z: number } = start.position;
      let heading = next() * 6.28;
      for (let i = 0; i < 1500; i += 1) {
        if (i % 40 === 0) heading = next() * 6.28;
        at = move(plan, [ladderCollider(plan)], at, Math.cos(heading) * 0.2, Math.sin(heading) * 0.2);
        for (const collider of plan.colliders) expect(distanceTo(collider, at), collider.id).toBeGreaterThan(BODY - 0.03);
        const radius = Math.hypot(at.x, at.z);
        const theta = Math.atan2(at.z, at.x);
        expect(radius).toBeLessThanOrEqual(plan.frame.outer(theta) + 0.03);
        const { from, to } = plan.furniture.curtains;
        if ((((theta - from) % 6.283185) + 6.283185) % 6.283185 < to - from) expect(radius).toBeLessThan(plan.frame.plumb(theta) - CURTAIN_DEPTH);
      }
    }
  });

  it("ileri tuşu baktığı yöne, sağ tuşu sağına götürür; bırakınca durur", () => {
    const rig = walker("galeri");
    const start = { ...rig.position };
    const [fx, fz] = [Math.sin(rig.heading), Math.cos(rig.heading)];
    rig.input.forward = 1;
    for (let i = 0; i < 20; i += 1) rig.update(1 / 60);
    const [dx, dz] = [rig.position.x - start.x, rig.position.z - start.z];
    expect(dx * fx + dz * fz).toBeGreaterThan(0.3);
    rig.input.forward = 0;
    for (let i = 0; i < 60; i += 1) rig.update(1 / 60);
    const rest = { ...rig.position };
    rig.input.side = 1;
    for (let i = 0; i < 20; i += 1) rig.update(1 / 60);
    // Sağ yön: bakış × yukarı.
    expect((rig.position.x - rest.x) * -fz + (rig.position.z - rest.z) * fx).toBeGreaterThan(0.2);
  });

  it("tıklanan yere engelleri dolanarak varır, dönüp nesneye bakar ve adım sesi verir", () => {
    const rig = walker("galeri");
    const grid = finish(createWalkGrid(plan));
    const spot = plan.hotspots[0]!;
    const [steps, arrived] = [vi.fn(), vi.fn()];
    rig.onStep = steps;
    expect(rig.walkTo(grid, spot.stand, spot.position, arrived)).toBe(true);
    for (let i = 0; i < 60 * 25 && arrived.mock.calls.length === 0; i += 1) {
      rig.update(1 / 60);
      expect(room(plan, [], rig.position)).toBeGreaterThan(-0.03);
    }
    expect(arrived).toHaveBeenCalledOnce();
    for (let i = 0; i < 90; i += 1) rig.update(1 / 60);
    expect(Math.hypot(rig.position.x - spot.stand.x, rig.position.z - spot.stand.z)).toBeLessThan(0.35);
    const wanted = Math.atan2(spot.position.x - rig.position.x, spot.position.z - rig.position.z);
    expect(Math.cos(rig.heading - wanted)).toBeGreaterThan(0.995);
    expect(steps.mock.calls.length).toBeGreaterThan(5);
    expect(new Set(steps.mock.calls.map(([surface]) => surface as string)).size).toBeGreaterThan(1);
  });

  it("hareket azaltmada baş sallanmaz, göz sabit boydadır", () => {
    const heights = (reduced: boolean) => {
      const rig = walker("galeri");
      rig.reducedMotion = reduced;
      rig.input.forward = 1;
      return Array.from({ length: 70 }, () => rig.update(1 / 60).position.y - plan.frame.y);
    };
    expect(new Set(heights(true).map((y) => y.toFixed(5)))).toEqual(new Set([EYE_HEIGHT.toFixed(5)]));
    const moving = heights(false);
    expect(Math.max(...moving) - Math.min(...moving)).toBeGreaterThan(0.01);
  });

  it("kayan merdiven okuru rafa sıkıştırmaz, kenara iter", () => {
    const stand = plan.hotspots.find((spot) => spot.id === "merdiven")!.position;
    const at = move(plan, [ladderCollider(plan)], { x: stand.x, z: stand.z }, 0.001, 0);
    expect(room(plan, [ladderCollider(plan)], at)).toBeGreaterThan(-0.03);
  });
});
