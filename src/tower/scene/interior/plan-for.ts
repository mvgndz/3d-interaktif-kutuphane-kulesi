import type { TowerFloor } from "../../adapters/floors";
import { createProfile } from "../tower/profile";
import { createFloorPlan, type FloorPlan } from "./plan";
import { createRoofPlan } from "./roof-plan";

/** Arayüzün (radar, pinler, oda penceresi) kullandığı plan; sahnedekiyle aynı işlevden çıkar. */
export function planFor(floors: readonly Pick<TowerFloor, "level" | "theme" | "isRoof">[], level: number): FloorPlan {
  const floor = floors.find((item) => item.level === level)!;
  const profile = createProfile(floors.filter((item) => !item.isRoof).length);
  return floor.isRoof ? createRoofPlan(profile) : createFloorPlan(profile, level, floor.theme);
}
