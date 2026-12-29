import { LinearMipmapLinearFilter, type Texture } from "three";
import { createRandom } from "../scene/random";
import { DISPLAY_FONT, TEXT_FONT } from "../scene/textures/lettering";
import { plainTexture } from "../scene/textures/paint";
import { PHILOSOPHERS } from "../themes/content";
import type { ThemeId } from "../themes/registry";
import { ART, ART_SIZE } from "./forms";

type Pen = CanvasRenderingContext2D;

/** Yaklaşık kıta kıyıları: [boylam, enlem]. Antika küre için bilerek yalındır. */
const LANDS: readonly (readonly (readonly [number, number])[])[] = [
  [[-168, 66], [-140, 70], [-95, 72], [-80, 63], [-62, 58], [-56, 50], [-70, 43], [-81, 31], [-80, 25], [-90, 30], [-97, 26], [-95, 18], [-87, 21], [-83, 10], [-78, 8], [-92, 14], [-106, 22], [-114, 31], [-124, 41], [-125, 50], [-140, 60], [-160, 58]],
  [[-78, 8], [-62, 11], [-50, 0], [-35, -7], [-39, -18], [-48, -27], [-58, -38], [-66, -46], [-69, -54], [-74, -50], [-71, -30], [-70, -18], [-81, -5]],
  [[-17, 21], [-16, 13], [-8, 5], [8, 4], [10, -3], [14, -17], [18, -34], [27, -33], [35, -22], [40, -12], [40, -3], [51, 11], [43, 12], [35, 27], [32, 31], [20, 32], [10, 37], [-6, 35]],
  [[-9, 37], [-9, 43], [-1, 44], [-4, 48], [3, 51], [9, 54], [11, 58], [5, 60], [14, 68], [28, 71], [45, 67], [70, 72], [105, 77], [140, 73], [180, 68], [178, 63], [162, 58], [156, 52], [142, 60], [140, 50], [130, 42], [122, 39], [122, 30], [110, 20], [106, 10], [100, 8], [98, 16], [90, 22], [80, 8], [73, 19], [66, 25], [57, 26], [51, 24], [59, 21], [44, 12], [35, 28], [36, 36], [27, 37], [26, 40], [19, 40], [16, 38], [12, 44], [3, 43]],
  [[114, -22], [122, -17], [131, -12], [137, -13], [142, -11], [153, -27], [147, -38], [137, -34], [128, -32], [115, -34]],
  [[-45, 60], [-22, 70], [-20, 80], [-60, 82], [-55, 70]],
];

function drawGlobe(pen: Pen, [left, top, width, height]: readonly [number, number, number, number]) {
  const at = (lon: number, lat: number) => [left + ((lon + 180) / 360) * width, top + ((90 - lat) / 180) * height] as const;
  const sea = pen.createLinearGradient(0, top, 0, top + height);
  for (const [stop, color] of [[0, "#6d6a4c"], [0.5, "#8b8a62"], [1, "#6d6a4c"]] as const) sea.addColorStop(stop, color);
  pen.fillStyle = sea;
  pen.fillRect(left, top, width, height);
  pen.strokeStyle = "rgb(60 40 20 / 0.38)";
  pen.lineWidth = 1.4;
  pen.beginPath();
  for (let lon = -180; lon <= 180; lon += 15) { pen.moveTo(...at(lon, 90)); pen.lineTo(...at(lon, -90)); }
  for (let lat = -75; lat <= 75; lat += 15) { pen.moveTo(...at(-180, lat)); pen.lineTo(...at(180, lat)); }
  pen.stroke();
  pen.lineJoin = "round";
  for (const [index, land] of LANDS.entries()) {
    pen.beginPath();
    land.forEach(([lon, lat], i) => (i ? pen.lineTo(...at(lon, lat)) : pen.moveTo(...at(lon, lat))));
    pen.closePath();
    pen.fillStyle = ["#c79a5a", "#b8854a", "#d0a869", "#c08f52", "#b27f48", "#d9c295"][index]!;
    pen.fill();
    pen.strokeStyle = "#4a2d14";
    pen.lineWidth = 3;
    pen.stroke();
  }
  pen.fillStyle = "#e6d8b4";
  pen.fillRect(left, top + height * 0.945, width, height * 0.055);
}

/** Kanıt panosu: mantar zemin, notlar, kroki ve iğneler arasına gerilmiş kırmızı ip. Yalnızca vakadaki ipuçları yazar. */
export const PINS = [[0.17, 0.3], [0.44, 0.22], [0.8, 0.3], [0.27, 0.72], [0.66, 0.74]] as const;
export const STRINGS = [[0, 1], [1, 2], [2, 4], [4, 3], [3, 0], [1, 4]] as const;

