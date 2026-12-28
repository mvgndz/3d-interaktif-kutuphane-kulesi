import { finish, type Task } from "../tasks";
import type { SurfaceTextures } from "./paint";
import { boucle, brushedMetal, carpet, linen, parquet, travertine, walnut } from "./surfaces";

const RECIPES = { travertine, parquet, walnut, boucle, linen, carpet, brushedMetal } satisfies Record<string, () => Task<SurfaceTextures>>;
export type SurfaceName = keyof typeof RECIPES;
export const INTERIOR_SURFACES: readonly SurfaceName[] = ["parquet", "walnut", "travertine", "carpet", "boucle", "linen", "brushedMetal"];

/** Yüzey dokuları bir kez üretilir; bütün katlar ve dış cephe aynı kopyayı kullanır. */
export class TextureLibrary {
  private readonly ready = new Map<SurfaceName, SurfaceTextures>();

  /** Hazırsa hemen döner, değilse dilim dilim boyar. */
  *load(name: SurfaceName): Task<SurfaceTextures> {
    const known = this.ready.get(name);
    if (known) return known;
    const made = yield* RECIPES[name]();
    // Beklerken aynı doku başka bir iş tarafından üretilmiş olabilir.
    if (!this.ready.has(name)) this.ready.set(name, made);
    return this.ready.get(name)!;
  }

  now(name: SurfaceName): SurfaceTextures {
    return finish(this.load(name));
  }

  dispose() {
    for (const { map, roughnessMap, bumpMap } of this.ready.values()) [map, roughnessMap, bumpMap].forEach((texture) => texture?.dispose());
  }
}
