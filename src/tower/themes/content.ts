export type Philosopher = { name: string; quote: string; source: string; form: { beard: number; curl: number; turn: number }; /** Yerel model dosyası (ör. /tower/models/sokrates.glb); verilince çizilen büstün yerini alır. */ modelUrl?: string };

/** Kamu malı metinlerden kısa sözler; kaynakları deneyim panelinde de yazar. */
export const PHILOSOPHERS: readonly [Philosopher, Philosopher, Philosopher] = [
  { name: "Seneca", quote: "Zamanımız az değil; çoğunu biz yitiriyoruz.", source: "Yaşamın Kısalığı Üzerine, 1", form: { beard: 0.25, curl: 9, turn: 0.22 } },
  { name: "Sokrates", quote: "Sorgulanmamış hayat yaşanmaya değmez.", source: "Platon, Savunma 38a", form: { beard: 1, curl: 13, turn: 0 } },
  { name: "Marcus Aurelius", quote: "Ruh, düşüncelerinin rengine boyanır.", source: "Kendime Düşünceler, V.16", form: { beard: 0.75, curl: 17, turn: -0.22 } },
];
