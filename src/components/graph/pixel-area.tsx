"use client";

/**
 * A stacked area graph in the LED style of the other graphs. Time runs left
 * to right, one pixel column per step. Positive series stack upward from a
 * bright zero line and negative ones downward. Each band's outer edge is a row
 * of lit pixels, with fewer lit the deeper into the band, and lit pixels bloom.
 * It scans in from the left on load. The day under the pointer lights up with
 * a readout, and a highlighted series burns silver-white.
 */

import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "~/lib/utils";
import {
  DOT,
  easeOut,
  noise,
  PITCH,
  type Rgb,
  rgba,
  toRgb,
  useOnScreen,
  whiten,
} from "./led";

export interface AreaSeries {
  key: string;
  label: string;
  color: string;
  /** One value per day: positive stacks up, negative stacks down. */
  values: number[];
}

const SCAN_MS = 1100;
const FADE = 0.35;
const HOVER_MS = 240;
const SHIMMER_MS = 110;

interface Band {
  key: string;
  rgb: Rgb;
  heat: number;
}

const dayLabel = new Intl.DateTimeFormat("en-CA", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** The last day's date, or "Today" when it is today. */
function endLabel(day: string | undefined): string {
  if (!day) return "";
  if (day === new Date().toISOString().slice(0, 10)) return "Today";
  return dayLabel.format(new Date(`${day}T00:00:00Z`));
}

export function PixelArea({
  days,
  series,
  height = 240,
  highlighted,
  onHighlight,
  label,
  format = (value) => value.toLocaleString(),
}: {
  days: string[];
  series: AreaSeries[];
  height?: number;
  highlighted?: string | null;
  onHighlight?: (key: string | null) => void;
  label: string;
  /** How the readout shows a value. */
  format?: (value: number) => string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<{ column: number; x: number } | null>(
    null,
  );
  const bands = useRef<Band[]>([]);
  const target = useRef(highlighted);
  const hoverColumn = useRef<number | null>(null);
  const wake = useRef<() => void>(() => {});
  const scanFrom = useRef<number | null>(null);
  const layout = useRef({ cols: 0, offsetX: 0 });
  /** The series drawn at a column and a height in pixels, if any. */
  const bandAt = useRef<(column: number, y: number) => string | null>(
    () => null,
  );
  const onScreen = useOnScreen(box, () => wake.current());

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.floor(entry.contentRect.width)),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    target.current = highlighted;
    wake.current();
  }, [highlighted]);

  useEffect(() => {
    hoverColumn.current = hover?.column ?? null;
    wake.current();
  }, [hover]);

  const signature = `${days[0]}|${days.length}|${series.map((s) => `${s.key}:${s.color}:${s.values.at(-1)}`).join("|")}`;

  // New data scans in again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the signature stands for the data.
  useEffect(() => {
    scanFrom.current = null;
  }, [signature]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: redraw when the data or size changes.
  useEffect(() => {
    const element = canvas.current;
    if (!element || !width || !days.length) return;
    const ratio = window.devicePixelRatio || 1;
    element.width = width * ratio;
    element.height = height * ratio;
    const context = element.getContext("2d");
    const glow = document.createElement("canvas");
    glow.width = element.width;
    glow.height = element.height;
    const lights = glow.getContext("2d");
    if (!context || !lights) return;

    const cols = Math.max(2, Math.floor((width - 2) / PITCH));
    const rows = Math.max(4, Math.floor((height - 2) / PITCH));
    const offsetX = (width - cols * PITCH) / 2;
    const offsetY = (height - rows * PITCH) / 2;
    layout.current = { cols, offsetX };

    const previous = new Map(
      bands.current.map((band) => [band.key, band.heat]),
    );
    bands.current = series.map((s) => ({
      key: s.key,
      rgb: toRgb(s.color),
      heat: previous.get(s.key) ?? 0,
    }));
    const dayOf = (column: number) =>
      Math.round((column / (cols - 1)) * (days.length - 1));

    // Each column's stack, as cumulative heights in rows from the zero line.
    let maxUp = 0;
    let maxDown = 0;
    const stacks = Array.from({ length: cols }, (_, column) => {
      const day = dayOf(column);
      const up: { band: number; to: number }[] = [];
      const down: { band: number; to: number }[] = [];
      let above = 0;
      let below = 0;
      series.forEach((s, band) => {
        const value = s.values[day] ?? 0;
        if (value > 0) {
          above += value;
          up.push({ band, to: above });
        } else if (value < 0) {
          below -= value;
          down.push({ band, to: below });
        }
      });
      maxUp = Math.max(maxUp, above);
      maxDown = Math.max(maxDown, below);
      return { up, down };
    });
    const total = maxUp + maxDown || 1;
    const rowsPer = rows / total;
    const zero = (maxUp / total) * rows;

    bandAt.current = (column, y) => {
      const position = (y - offsetY) / PITCH;
      const above = position < zero;
      const distance = (above ? zero - position : position - zero) / rowsPer;
      const stack = stacks[column]?.[above ? "up" : "down"] ?? [];
      const part = stack.find((entry) => distance <= entry.to);
      return part ? series[part.band].key : null;
    };

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) scanFrom.current = -SCAN_MS;
    let frame = 0;
    let previousTime = 0;
    let lastDraw = 0;
    let drawnHover: number | null = null;

    const draw = (now: number) => {
      scanFrom.current ??= now;
      const scan = Math.min((now - scanFrom.current) / SCAN_MS, 1);
      const travel = Math.min(scan / (1 - FADE), 1);
      const head = scan < 1 ? cols * (1 - (1 - travel) ** 2) : cols + 1;
      const tail = scan < 1 - FADE ? 1 : Math.max(0, (1 - scan) / FADE);
      const fade = tail * tail * (3 - 2 * tail);
      const step = previousTime ? Math.min(now - previousTime, 64) : 16;
      previousTime = now;

      let moving = scan < 1;
      for (const band of bands.current) {
        const goal = target.current === band.key ? 1 : 0;
        const change = step / HOVER_MS;
        band.heat = still
          ? goal
          : goal > band.heat
            ? Math.min(goal, band.heat + change)
            : Math.max(goal, band.heat - change);
        if (band.heat !== goal) moving = true;
      }

      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      lights.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      lights.clearRect(0, 0, width, height);
      const hovered = hoverColumn.current;
      drawnHover = hovered;
      const seed = still ? 0 : Math.floor(now / SHIMMER_MS);

      for (let column = 0; column < cols; column++) {
        const x = offsetX + column * PITCH + (PITCH - DOT) / 2;
        const shown = column < head;
        const { up, down } = stacks[column];
        const scanHeat =
          scan < 1 ? Math.max(0, 1 - (head - column) / 6) * fade : 0;
        const columnHeat = hovered === column ? 0.45 : 0;

        for (let row = 0; row < rows; row++) {
          const y = offsetY + row * PITCH + (PITCH - DOT) / 2;
          const centre = row + 0.5;
          const above = centre < zero;
          const distance = (above ? zero - centre : centre - zero) / rowsPer;
          const stack = above ? up : down;
          const index = stack.findIndex((part) => distance <= part.to);

          if (!shown || index < 0) {
            context.fillStyle = columnHeat
              ? "rgba(255,255,255,0.16)"
              : "rgba(255,255,255,0.06)";
            context.fillRect(x + 1, y + 1, 2, 2);
            continue;
          }

          const { band: bandIndex, to } = stack[index];
          const band = bands.current[bandIndex];
          const heat = easeOut(band.heat);
          const base = whiten(band.rgb, 0.72 * heat);
          // How many cells in from the band's outer edge.
          const depth = (to - distance) * rowsPer;
          const edge = depth < 1;
          const flicker = seed
            ? (noise(column, row, seed + bandIndex) - 0.5) * 0.1
            : 0;
          const chance =
            0.16 +
            0.62 * Math.exp(-depth / 3) +
            heat * 0.35 +
            scanHeat * 0.8 +
            columnHeat * 0.6 +
            flicker;
          const lit = edge || noise(column, row, bandIndex + 31) < chance;

          // A haze of the band's colour behind every cell, as in the bars.
          context.fillStyle = rgba(base, 0.1 + 0.08 * heat + columnHeat * 0.08);
          context.fillRect(x - 1, y - 1, PITCH, PITCH);
          if (!lit) {
            context.fillStyle = rgba(base, 0.3 + 0.2 * heat + columnHeat * 0.3);
            context.fillRect(x, y, DOT, DOT);
            continue;
          }
          const light = whiten(
            base,
            Math.min(
              1,
              (edge ? 0.3 : 0.08) + scanHeat + columnHeat * 0.5 + 0.2 * heat,
            ),
          );
          lights.fillStyle = rgba(light, 1);
          lights.fillRect(x, y, DOT, DOT);
        }
      }

      // Bloom: lit pixels blurred and added back, then drawn sharp.
      context.save();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.globalCompositeOperation = "lighter";
      context.filter = `blur(${4 * ratio}px)`;
      context.globalAlpha = 0.85;
      context.drawImage(glow, 0, 0);
      context.filter = `blur(${12 * ratio}px)`;
      context.globalAlpha = 0.5;
      context.drawImage(glow, 0, 0);
      context.filter = "none";
      context.globalAlpha = 1;
      context.globalCompositeOperation = "source-over";
      context.drawImage(glow, 0, 0);
      context.restore();

      // The zero line, where holdings end and debts begin.
      if (maxDown > 0) {
        const y = offsetY + zero * PITCH;
        context.save();
        context.shadowColor = "rgba(255,255,255,0.6)";
        context.shadowBlur = 8;
        context.fillStyle = "rgba(255,255,255,0.7)";
        context.fillRect(offsetX, y - 0.5, Math.min(head, cols) * PITCH, 1);
        context.restore();
      }

      // The scan head's halo.
      if (scan < 1 && fade > 0) {
        const x = offsetX + Math.min(head, cols) * PITCH;
        const gradient = context.createRadialGradient(
          x,
          height / 2,
          0,
          x,
          height / 2,
          height * 0.6,
        );
        gradient.addColorStop(0, `rgba(255,255,255,${0.45 * fade})`);
        gradient.addColorStop(0.5, `rgba(255,255,255,${0.1 * fade})`);
        gradient.addColorStop(1, "rgba(255,255,255,0)");
        context.save();
        context.globalCompositeOperation = "lighter";
        context.fillStyle = gradient;
        context.fillRect(x - height, 0, height * 2, height);
        context.restore();
      }

      return moving;
    };

    // Full speed while scanning, a hover fades, or the pointer moves; otherwise a slow shimmer while on screen.
    const loop = (now: number) => {
      const urgent =
        scanFrom.current === null ||
        now - scanFrom.current < SCAN_MS ||
        hoverColumn.current !== drawnHover ||
        bands.current.some(
          (band) => band.heat !== (target.current === band.key ? 1 : 0),
        );
      let moving = true;
      if (urgent || now - lastDraw >= SHIMMER_MS) {
        lastDraw = now;
        moving = draw(now);
      }
      if (!still && (moving || onScreen.current)) {
        frame = requestAnimationFrame(loop);
      } else {
        frame = 0;
        previousTime = 0;
      }
    };
    wake.current = () => {
      if (!frame) frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      frame = 0;
      wake.current = () => {};
    };
  }, [width, height, signature]);

  function pointer(event: PointerEvent<HTMLDivElement>) {
    const element = box.current;
    if (!element || !days.length) return;
    const rect = element.getBoundingClientRect();
    const { cols, offsetX } = layout.current;
    const column = Math.max(
      0,
      Math.min(
        cols - 1,
        Math.floor((event.clientX - rect.left - offsetX) / PITCH),
      ),
    );
    setHover({ column, x: event.clientX - rect.left });
    const key = bandAt.current(column, event.clientY - rect.top);
    if (key !== highlighted) onHighlight?.(key);
  }

  const cols = layout.current.cols;
  const day =
    hover && cols > 1
      ? Math.round((hover.column / (cols - 1)) * (days.length - 1))
      : null;
  const readout =
    day === null
      ? []
      : series
          .map((s) => ({ ...s, value: s.values[day] ?? 0 }))
          .filter((s) => s.value !== 0)
          .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const net = readout.reduce((sum, s) => sum + s.value, 0);

  return (
    <div>
      <div
        ref={box}
        role="img"
        aria-label={label}
        className="relative bg-surface-1 shadow-[inset_0_0_0_1px_var(--border)]"
        style={{ height }}
        onPointerMove={pointer}
        onPointerLeave={() => {
          setHover(null);
          onHighlight?.(null);
        }}
      >
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
        {day !== null && hover && (
          <div
            className={cn(
              "pointer-events-none absolute top-2 z-10 grid min-w-48 gap-1 bg-surface-2/95 px-3 py-2 text-sm shadow-lift-2",
              hover.x > width / 2 ? "-translate-x-full" : "",
            )}
            style={{ left: hover.x > width / 2 ? hover.x - 12 : hover.x + 12 }}
          >
            <div className="pixel-11 text-faint uppercase">
              {dayLabel.format(new Date(`${days[day]}T00:00:00Z`))}
            </div>
            <div className="flex justify-between gap-4 font-semibold">
              <span>Total</span>
              <span
                className={cn(
                  "whitespace-nowrap tabular-nums",
                  net < 0 && "text-danger",
                )}
              >
                {format(net)}
              </span>
            </div>
            {readout.slice(0, 8).map((s) => (
              <div
                key={s.key}
                className={cn(
                  "-mx-1.5 flex items-center justify-between gap-4 px-1.5",
                  s.key === highlighted && "bg-surface-3",
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="legend-swatch"
                    style={{ "--block": s.color } as CSSProperties}
                  />
                  <span className="truncate">{s.label}</span>
                </span>
                <span
                  className={cn(
                    "whitespace-nowrap tabular-nums",
                    s.key === highlighted
                      ? "text-foreground"
                      : "text-muted-foreground",
                    s.value < 0 && "text-danger",
                  )}
                >
                  {format(s.value)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="pixel-11 mt-2 flex justify-between text-faint uppercase">
        <span>
          {days[0] && dayLabel.format(new Date(`${days[0]}T00:00:00Z`))}
        </span>
        <span>{endLabel(days.at(-1))}</span>
      </div>
    </div>
  );
}
