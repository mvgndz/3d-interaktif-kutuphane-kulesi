import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, SRGBColorSpace, Texture, UnsignedByteType, Vector3, type WebGLRenderer } from "three";
import { loadFonts } from "../scene/textures/lettering";
import { paintClothCover, type CoverText } from "./cover-art";
import { LruSlots } from "./lru-slots";

export type CoverBook = CoverText & { id: string; coverImage: string | null };
type Entry = { slot: number; isReady: boolean };
type Painted = { id: string; canvas: HTMLCanvasElement };

/** Bellekteki en çok kapak. Tek bir doku dizisidir: kapak değişse de bellek büyümez, yeni doku açılmaz. */
export const COVER_CAPACITY = 64;
const PARALLEL = 4;
/** Karede en çok bu kadar kapak ekran kartına gider. */
const UPLOADS_PER_FRAME = 2;

/** Kapağın kulede kullanılan küçük hâli. Görsel iyileştirici aynı sunucudadır; dış adrese istek çıkmaz. */
export const coverUrl = (path: string, width: number) => `/_next/image?url=${encodeURIComponent(path)}&w=${width}&q=75`;

async function loadBitmap(path: string, width: number, signal: AbortSignal): Promise<ImageBitmap> {
  const response = await fetch(coverUrl(path, width), { signal });
  if (!response.ok) throw new Error(`Kapak ${response.status}`);
  // Çözme işi tarayıcının kendi iş parçacığındadır.
  return createImageBitmap(await response.blob());
}

/**
 * Gerçek kapakları yalnızca istenince yükler ve ekran kartında sınırlı sayıda tutar. Bir kattaki bütün ön kapaklar
 * aynı doku dizisini okuduğu için tek çizim çağrısıyla çizilir; yansıma çekilmez, gölgelendirici derlenmez.
 */
export class CoverManager {
  readonly texture: DataArrayTexture;
  /** Hazır kapaklar değiştikçe artar; raflar bunu izler. */
  version = 0;
  private readonly entries = new Map<string, Entry>();
  private readonly slots: LruSlots<string>;
  private readonly waiting: CoverBook[] = [];
  private readonly painted: Painted[] = [];
  private readonly size: { width: number; height: number };
  private active = 0;
  private renderer: WebGLRenderer | null = null;
  private abort = new AbortController();

  constructor(width: 192 | 256, readonly capacity = COVER_CAPACITY, private readonly load = loadBitmap) {
    this.size = { width, height: width * 1.5 };
    this.slots = new LruSlots(capacity, (id) => {
      this.entries.delete(id);
      this.version += 1;
    });
    this.texture = this.createTexture();
  }

  private createTexture() {
    const texture = new DataArrayTexture(null, this.size.width, this.size.height, this.capacity);
    Object.assign(texture, { format: RGBAFormat, type: UnsignedByteType, colorSpace: SRGBColorSpace, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, anisotropy: 4, unpackAlignment: 4, needsUpdate: true });
    // Yer ayrılır ama veri gönderilmez; katmanlar kapaklar geldikçe dolar.
    texture.source.dataReady = false;
    return texture;
  }

  connect(renderer: WebGLRenderer): () => void {
    this.renderer = renderer;
    this.abort = new AbortController();
    return () => {
      this.abort.abort();
      this.waiting.length = 0;
      this.painted.length = 0;
      this.active = 0;
      this.slots.pin([]);
      this.slots.clear();
      this.texture.dispose();
      this.texture.needsUpdate = true;
      this.renderer = null;
    };
  }

  /** Ekrandaki katın kapakları. Öncekiler sabitliğini yitirir; yer gerekince en eskiler bırakılır. */
  show(books: readonly CoverBook[]) {
    this.slots.pin(books.map(({ id }) => id));
    // Artık ekranda olmayan katın sıradaki istekleri düşer.
    for (const { id } of this.waiting.splice(0)) this.slots.release(id);
    for (const book of books) {
      const place = this.slots.acquire(book.id);
      if (!place?.isNew) continue;
      this.entries.set(book.id, { slot: place.slot, isReady: false });
      this.waiting.push(book);
    }
    this.pump();
  }

  /** Kapağın doku dizisindeki katmanı; henüz yüklenmediyse null. */
  layerOf(id: string): number | null {
    const entry = this.entries.get(id);
    return entry?.isReady ? entry.slot : null;
  }

  get readyCount() {
    return [...this.entries.values()].filter(({ isReady }) => isReady).length;
  }

  /** Doku dizisinin ekran kartında kapladığı yer (bayt), küçültülmüş katmanlar dâhil. */
  get bytes() {
    return Math.round(this.size.width * this.size.height * 4 * this.capacity * (4 / 3));
  }

  get isIdle() {
    return this.active === 0 && this.waiting.length === 0 && this.painted.length === 0;
  }

  private pump() {
    while (this.active < PARALLEL && this.waiting.length > 0) {
      const book = this.waiting.shift()!;
      const { signal } = this.abort;
      this.active += 1;
      void this.paint(book, signal).then((canvas) => {
        if (signal.aborted) return;
        this.active -= 1;
        this.painted.push({ id: book.id, canvas });
        this.pump();
      });
    }
  }

  private async paint(book: CoverBook, signal: AbortSignal): Promise<HTMLCanvasElement> {
    const canvas = document.createElement("canvas");
    Object.assign(canvas, this.size);
    if (book.coverImage) {
      try {
        const bitmap = await this.load(book.coverImage, this.size.width, signal);
        const scale = Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height);
        const [width, height] = [bitmap.width * scale, bitmap.height * scale];
        canvas.getContext("2d")!.drawImage(bitmap, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
        bitmap.close();
        return canvas;
      } catch {
        // Eksik veya bozuk görsel: aşağıdaki bez cilt çizilir, kırık kutu kalmaz.
      }
    }
    if (!signal.aborted) {
      await loadFonts(`${book.title} ĞğŞşİı`);
      paintClothCover(canvas, book);
    }
    return canvas;
  }

  /** Her karede bir kez: hazır kapakları azar azar ekran kartına gönderir. */
  run() {
    const { renderer, texture } = this;
    if (!renderer || this.painted.length === 0) return;
    const batch: { canvas: HTMLCanvasElement; entry: Entry }[] = [];
    while (batch.length < UPLOADS_PER_FRAME && this.painted.length > 0) {
      const { id, canvas } = this.painted.shift()!;
      const entry = this.entries.get(id);
      // Beklerken yerini yitirmiş olabilir.
      if (entry) batch.push({ canvas, entry });
    }
    batch.forEach(({ canvas, entry }, index) => {
      // Küçük katmanlar dizinin tamamı için bir kez, son yüklemede üretilir.
      texture.generateMipmaps = index === batch.length - 1;
      renderer.copyTextureToTexture(new Texture(canvas), texture, null, new Vector3(0, 0, entry.slot));
      entry.isReady = true;
    });
    texture.generateMipmaps = true;
    if (batch.length > 0) this.version += 1;
  }
}
