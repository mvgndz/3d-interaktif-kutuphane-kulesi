/**
 * Kulenin bütün ses ayarları. Kulağınıza göre yalnızca bu dosyayı değiştirin.
 *
 * - `level`: katmanın yüksekliği (0 sessiz, 1 tam). Toplam yükseklik `master.level` ile çarpılır.
 * - `frequency`: süzgecin merkezi veya sınırı (Hz). Düşürmek sesi boğuklaştırır, yükseltmek inceltir.
 * - `q`: süzgecin keskinliği. Yükseldikçe ıslığa yaklaşır.
 * - `sway`: yavaş salınımlar; `every` bir turun süresi (sn), `depth` ne kadar oynadığı.
 */
export const AUDIO = {
  master: {
    level: 0.62,
    fadeIn: 2.4,
    fadeOut: 0.5,
    /** Bu düzeyin (dB) üstü yumuşakça bastırılır. */
    limit: -14,
  },

  /** Yüksek kat rüzgârı: gövde. */
  wind: { frequency: 420, q: 0.9, level: 0.34, sway: { pitch: { every: 14, depth: 170 }, level: { every: 9, depth: 0.13 } } },
  /** Rüzgârın cephede çıkardığı ince ıslık. */
  whistle: { frequency: 1150, q: 5, level: 0.05, sway: { pitch: { every: 21, depth: 260 }, level: { every: 12, depth: 0.035 } } },
  /** Uzak şehir uğultusu. */
  city: { frequency: 135, q: 0.4, level: 0.42, sway: { level: { every: 32, depth: 0.08 } } },

  /** Camdan geçince dış katmanların tümü bu alçak geçiren süzgeçle boğuklaşır. */
  glass: {
    outsideFrequency: 16_000,
    insideFrequency: 340,
    /** İçerideyken dış sesin kalan payı. */
    insideLevel: 0.3,
    /** Süzgecin kameraya yetişme süresi (sn). */
    follow: 0.16,
  },

  /** Kapalı mekânın sıcak, alçak dolgunluğu. */
  room: { frequency: 210, q: 0.5, level: 0.2, hum: { frequency: 98, level: 0.012 } },

  /** Uçuşta hıza bağlı rüzgâr geçişi. */
  whoosh: {
    lowFrequency: 210,
    highFrequency: 1500,
    q: 0.85,
    level: 1.5,
    /** Sesin duyulmaya başladığı ve tam yüksekliğe ulaştığı hız (m/sn). */
    fromSpeed: 7,
    fullSpeed: 48,
    follow: 0.12,
  },
} as const;
