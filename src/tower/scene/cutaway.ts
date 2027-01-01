import { MathUtils } from "three";
import type { FloorInterior } from "./interior/floor-interior";
import type { SceneUniforms } from "./shaders/common";
import { FLOOR_HEIGHT, SECTION_HEIGHT, SLAB_THICKNESS, type TowerProfile } from "./tower/profile";

/** Açılma ve kapanma süresi (sn); hareket azaltmada yalnızca kısa bir erime. */
export const CUT = { open: 1.05, close: 0.72, still: 0.24, /** Çatının yükseldiği pay (m). */ lift: 17 };
/** Taç dikmeleri çatı kesitinde korkuluğun hemen üstünde biter. */
const PARAPET = 1.3;
const CROWN_CUT = 2.45;
const FAR = 1e4;

/** power3.inOut */
export const powerInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Kat kesiti: seçilen katın üstündeki her şey tek parça hâlinde kalkar ve erir, duvarlar kesit düzlemine kadar iner,
 * mat kapaklar belirir. Aynı anda tek kat açıktır; başka kata geçerken önce çatı yerine oturur.
 */
export class Cutaway {
  level: number | null = null;
  /** Zaman payı 0-1; görünen hareket bunun yumuşatılmış hâlidir. */
  progress = 0;
  reducedMotion = false;
  /** Oda görünümü ve mini görseller çekilirken kat geçici olarak kapalı çizilir. */
  isMasked = false;

  constructor(private readonly profile: TowerProfile) {}

  get isOpen() {
    return this.level !== null && this.progress >= 1;
  }

  /** Açılan ya da kapanan kat; yoksa null. */
  get activeLevel() {
    return this.progress > 0 ? this.level : null;
  }

  update(delta: number, wanted: number | null, isReady: boolean) {
    const { open, close, still } = CUT;
    if (this.level !== wanted) {
      // Kapandığı karede kat hâlâ bellidir; uniform'ları sıfıra yazılır, yeni kat bir sonraki karede açılmaya başlar.
      if (this.progress > 0) this.progress = Math.max(0, this.progress - delta / (this.reducedMotion ? still : close));
      else this.level = wanted;
      return;
    }
    if (wanted !== null && isReady) this.progress = Math.min(1, this.progress + delta / (this.reducedMotion ? still : open));
  }

  /** Örtü arkasında yer değiştirirken: animasyonsuz. */
  snap(wanted: number | null) {
    this.level = wanted;
    this.progress = wanted === null ? 0 : 1;
  }

  /** Dış sahnenin ve katın uniform'larını yazar. */
  apply(uniforms: SceneUniforms, interior: FloorInterior | null) {
    const { profile, level } = this;
    const share = this.isMasked || level === null ? 0 : powerInOut(this.progress);
    uniforms.uModel.value = share;
    if (level === null || share === 0) {
      uniforms.uCut.value.set(FAR, 0, 0, -1);
      uniforms.uClip.value = FAR;
      if (interior) writeInterior(interior, 0, 0, 0, FAR);
      return;
    }
    const isRoof = level > profile.floorCount;
    const lift = this.reducedMotion ? 0.002 : CUT.lift * share;
    const fade = MathUtils.smoothstep(share, this.reducedMotion ? 0 : 0.12, 0.92);
    const base = profile.floorY(level);
    const [seam, top, section] = isRoof
      ? [profile.roofY + CROWN_CUT, profile.topY, profile.roofY + PARAPET]
      : [base + FLOOR_HEIGHT - SLAB_THICKNESS, base + FLOOR_HEIGHT - SLAB_THICKNESS, base + SECTION_HEIGHT];
    const clip = MathUtils.lerp(top + 0.01, section, MathUtils.smoothstep(share, 0.02, 0.9));
    uniforms.uCut.value.set(seam, lift, fade, isRoof ? 0 : level);
    uniforms.uClip.value = clip;
    if (interior) writeInterior(interior, share, lift, fade, isRoof ? FAR : clip);
  }
}

/** Kesitten çıkan katı animasyonsuz kapatır. */
export const closeInterior = (interior: FloorInterior) => writeInterior(interior, 0, 0, 0, FAR);

function writeInterior({ lighting: { uniforms }, roofGroup, cap, plan }: FloorInterior, share: number, lift: number, fade: number, clip: number) {
  roofGroup.position.y = lift;
  roofGroup.visible = fade < 0.999;
  uniforms.uOpen.value = share;
  uniforms.uClipY.value = clip;
  uniforms.uRoofFade.value = fade;
  uniforms.uCapFade.value = MathUtils.smoothstep(share, 0.62, 1);
  // Çekirdeğin gölgesi kesilen yüksekliktedir.
  uniforms.uShadow.value.y = plan.frame.y + (plan.design.isRoof ? plan.frame.height : MathUtils.lerp(plan.frame.height, SECTION_HEIGHT, share));
  if (cap) cap.visible = share > 0.6;
}
