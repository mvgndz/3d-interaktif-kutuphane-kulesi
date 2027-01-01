import { MeshBuilder } from "../tower/mesh-builder";

/** Malzeme başına tek geometri: mobilya sayısı artsa da çizim çağrısı artmaz. */
export const KIT_MATERIALS = ["parquet", "paving", "wood", "shelf", "stone", "boucle", "carpet", "brass", "matte", "leaf", "light", "sign", "art", "onyx", "cap", "deck"] as const;
export type KitMaterial = (typeof KIT_MATERIALS)[number];
export type Kit = Record<KitMaterial, MeshBuilder>;

export const createKit = (): Kit => Object.fromEntries(KIT_MATERIALS.map((name) => [name, new MeshBuilder()])) as Kit;

/** Işık yayan parçaların anahtar grupları (aMeta.y). Faz 5'te lambalar bu numarayla açılıp kapanır. */
export const SWITCH = { fixed: 0, salon: 1, gallery: 2, loggia: 3, bar: 4, shelves: 5 } as const;
export const SWITCH_COUNT = 6;
