/**
 * Shared pieces of the LED graphs: the dot grid, colour handling, a stable
 * noise for which pixels are lit, and the palettes.
 */

import { type RefObject, useEffect, useRef } from "react";

/** Distinct hues at the accent's lightness and chroma. */
const PALETTE = [250, 150, 345, 300, 195, 95, 25, 60, 275, 170, 225, 120].map(
  (hue) => `oklch(0.72 0.19 ${hue})`,
);

export function paletteColor(index: number): string {
  return PALETTE[index % PALETTE.length];
}

/** Warm hues, for amounts that should read apart from the palette, such as debts. */
const WARM_PALETTE = [25, 5, 45, 345, 60, 15].map(
  (hue) => `oklch(0.7 0.19 ${hue})`,
);

export function warmColor(index: number): string {
  return WARM_PALETTE[index % WARM_PALETTE.length];
}

export type Rgb = [number, number, number];

export const PITCH = 6;
export const DOT = 4;

const rgbCache = new Map<string, Rgb>();

/** Any CSS colour, including custom properties and oklch, as RGB. */
export function toRgb(css: string): Rgb {
  const cached = rgbCache.get(css);
  if (cached) return cached;
  let value = css;
  const variable = css.match(/^var\((--[\w-]+)\)$/);
  if (variable)
    value = getComputedStyle(document.documentElement)
      .getPropertyValue(variable[1])
      .trim();
  const probe = document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true });
  if (!probe) return [255, 255, 255];
  probe.fillStyle = "#000";
  probe.fillStyle = value;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  const rgb: Rgb = [r, g, b];
  rgbCache.set(css, rgb);
  return rgb;
}

export const whiten = ([r, g, b]: Rgb, amount: number): Rgb => [
  r + (255 - r) * amount,
  g + (255 - g) * amount,
  b + (255 - b) * amount,
];
export const rgba = ([r, g, b]: Rgb, alpha: number) =>
  `rgba(${r | 0},${g | 0},${b | 0},${alpha})`;

/** A stable pseudo-random number in [0, 1) for a cell. */
export function noise(a: number, b: number, seed: number): number {
  let h =
    Math.imul(a, 374_761_393) ^
    Math.imul(b, 668_265_263) ^
    Math.imul(seed, 2_246_822_519);
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
}

export const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * Whether `element` is on screen, kept in a ref so drawing loops can check it
 * every frame. `onShow` runs when it scrolls back into view, to restart one.
 */
export function useOnScreen(
  element: RefObject<HTMLElement | null>,
  onShow: () => void,
) {
  const visible = useRef(true);
  const show = useRef(onShow);
  show.current = onShow;
  useEffect(() => {
    const node = element.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      const was = visible.current;
      visible.current = entry.isIntersecting;
      if (!was && entry.isIntersecting) show.current();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [element]);
  return visible;
}
