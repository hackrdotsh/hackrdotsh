"use client";

import { useEffect, useRef } from "react";
import { noise, type Rgb, rgba, toRgb, whiten } from "~/components/graph/led";

const CELL = 7;
/** Room around the row for the bloom to spread into. */
const PAD = 24;
const GROWTH = 1.2;
const FALLOFF = 2.4;
/** How far the field reaches from the corner at full strength, as a share
    of the diagonal. */
const REACH = GROWTH / FALLOFF;

const BAYER = [
  0 / 16,
  8 / 16,
  2 / 16,
  10 / 16,
  12 / 16,
  4 / 16,
  14 / 16,
  6 / 16,
  3 / 16,
  11 / 16,
  1 / 16,
  9 / 16,
  15 / 16,
  7 / 16,
  13 / 16,
  5 / 16,
];

/**
 * A dither field that grows from the bottom-right corner of its parent while
 * the pointer is over it. With two colours, the first burns in the corner and
 * dithers into the second towards the field's edge. Lit pixels bloom in their
 * own colour.
 */
export function DitherHover({
  colors = ["var(--accent)"],
}: {
  colors?: readonly [string] | readonly [string, string];
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [first, second = first] = colors;

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    const ctx = canvas.getContext("2d");
    const lights = document.createElement("canvas");
    const lit = lights.getContext("2d");
    if (!ctx || !lit) return;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let cols = 1;
    let rows = 1;
    let ratio = 1;
    let raf = 0;
    let progress = 0;
    let target = 0;
    let inner: Rgb = [52, 211, 153];
    let outer: Rgb = inner;

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      lit.clearRect(0, 0, lights.width, lights.height);
      if (progress <= 0.001) return;
      // Cell edges in whole device pixels, so touching cells leave no seams.
      const edge = (i: number) => Math.round((PAD + i * CELL) * ratio);
      const maxDist = Math.hypot(cols, rows);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const b = BAYER[(y % 4) * 4 + (x % 4)];
          const dist = Math.hypot(x - cols, y - rows) / maxDist;
          const density = progress * GROWTH - dist * FALLOFF;
          if (density <= b) continue;
          // The denser the field, the hotter its pixels burn, towards white.
          const heat = Math.min(1, Math.max(0, density - 0.4));
          // Further out, more pixels take the outer colour.
          const color = noise(x, y, 7) < dist / REACH ? outer : inner;
          lit.fillStyle = rgba(whiten(color, 0.25 * heat), 0.45 + 0.35 * heat);
          lit.fillRect(
            edge(x),
            edge(y),
            edge(x + 1) - edge(x),
            edge(y + 1) - edge(y),
          );
        }
      }

      // Bloom: the lit pixels blurred twice and added, then drawn sharp on top.
      ctx.globalCompositeOperation = "lighter";
      ctx.filter = `blur(${3 * ratio}px)`;
      ctx.globalAlpha = 0.9;
      ctx.drawImage(lights, 0, 0);
      ctx.filter = `blur(${10 * ratio}px)`;
      ctx.globalAlpha = 0.6;
      ctx.drawImage(lights, 0, 0);
      ctx.filter = "none";
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(lights, 0, 0);
    };

    const measure = () => {
      const rect = parent.getBoundingClientRect();
      ratio = window.devicePixelRatio || 1;
      cols = Math.max(1, Math.ceil(rect.width / CELL));
      rows = Math.max(1, Math.ceil(rect.height / CELL));
      // Whole cells, so a pixel is never scaled. Any spare sits off the top
      // left, which the dither never reaches.
      const width = cols * CELL + PAD * 2;
      const height = rows * CELL + PAD * 2;
      canvas.width = lights.width = Math.ceil(width * ratio);
      canvas.height = lights.height = Math.ceil(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      inner = toRgb(first);
      outer = toRgb(second);
      draw();
    };

    const tick = () => {
      progress += (target - progress) * 0.13;
      if (Math.abs(target - progress) < 0.002) {
        progress = target;
        draw();
        raf = 0;
        return;
      }
      draw();
      raf = requestAnimationFrame(tick);
    };

    const start = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const enter = () => {
      target = 1;
      if (reduced) {
        progress = 1;
        draw();
      } else {
        start();
      }
    };

    const leave = () => {
      target = 0;
      if (reduced) {
        progress = 0;
        draw();
      } else {
        start();
      }
    };

    const ro = new ResizeObserver(measure);
    ro.observe(parent);
    measure();

    parent.addEventListener("pointerenter", enter);
    parent.addEventListener("pointerleave", leave);

    return () => {
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
      parent.removeEventListener("pointerenter", enter);
      parent.removeEventListener("pointerleave", leave);
    };
  }, [first, second]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute"
      style={{ right: -PAD, bottom: -PAD }}
    />
  );
}
