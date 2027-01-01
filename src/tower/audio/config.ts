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

  /**
   * Günün sesi. `air`: tiz raf süzgecinin kazancı (dB); gündüz ferah, gece derindir. `city`: şehir uğultusunun çarpanı.
   * Ara saatler doğrusal karışır.
   */
  time: { shelf: 2600, day: { air: 4.5, city: 1.25 }, night: { air: -5, city: 0.72 }, follow: 0.6 },

  /** 360° oda penceresi: dışarısı iyice boğulur, odanın sıcak tonu öne çıkar. */
  intimate: { outsideFrequency: 190, outsideLevel: 0.16, roomLevel: 1.45, follow: 0.28 },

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

  /**
   * Kısa sesler. Her biri bir veya birkaç vuruştan oluşur. `noise`: süzülmüş gürültü, `tone`: sinüs tınısı.
   * `at`: başlangıç (sn), `attack`/`decay`: yükselme ve sönme (sn). `spread`: her çalışta perde bu oranda oynar.
   */
  effects: {
    stepWood: { spread: 0.14, hits: [{ kind: "noise", type: "bandpass", frequency: 210, q: 1.1, level: 0.95, at: 0, attack: 0.004, decay: 0.07 }, { kind: "noise", type: "bandpass", frequency: 1500, q: 0.9, level: 0.11, at: 0.012, attack: 0.003, decay: 0.03 }] },
    stepCarpet: { spread: 0.12, hits: [{ kind: "noise", type: "lowpass", frequency: 260, q: 0.4, level: 0.72, at: 0, attack: 0.018, decay: 0.09 }] },
    stepStone: { spread: 0.1, hits: [{ kind: "noise", type: "bandpass", frequency: 520, q: 1.4, level: 0.6, at: 0, attack: 0.002, decay: 0.045 }, { kind: "noise", type: "highpass", frequency: 2600, q: 0.5, level: 0.09, at: 0.004, attack: 0.002, decay: 0.05 }] },
    paper: { spread: 0.2, hits: [{ kind: "noise", type: "bandpass", frequency: 3400, q: 0.7, level: 0.1, at: 0, attack: 0.05, decay: 0.12 }, { kind: "noise", type: "bandpass", frequency: 5200, q: 0.8, level: 0.08, at: 0.11, attack: 0.02, decay: 0.16 }] },
    stamp: { spread: 0.05, hits: [{ kind: "noise", type: "lowpass", frequency: 170, q: 0.8, level: 0.75, at: 0, attack: 0.003, decay: 0.11 }, { kind: "tone", frequency: 92, level: 0.24, at: 0, attack: 0.004, decay: 0.14 }, { kind: "noise", type: "bandpass", frequency: 1900, q: 0.8, level: 0.05, at: 0.05, attack: 0.01, decay: 0.05 }] },
    parcel: { spread: 0.12, hits: [{ kind: "noise", type: "bandpass", frequency: 2500, q: 0.6, level: 0.12, at: 0, attack: 0.09, decay: 0.12 }, { kind: "noise", type: "bandpass", frequency: 4100, q: 0.9, level: 0.12, at: 0.2, attack: 0.03, decay: 0.1 }, { kind: "noise", type: "bandpass", frequency: 3000, q: 0.7, level: 0.09, at: 0.38, attack: 0.05, decay: 0.26 }] },
    brass: { spread: 0.02, hits: [{ kind: "tone", frequency: 587, level: 0.085, at: 0, attack: 0.006, decay: 0.9 }, { kind: "tone", frequency: 1318, level: 0.03, at: 0, attack: 0.004, decay: 0.55 }, { kind: "tone", frequency: 2211, level: 0.012, at: 0, attack: 0.003, decay: 0.3 }] },
    /** Kitabın raftan çekilmesi: kâğıdın ahşaba sürtünmesi, sonunda hafif dokunuş. */
    bookPull: { spread: 0.14, hits: [{ kind: "noise", type: "bandpass", frequency: 2300, q: 0.6, level: 0.11, at: 0, attack: 0.07, decay: 0.16 }, { kind: "noise", type: "bandpass", frequency: 640, q: 0.8, level: 0.2, at: 0.02, attack: 0.09, decay: 0.14 }, { kind: "noise", type: "bandpass", frequency: 3900, q: 0.8, level: 0.06, at: 0.2, attack: 0.02, decay: 0.12 }] },
    /** Yerine bırakılması: kısa sürtünme ve ahşaba tok oturuş. */
    bookBack: { spread: 0.12, hits: [{ kind: "noise", type: "bandpass", frequency: 1900, q: 0.6, level: 0.08, at: 0, attack: 0.05, decay: 0.1 }, { kind: "noise", type: "lowpass", frequency: 240, q: 0.6, level: 0.42, at: 0.13, attack: 0.004, decay: 0.07 }] },
    /** Favori: çok hafif, zarif klik. */
    favorite: { spread: 0.02, hits: [{ kind: "tone", frequency: 1174, level: 0.03, at: 0, attack: 0.003, decay: 0.12 }, { kind: "tone", frequency: 1760, level: 0.016, at: 0.05, attack: 0.003, decay: 0.16 }] },
    /** Çatının kalkması ve oturması: alçak, yumuşak hava kütlesi. */
    cutOpen: { spread: 0.04, hits: [{ kind: "noise", type: "bandpass", frequency: 210, q: 0.7, level: 0.62, at: 0, attack: 0.42, decay: 0.55 }, { kind: "noise", type: "lowpass", frequency: 95, q: 0.5, level: 0.5, at: 0.1, attack: 0.3, decay: 0.6 }] },
    cutClose: { spread: 0.04, hits: [{ kind: "noise", type: "bandpass", frequency: 260, q: 0.7, level: 0.42, at: 0, attack: 0.3, decay: 0.3 }, { kind: "noise", type: "lowpass", frequency: 88, q: 0.9, level: 0.6, at: 0.52, attack: 0.02, decay: 0.16 }] },
    /** Kattan kata düşey kayış. */
    glide: { spread: 0.06, hits: [{ kind: "noise", type: "bandpass", frequency: 480, q: 1.1, level: 0.24, at: 0, attack: 0.35, decay: 0.45 }] },
    /** Pin üzerine gelme ve seçme: tok, mekanik. */
    tick: { spread: 0.03, hits: [{ kind: "noise", type: "bandpass", frequency: 1700, q: 2.4, level: 0.16, at: 0, attack: 0.001, decay: 0.016 }] },
    latch: { spread: 0.02, hits: [{ kind: "noise", type: "bandpass", frequency: 950, q: 2, level: 0.3, at: 0, attack: 0.001, decay: 0.022 }, { kind: "tone", frequency: 190, level: 0.13, at: 0.004, attack: 0.002, decay: 0.05 }] },
    ladder: { spread: 0.05, hits: [{ kind: "noise", type: "bandpass", frequency: 310, q: 2.2, level: 0.42, at: 0, attack: 0.3, decay: 0.7 }, { kind: "tone", frequency: 176, level: 0.02, at: 0.1, attack: 0.2, decay: 0.6 }] },
  },
} as const;

export type EffectName = keyof typeof AUDIO.effects;
