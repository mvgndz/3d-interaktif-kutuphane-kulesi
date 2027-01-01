/** Bir katın mimari karakteri. Kategori adına değil kat sırasına bağlıdır; katalog değişince bozulmaz. */
export type FloorDesign = {
  /** Lobi: asma katsız, iki kat yüksek, sergi ağırlıklı. */
  isLobby: boolean;
  /** Çatı katı: açık teras ve köşk; rafları yoktur. */
  isRoof?: boolean;
  /** Plan aynası: komşu katlarda galeri ile loca yer değiştirir. */
  hand: 1 | -1;
  /** Ahşap dokusunu çarpan tonlar (sRGB). */
  parquet: string;
  wood: string;
  /** Işık sıcaklığı 2700-3000K arası (doğrusal renk çarpanı). */
  light: readonly [number, number, number];
  seat: string;
  pillows: readonly [string, string, string];
  carpet: { field: string; border: string };
  pendant: "globes" | "ring" | "tubes";
  pedestals: number;
};

/** 2700K, 2850K ve 3000K ışığın, göz ortama alıştıktan sonra algılanan (yarı dengelenmiş) doğrusal karşılıkları. */
const WARM = [1, 0.765, 0.505] as const;
const SOFT = [1, 0.795, 0.56] as const;
const CLEAR = [1, 0.825, 0.615] as const;

const LOBBY: FloorDesign = {
  isLobby: true, hand: 1, parquet: "#d3c8bc", wood: "#e2d2bd", light: CLEAR, seat: "#efe8da",
  pillows: ["#a4532f", "#cfc5b4", "#4a5866"], carpet: { field: "#b9ab94", border: "#7c5a3a" }, pendant: "globes", pedestals: 7,
};

/** Sırayla: koyu ceviz, eskitilmiş kestane, sıcak meşe, füme ceviz, bal rengi meşe. */
const UPPER: readonly FloorDesign[] = [
  { isLobby: false, hand: 1, parquet: "#9a8b83", wood: "#a99a8d", light: WARM, seat: "#efe8da", pillows: ["#a0472a", "#5a6673", "#c58b52"], carpet: { field: "#7f5143", border: "#dccbad" }, pendant: "ring", pedestals: 5 },
  { isLobby: false, hand: -1, parquet: "#8d837e", wood: "#978b84", light: SOFT, seat: "#e6e0d4", pillows: ["#3f5061", "#8c9aa3", "#b06a3c"], carpet: { field: "#3c4b5a", border: "#b9a98c" }, pendant: "tubes", pedestals: 5 },
  { isLobby: false, hand: 1, parquet: "#dccdba", wood: "#e6d5bd", light: CLEAR, seat: "#efe8da", pillows: ["#5d6b4d", "#b8793f", "#d8cbb2"], carpet: { field: "#59654a", border: "#dccdae" }, pendant: "globes", pedestals: 5 },
  { isLobby: false, hand: -1, parquet: "#c4b09a", wood: "#cbb49b", light: WARM, seat: "#eee3d0", pillows: ["#b3622f", "#d9a95f", "#5b4636"], carpet: { field: "#a3673a", border: "#efe2c6" }, pendant: "ring", pedestals: 5 },
  { isLobby: false, hand: 1, parquet: "#958783", wood: "#9f908a", light: SOFT, seat: "#e9e2d6", pillows: ["#6b2f33", "#7f8790", "#c49a63"], carpet: { field: "#6b3f40", border: "#cdb894" }, pendant: "tubes", pedestals: 5 },
];

/** Çatı katı: bal meşesi deck, krem bukle, en sıcak ışık. */
export const ROOF_DESIGN: FloorDesign = {
  isLobby: false, isRoof: true, hand: 1, parquet: "#a59a8e", wood: "#bfa890", light: WARM, seat: "#f1eadd", pillows: ["#a4532f", "#4a5866", "#c9a063"],
  carpet: { field: "#b8a88d", border: "#6b4a2e" }, pendant: "ring", pedestals: 3,
};

export const designFor = (level: number): FloorDesign => (level === 1 ? LOBBY : UPPER[(level - 2) % UPPER.length]!);
