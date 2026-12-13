/**
 * Shared pieces of the LED graphs: the dot grid, colour handling, a stable
 * noise for which pixels are lit, and the palettes.
 */

import { type RefObject, useEffect, useMemo, useRef } from "react";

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
 * every frame. `onShow` runs when it comes into view, to start or restart one.
 */
export function useOnScreen(
  element: RefObject<HTMLElement | null>,
  onShow: () => void,
) {
  // Unknown until the observer first reports, so nothing draws before it does.
  const visible = useRef(false);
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

let scrolledAt = 0;
if (typeof window !== "undefined") {
  window.addEventListener("scroll", () => (scrolledAt = performance.now()), {
    capture: true,
    passive: true,
  });
}

/**
 * Whether the page scrolled in the last moment. Graphs hold their shimmer
 * while it does: every redraw re-uploads the canvas, and on a large Retina
 * screen that makes scrolling stutter.
 */
export function scrolling(): boolean {
  return performance.now() - scrolledAt < 200;
}

/**
 * A graph canvas's 2D context, drawn on the CPU. Graphs draw thousands of
 * small rectangles a frame; Firefox on macOS sends each one to the GPU
 * process when the canvas is accelerated, and falls far behind.
 * `willReadFrequently` keeps the canvas in memory, so each frame uploads once.
 */
export function graphContext(canvas: HTMLCanvasElement | null | undefined) {
  return canvas?.getContext("2d", { willReadFrequently: true }) ?? null;
}

const LAYER = "pointer-events-none absolute inset-0 h-full w-full";
/** The blurred layers' resolution against the sharp one's; the blur hides the difference. */
const GLOW_SCALE = 0.5;

/**
 * A graph's bloom, blurred by the browser. The graph draws its lit pixels
 * sharp with `resize`'s context, then `spread()` copies them into two layers
 * that CSS blurs and screens over it. A blur in the canvas itself runs on the
 * CPU every frame in Firefox; a CSS filter runs on the GPU.
 */
export function useBloom() {
  const sharp = useRef<HTMLCanvasElement>(null);
  const near = useRef<HTMLCanvasElement>(null);
  const far = useRef<HTMLCanvasElement>(null);

  return useMemo(() => {
    const blurred = [near, far];

    /** Size every layer in device pixels; returns the context for the sharp pixels. */
    const resize = (width: number, height: number) => {
      if (sharp.current) {
        sharp.current.width = width;
        sharp.current.height = height;
      }
      for (const layer of blurred) {
        if (!layer.current) continue;
        layer.current.width = Math.ceil(width * GLOW_SCALE);
        layer.current.height = Math.ceil(height * GLOW_SCALE);
      }
      return graphContext(sharp.current);
    };

    const spread = () => {
      const source = sharp.current;
      if (!source) return;
      for (const layer of blurred) {
        const context = graphContext(layer.current);
        if (!context) continue;
        const { width, height } = context.canvas;
        context.clearRect(0, 0, width, height);
        context.drawImage(source, 0, 0, width, height);
      }
    };

    const layers = (
      <>
        <canvas
          ref={far}
          className={LAYER}
          style={{ filter: "blur(12px)", opacity: 0.6, mixBlendMode: "screen" }}
        />
        <canvas
          ref={near}
          className={LAYER}
          style={{ filter: "blur(4px)", opacity: 0.9, mixBlendMode: "screen" }}
        />
        <canvas ref={sharp} className={LAYER} />
      </>
    );

    return { resize, spread, layers };
  }, []);
}
