import { LinearMipmapLinearFilter, type Texture } from "three";
import { plainTexture } from "./paint";

export const DISPLAY_FONT = '"Cormorant Garamond Variable"';
export const TEXT_FONT = '"Plus Jakarta Sans Variable"';

/** Yazı tipi hazır olmadan çizilirse yazı yedek tiple kalırdı. Yüklenemezse yedekle devam edilir. */
export const loadFonts = (sample: string) =>
  Promise.all([document.fonts.load(`600 80px ${DISPLAY_FONT}`, sample), document.fonts.load(`600 40px ${TEXT_FONT}`, sample)]).then(() => undefined, () => undefined);

/** Aralıklı harflerle bir satır yazar; sığmazsa harfleri orantılı küçültür. */
function drawSpaced(context: CanvasRenderingContext2D, text: string, centreX: number, centreY: number, size: number, maxWidth: number, spacing: number) {
  let scale = 1;
  const measure = () => [...text].map((letter) => context.measureText(letter).width);
  context.font = `600 ${size}px ${DISPLAY_FONT}, Georgia, serif`;
  let widths = measure();
  const total = widths.reduce((sum, width) => sum + width, 0) + spacing * (text.length - 1);
  if (total > maxWidth) {
    scale = maxWidth / total;
    context.font = `600 ${size * scale}px ${DISPLAY_FONT}, Georgia, serif`;
    widths = measure();
  }
  let x = centreX - (widths.reduce((sum, width) => sum + width, 0) + spacing * scale * (text.length - 1)) / 2;
  [...text].forEach((letter, index) => {
    context.fillText(letter, x, centreY);
    x += widths[index]! + spacing * scale;
  });
}

/** Işıklı tabela yazısı. */
export function createSignTexture(text: string): { texture: Texture; aspect: number } {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  context.font = `600 150px ${DISPLAY_FONT}, Georgia, serif`;
  canvas.width = Math.ceil([...text].reduce((sum, letter) => sum + context.measureText(letter).width + 34, 0) + 60);
  canvas.height = 220;
  context.fillStyle = "#fff";
  context.textBaseline = "middle";
  drawSpaced(context, text, canvas.width / 2, canvas.height / 2 + 6, 150, canvas.width - 40, 34);
  return { texture: plainTexture(canvas, false), aspect: canvas.width / canvas.height };
}

export type FloorLabel = { level: number; name: string };
export const PLAQUE_ROWS = 8;

/**
 * Raf plakaları ile kat rehberi tek atlasta durur: solda en çok sekiz plaka satırı, sağda rehber levhası.
 * Adlar veritabanındaki kategorilerdir.
 */
export function createWayfindingTexture(plaques: readonly string[], floors: readonly FloorLabel[], current: number): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const context = canvas.getContext("2d")!;
  context.textBaseline = "middle";

  const rowHeight = canvas.height / PLAQUE_ROWS;
  plaques.slice(0, PLAQUE_ROWS).forEach((name, row) => {
    const top = row * rowHeight;
    context.fillStyle = "#2c1b11";
    context.fillRect(0, top, 1024, rowHeight);
    context.strokeStyle = "rgb(214 182 120 / 0.75)";
    context.lineWidth = 3;
    context.strokeRect(14, top + 14, 996, rowHeight - 28);
    context.fillStyle = "#ecd2a0";
    drawSpaced(context, name.toLocaleUpperCase("tr-TR"), 512, top + rowHeight / 2 + 4, 58, 900, 9);
  });

  context.fillStyle = "#101724";
  context.fillRect(1024, 0, 1024, 1024);
  context.strokeStyle = "rgb(214 182 120 / 0.8)";
  context.lineWidth = 4;
  context.strokeRect(1048, 24, 976, 976);
  const step = Math.min(150, 880 / floors.length);
  const first = 512 + ((floors.length - 1) * step) / 2;
  floors.forEach(({ level, name }, index) => {
    const y = first - index * step;
    const isCurrent = level === current;
    if (isCurrent) {
      context.fillStyle = "rgb(214 182 120 / 0.2)";
      context.fillRect(1072, y - step * 0.42, 928, step * 0.84);
    }
    context.fillStyle = "#d6b678";
    context.font = `600 64px ${TEXT_FONT}, sans-serif`;
    context.fillText(String(level), 1108, y);
    context.fillStyle = isCurrent ? "#fff6e4" : "#c9c6bf";
    context.font = `600 62px ${DISPLAY_FONT}, Georgia, serif`;
    context.fillText(name, 1204, y, 770);
  });
  // Yandan ve uzaktan bakılan yazı mipmap ister; yoksa harfler titreşir.
  const texture = plainTexture(canvas, true);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}
