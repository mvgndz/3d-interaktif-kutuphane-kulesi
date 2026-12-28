const channel = (value: number) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

/** WCAG göreli parlaklık. */
export function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => channel(parseInt(hex.slice(start, start + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Kitap sırtında okunacak yazı rengi. */
export const readableOn = (hex: string) => (luminance(hex) > 0.22 ? "#2b1d14" : "#fffaf0");
