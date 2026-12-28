export type Quality = { maxDpr: number; multisampling: number; effects: boolean };

/** Yüksekten düşüğe. Kare hızı düştükçe sırayla inilir; inilen kademeden geri çıkılmaz, görüntü oynamaz. */
export const QUALITY_TIERS: readonly Quality[] = [
  { maxDpr: 2, multisampling: 4, effects: true },
  { maxDpr: 1.5, multisampling: 2, effects: true },
  { maxDpr: 1, multisampling: 2, effects: true },
  { maxDpr: 0.8, multisampling: 0, effects: false },
];

const WINDOW_SECONDS = 1.25;
const SLOW_FPS = 46;
/** Kademe inince hız en az bu oranda artmalıdır. */
const WORTHWHILE_GAIN = 1.08;

/**
 * Art arda iki yavaş pencere görülünce bir kademe indirir; tek seferlik takılmalar sayılmaz.
 * İnmek hızı artırmıyorsa sınır ekran kartı değildir (pil tasarrufunda 30 kareye kilitlenen telefon gibi);
 * o zaman görüntü boşuna bozulmaz.
 */
export class FrameMonitor {
  private elapsed = 0;
  private frames = 0;
  private slowWindows = 0;
  private warmup = 1.5;
  private fpsBeforeDrop: number | null = null;
  private isCapped = false;

  /** Kalite düşürülmeli mi? */
  sample(delta: number): boolean {
    // Sekme arka plandayken gelen uzun kareler ölçüme girmez.
    if (delta > 0.6 || this.isCapped) return false;
    if (this.warmup > 0) {
      this.warmup -= delta;
      return false;
    }
    this.elapsed += delta;
    this.frames += 1;
    if (this.elapsed < WINDOW_SECONDS) return false;
    const fps = this.frames / this.elapsed;
    this.slowWindows = fps < SLOW_FPS ? this.slowWindows + 1 : 0;
    this.elapsed = 0;
    this.frames = 0;
    if (this.slowWindows < 2) return false;
    this.slowWindows = 0;
    this.warmup = 1;
    this.isCapped = this.fpsBeforeDrop !== null && fps < this.fpsBeforeDrop * WORTHWHILE_GAIN;
    this.fpsBeforeDrop = fps;
    return !this.isCapped;
  }
}
