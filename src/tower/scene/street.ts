import { PODIUM_HEIGHT } from "./tower/profile";

export const STOP_IDS = ["giris", "havuz", "secki"] as const;
export type StopId = (typeof STOP_IDS)[number];

type Spot = { x: number; y: number; z: number };
export type Stop = { id: StopId; title: string; text: string; position: Spot; target: Spot; fov: number; /** Meydanda aydınlanan yer. */ mark: Spot };

/** Sokak kotundaki üç duruş. Kamera göz hizasındadır, suya girmez. */
export const STOPS: readonly Stop[] = [
  { id: "giris", title: "Ana Giriş", text: "Lobi ve sıcak karşılama", position: { x: 2.6, y: 2.5, z: 27.5 }, target: { x: -0.5, y: 6.1, z: 8 }, fov: 50, mark: { x: 0, y: PODIUM_HEIGHT, z: 12.1 } },
  { id: "havuz", title: "Yansıma Havuzu", text: "Mimari avlu ve şehir aksı", position: { x: -25, y: 2.1, z: 25.4 }, target: { x: 1.5, y: 12.5, z: -2 }, fov: 56, mark: { x: -14, y: 0, z: 20 } },
  { id: "secki", title: "Öne Çıkan Seçki", text: "Güncel vitrin", position: { x: 8.9, y: 3.4, z: 18.2 }, target: { x: 2.2, y: 4.3, z: 6 }, fov: 50, mark: { x: 5.2, y: PODIUM_HEIGHT, z: 11 } },
];
export const stopOf = (id: StopId) => STOPS.find((stop) => stop.id === id)!;
