import { Color, CustomBlending, DoubleSide, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, type Material, type Texture } from "three";
import { HEX } from "../palette";
import { patchRoomMaterial, type RoomVariant } from "../shaders/room";
import type { TextureLibrary } from "../textures/library";
import type { FloorDesign } from "./design";
import type { KitMaterial } from "./kit";
import type { RoomUniforms } from "./lighting";

export type RoomMaterials = Record<KitMaterial | "books" | "covers" | "linen" | "glass", Material> & {
  /** Katın kendi yansıma haritası hazır olunca bütün malzemelere birden bağlanır. */
  setEnvironment: (texture: Texture) => void;
  setSign: (texture: Texture) => void;
  setArt: (texture: Texture) => void;
  dispose: () => void;
};

/** Dokular ortaktır; kata özgü olan yalnızca renk çarpanlarıdır. Çağrılmadan önce dokular yüklenmiş olmalıdır. */
export function createRoomMaterials(library: TextureLibrary, design: FloorDesign, uniforms: RoomUniforms): RoomMaterials {
  const all: (MeshStandardMaterial | MeshBasicMaterial)[] = [];
  const surface = (variant: RoomVariant, options: ConstructorParameters<typeof MeshStandardMaterial>[0]) => {
    const material = new MeshStandardMaterial({ vertexColors: true, ...options });
    patchRoomMaterial(material, uniforms, variant);
    all.push(material);
    return material;
  };
  const [parquet, walnut, stone, boucle, linen, carpet, metal] = [library.now("parquet"), library.now("walnut"), library.now("travertine"), library.now("boucle"), library.now("linen"), library.now("carpet"), library.now("brushedMetal")];

  const light = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  patchRoomMaterial(light, uniforms, "light");
  all.push(light);

  const sign = surface("plain", { color: "#ffffff", roughness: 0.46, metalness: 0.1, emissive: "#ffffff", emissiveIntensity: 0.32 });

  const art = surface("plain", { color: "#ffffff", roughness: 0.62, metalness: 0.02, emissive: "#ffffff", emissiveIntensity: 0.06 });

  const glass = new MeshPhysicalMaterial({
    color: "#0b1220", roughness: 0.03, metalness: 0, ior: 1.5, envMapIntensity: 0.55, side: DoubleSide, forceSinglePass: true,
    transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  });
  patchRoomMaterial(glass, uniforms, "glass");
  all.push(glass);

  return {
    parquet: surface("floor", { ...parquet, color: design.parquet, roughness: 0.86, bumpScale: 0.9 }),
    paving: surface("paving", { ...stone, color: new Color(HEX.travertine).multiplyScalar(1.12), roughness: 0.62, bumpScale: 0.5 }),
    stone: surface("plain", { ...stone, color: new Color(HEX.travertine).multiplyScalar(1.12), roughness: 0.92, bumpScale: 0.9 }),
    wood: surface("plain", { ...walnut, color: design.wood, roughness: 0.92, bumpScale: 0.6 }),
    deck: surface("floor", { ...walnut, color: new Color(design.wood).lerp(new Color("#b9b4ac"), 0.45).multiplyScalar(1.25), roughness: 0.9, bumpScale: 0.7, envMapIntensity: 0.6 }),
    shelf: surface("shelf", { ...walnut, color: design.wood, roughness: 0.95, bumpScale: 0.6, envMapIntensity: 0.6 }),
    boucle: surface("plain", { ...boucle, roughness: 0.94, bumpScale: 1.15, envMapIntensity: 0.9 }),
    carpet: surface("floor", { ...carpet, roughness: 0.98, bumpScale: 1.5, envMapIntensity: 0.6 }),
    linen: surface("plain", { ...linen, color: HEX.boucle, vertexColors: false, roughness: 0.92, bumpScale: 0.9, side: DoubleSide }),
    brass: surface("plain", { roughnessMap: metal.roughnessMap, bumpMap: metal.bumpMap, bumpScale: 0.06, color: HEX.brass, metalness: 0.72, roughness: 0.32, envMapIntensity: 2.4 }),
    matte: surface("plain", { color: "#ffffff", roughness: 0.62, metalness: 0.05 }),
    leaf: surface("plain", { color: "#ffffff", roughness: 0.5, metalness: 0, side: DoubleSide }),
    books: surface("book", { color: "#ffffff", vertexColors: false, roughness: 0.74, metalness: 0, envMapIntensity: 0.5 }),
    covers: surface("cover", { color: "#ffffff", vertexColors: false, roughness: 0.56, metalness: 0, envMapIntensity: 0.45 }),
    onyx: surface("onyx", { color: "#8a5a2a", roughness: 0.16, metalness: 0, envMapIntensity: 0.55 }),
    cap: surface("cap", { color: new Color("#252320").multiplyScalar(2.1), roughness: 0.82, metalness: 0, envMapIntensity: 0.5 }),
    light, sign, art, glass,
    setEnvironment: (texture) => {
      for (const material of all) if (!(material instanceof MeshBasicMaterial)) material.envMap = texture;
    },
    setSign: (texture) => {
      sign.map = texture;
      sign.emissiveMap = texture;
    },
    setArt: (texture) => {
      art.map = texture;
      art.emissiveMap = texture;
    },
    dispose: () => {
      sign.map?.dispose();
      art.map?.dispose();
      all.forEach((material) => material.dispose());
    },
  };
}