function drawBoard(pen: Pen, [left, top, width, height]: readonly [number, number, number, number]) {
  const random = createRandom(41);
  pen.fillStyle = "#8d6338";
  pen.fillRect(left, top, width, height);
  for (let i = 0; i < 5200; i += 1) {
    pen.fillStyle = random.chance(0.5) ? "rgb(60 34 14 / 0.3)" : "rgb(222 176 116 / 0.26)";
    pen.fillRect(left + random.next() * width, top + random.next() * height, random.range(1, 4), random.range(1, 3));
  }
  const cards: readonly (readonly [string, readonly string[], number, number, "kart" | "kroki" | "foto"])[] = [
    ["21.18", ["Vitrin açıldı"], -0.05, 0, "kart"], ["OKUMA SALONU", [], 0.03, 1, "kroki"], ["ŞEMSİYELİK", ["Biri kuru?"], 0.06, 2, "kart"],
    ["ASANSÖR", ["20.50 – 22.35", "hareket yok"], 0.04, 3, "kart"], ["KURYE", ["21.10 – 21.30", "imza var"], -0.04, 4, "kart"],
  ];
  for (const [title, lines, tilt, pin, kind] of cards) {
    const [u, v] = PINS[pin]!;
    pen.save();
    pen.translate(left + u * width, top + v * height - 12);
    pen.rotate(tilt);
    pen.shadowColor = "rgb(20 10 4 / 0.6)";
    pen.shadowBlur = 14;
    pen.shadowOffsetY = 6;
    const [w, h] = kind === "kroki" ? [250, 168] : [190, 132];
    pen.fillStyle = kind === "kroki" ? "#dfe3dc" : "#f1e7cf";
    pen.fillRect(-w / 2, 0, w, h);
    pen.shadowColor = "transparent";
    pen.fillStyle = "#33241a";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `600 ${kind === "kroki" ? 22 : 34}px ${DISPLAY_FONT}, Georgia, serif`;
    pen.fillText(title, 0, kind === "kroki" ? h - 18 : 42, w - 20);
    pen.font = `600 19px ${TEXT_FONT}, sans-serif`;
    lines.forEach((line, i) => pen.fillText(line, 0, 78 + i * 25, w - 20));
    if (kind === "kroki") {
      pen.strokeStyle = "#51606a";
      pen.lineWidth = 3;
      pen.beginPath();
      pen.arc(0, 72, 54, 0, Math.PI * 2);
      pen.moveTo(24, 72);
      pen.arc(0, 72, 24, 0, Math.PI * 2);
      pen.moveTo(54, 72);
      pen.lineTo(104, 72);
      pen.stroke();
      pen.strokeStyle = "#a02318";
      pen.beginPath();
      pen.arc(-36, 48, 11, 0, Math.PI * 2);
      pen.stroke();
    }
    pen.restore();
  }
}

function drawPlaque(pen: Pen, [left, top, width, height]: readonly [number, number, number, number], name: string, quote: string) {
  const bronze = pen.createLinearGradient(left, top, left + width, top + height);
  for (const [stop, color] of [[0, "#6f4c25"], [0.45, "#8f6a38"], [1, "#5e3f1e"]] as const) bronze.addColorStop(stop, color);
  pen.fillStyle = bronze;
  pen.fillRect(left, top, width, height);
  pen.strokeStyle = "#e6c98f";
  pen.lineWidth = 3;
  pen.strokeRect(left + 12, top + 12, width - 24, height - 24);
  pen.fillStyle = "#fbeccb";
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.font = `600 46px ${DISPLAY_FONT}, Georgia, serif`;
  pen.fillText(name, left + width / 2, top + 62, width - 48);
  pen.font = `600 27px ${DISPLAY_FONT}, Georgia, serif`;
  const lines: string[] = [];
  for (const word of quote.split(" ")) {
    const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && pen.measureText(joined).width <= width - 56) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  lines.forEach((line, i) => pen.fillText(line, left + width / 2, top + 120 + i * 33, width - 48));
}

/** Katın tematik köşesine ait tek doku. Kat kurulurken bir kez çizilir. */
export function createArtTexture(theme: ThemeId): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = ART_SIZE;
  canvas.height = ART_SIZE;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#d8c7a4";
  pen.fillRect(0, 0, ART_SIZE, ART_SIZE);
  if (theme === "history_science_art") drawGlobe(pen, ART.main);
  if (theme === "mystery") drawBoard(pen, ART.main);
  if (theme === "philosophy") PHILOSOPHERS.forEach(({ name, quote }, i) => drawPlaque(pen, ART.plaque[i]!, name, quote));

  const write = ([left, top, width, height]: readonly [number, number, number, number], paper: string, ink: string, lines: readonly (readonly [string, number])[]) => {
    pen.fillStyle = paper;
    pen.fillRect(left, top, width, height);
    pen.strokeStyle = ink;
    pen.lineWidth = 3;
    pen.strokeRect(left + 12, top + 12, width - 24, height - 24);
    pen.fillStyle = ink;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    lines.forEach(([line, size], i) => {
      pen.font = `600 ${size}px ${DISPLAY_FONT}, Georgia, serif`;
      pen.fillText(line, left + width / 2, top + (height * (i + 1)) / (lines.length + 1), width - 40);
    });
  };
  write(ART.tag, "#efe3c8", "#6b3a22", [["?", 120], ["Sürpriz Kitap", 34]]);
  write(ART.dossier, "#c9a467", "#4b2413", [["DOSYA", 54], ["Kayıp Sayfa", 38]]);
  const texture = plainTexture(canvas, true);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}
