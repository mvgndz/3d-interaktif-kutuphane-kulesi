import { Color, SRGBColorSpace } from "three";
import { DISPLAY_FONT, TEXT_FONT } from "../scene/textures/lettering";

export type CoverText = { title: string; authors: readonly { name: string }[]; coverColor: string; categories?: readonly string[] };

const luminance = ({ r, g, b }: Color) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Kapağın baskın renginden bez cilt tonu: canlılığı kırılır, aşırı açık ve koyu uçlar toparlanır. */
export function clothTone(cover: string): Color {
  const color = new Color(cover);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl, SRGBColorSpace);
  return color.setHSL(hsl.h, Math.min(0.62, hsl.s * 0.82), Math.min(0.7, Math.max(0.16, hsl.l * 0.94)), SRGBColorSpace);
}
/** Sırttaki yazı açık bezde koyu, koyu bezde krem yaldızdır. */
export const isLightCloth = (cloth: Color) => luminance(cloth) > 0.28;

/** Metni verilen genişliğe böler; sığmayan uzun sözcük satırında kalır, punto sonra küçülür. */
export function wrapText(text: string, maxWidth: number, widthOf: (text: string) => number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1);
    if (last !== undefined && widthOf(`${last} ${word}`) <= maxWidth) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Kapak görseli olmayan veya açılamayan kitap: gerçek adı ve yazarıyla tipografik bez cilt. */
export function paintClothCover(canvas: HTMLCanvasElement, { title, authors, coverColor, categories = [] }: CoverText) {
  const { width, height } = canvas;
  const context = canvas.getContext("2d")!;
  const cloth = clothTone(coverColor);
  const isLight = isLightCloth(cloth);
  const ink = isLight ? "rgb(48 32 20)" : "rgb(236 212 164)";
  context.globalAlpha = 1;
  context.fillStyle = `#${cloth.getHexString()}`;
  context.fillRect(0, 0, width, height);

  // Dokuma: iki yönde ince iplik.
  context.lineWidth = 1;
  for (const [step, tone, isUp] of [[3, "rgb(255 255 255 / 0.05)", true], [3, "rgb(0 0 0 / 0.07)", false]] as const) {
    context.strokeStyle = tone;
    context.beginPath();
    for (let at = 0.5; at < (isUp ? width : height); at += step) {
      context.moveTo(isUp ? at : 0, isUp ? 0 : at);
      context.lineTo(isUp ? at : width, isUp ? height : at);
    }
    context.stroke();
  }
  // Sırta yakın menteşe çizgisi ve çift çerçeve.
  context.fillStyle = "rgb(0 0 0 / 0.16)";
  context.fillRect(width * 0.045, 0, width * 0.018, height);
  context.strokeStyle = ink;
  context.globalAlpha = 0.7;
  const inset = width * 0.11;
  context.lineWidth = width * 0.008;
  context.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
  context.lineWidth = width * 0.003;
  context.strokeRect(inset * 1.18, inset * 1.18, width - inset * 2.36, height - inset * 2.36);
  context.globalAlpha = 1;

  context.fillStyle = ink;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const room = width - inset * 3;
  const write = (text: string, family: string, most: number, maxLines: number, centreY: number, lead: number) => {
    let size = most;
    let lines: string[] = [];
    for (; size > most * 0.4; size *= 0.92) {
      context.font = `600 ${size}px ${family}`;
      lines = wrapText(text, room, (part) => context.measureText(part).width);
      if (lines.length <= maxLines && lines.every((line) => context.measureText(line).width <= room)) break;
    }
    lines.slice(0, maxLines).forEach((line, i, all) => context.fillText(line, width / 2, centreY + (i - (all.length - 1) / 2) * size * lead, room));
  };
  write(title, `${DISPLAY_FONT}, Georgia, serif`, width * 0.15, 5, height * 0.4, 1.04);
  context.globalAlpha = 0.8;
  context.fillRect(width * 0.42, height * 0.655, width * 0.16, width * 0.006);
  context.globalAlpha = 1;
  write(authors.map(({ name }) => name).join(", "), `${TEXT_FONT}, sans-serif`, width * 0.068, 2, height * 0.73, 1.3);
  if (categories[0]) {
    context.globalAlpha = 0.72;
    write(categories[0].toLocaleUpperCase("tr-TR"), `${TEXT_FONT}, sans-serif`, width * 0.042, 1, height * 0.86, 1);
  }
  context.globalAlpha = 1;
}

/** Sırt yazıları tek atlasta durur: iki sütun, yirmi beşer satır. */
export const SPINE_ATLAS = { width: 1024, height: 2048, columns: 2, rows: 25 };
export const SPINE_TITLES = SPINE_ATLAS.columns * SPINE_ATLAS.rows;

/** Yalnızca kırmızı kanal kullanılır: yazı beyaz, zemin siyahtır; rengi gölgelendirici verir. */
export function paintSpineTitles(books: readonly Pick<CoverText, "title" | "authors">[]): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width: SPINE_ATLAS.width, height: SPINE_ATLAS.height });
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#fff";
  context.textBaseline = "middle";
  const [cellWidth, cellHeight] = [canvas.width / SPINE_ATLAS.columns, canvas.height / SPINE_ATLAS.rows];
  books.slice(0, SPINE_TITLES).forEach(({ title, authors }, index) => {
    const x = Math.floor(index / SPINE_ATLAS.rows) * cellWidth;
    const y = ((index % SPINE_ATLAS.rows) + 0.5) * cellHeight;
    const surname = authors[0]?.name.split(" ").at(-1) ?? "";
    context.textAlign = "right";
    context.font = `600 24px ${TEXT_FONT}, sans-serif`;
    const side = Math.min(150, context.measureText(surname).width);
    context.fillText(surname, x + cellWidth - 14, y + 2, 150);
    context.textAlign = "left";
    context.font = `600 50px ${DISPLAY_FONT}, Georgia, serif`;
    context.fillText(title, x + 14, y, cellWidth - side - 48);
  });
  return canvas;
}
