"use client";

/**
 * Graphs drawn as LED matrices, after keshav's storage scanner
 * (marked.dev/ref/f41d5c2a-8820-5580-ba5f-43b4f5a01332). Each segment is a
 * block of dim dots with lit pixels scattered through it, denser toward its
 * far edge and along its top and bottom rows. Lit pixels bloom. On load a
 * white-hot scan head sweeps across and leaves the colours behind it. Hovering
 * a segment lights its pixels up one by one into silver-white under a halo,
 * and they fade back when the pointer leaves. What's left of the capacity is a
 * faint dot grid.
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

const SCAN_MS = 1200;
/** The share of the scan spent fading the head out once it reaches the end. */
const FADE = 0.4;
const HOVER_MS = 260;
const SHIMMER_MS = 110;

export interface Segment {
  key: string;
  label: string;
  value: number;
  color: string;
}

interface Span {
  key: string;
  rgb: Rgb;
  start: number;
  end: number;
  /** How lit up by hover it is, from 0 to 1, easing toward its target. */
  heat: number;
}

function Matrix({
  segments,
  capacity,
  vertical = false,
  reverse = false,
  highlighted,
  onHighlight,
  label,
  className,
  style,
  shimmer = true,
}: {
  segments: Segment[];
  capacity?: number;
  vertical?: boolean;
  /** Fill a horizontal bar from the right edge leftward. */
  reverse?: boolean;
  highlighted?: string | null;
  onHighlight?: (key: string | null) => void;
  label: string;
  className?: string;
  style?: CSSProperties;
  /** Keep the lit pixels flickering after the scan, while on screen; otherwise rest until something changes. */
  shimmer?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const spans = useRef<Span[]>([]);
  const target = useRef<string | null | undefined>(highlighted);
  const wake = useRef<() => void>(() => {});
  const scanFrom = useRef<number | null>(null);
  // Off screen, the shimmer stops; it picks up again when the graph scrolls back.
  const onScreen = useOnScreen(box, () => wake.current());

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({
        width: Math.floor(entry.contentRect.width),
        height: Math.floor(entry.contentRect.height),
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Hover changes only retarget the animation; the loop picks them up.
  useEffect(() => {
    target.current = highlighted;
    wake.current();
  }, [highlighted]);

  const signature = segments
    .map((s) => `${s.key}:${s.value}:${s.color}`)
    .join("|");

  // biome-ignore lint/correctness/useExhaustiveDependencies: the signature stands for the segments.
  useEffect(() => {
    const element = canvas.current;
    const { width, height } = size;
    if (!element || !width || !height) return;
    const ratio = window.devicePixelRatio || 1;
    element.width = width * ratio;
    element.height = height * ratio;
    const context = element.getContext("2d");
    const glow = document.createElement("canvas");
    glow.width = element.width;
    glow.height = element.height;
    const lights = glow.getContext("2d");
    if (!context || !lights) return;

    const cols = Math.max(1, Math.floor((width - 2) / PITCH));
    const rows = Math.max(1, Math.floor((height - 2) / PITCH));
    const offsetX = (width - cols * PITCH) / 2;
    const offsetY = (height - rows * PITCH) / 2;
    const along = vertical ? rows : cols;
    const across = vertical ? cols : rows;

    const shown = segments.filter((segment) => segment.value > 0);
    const total = shown.reduce((sum, segment) => sum + segment.value, 0);
    const scale = Math.max(capacity ?? total, total);
    const previous = new Map(
      spans.current.map((span) => [span.key, span.heat]),
    );
    let cursor = 0;
    let sum = 0;
    spans.current = shown.map((segment) => {
      sum += segment.value;
      const end = Math.min(
        along,
        Math.max(cursor + 1, Math.round((along * sum) / scale)),
      );
      const span = {
        key: segment.key,
        rgb: toRgb(segment.color),
        start: cursor,
        end,
        heat: previous.get(segment.key) ?? 0,
      };
      cursor = end;
      return span;
    });
    const filled = cursor;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) scanFrom.current = -SCAN_MS;

    const cell = (i: number, j: number): [number, number] => {
      const col = vertical ? j : reverse ? cols - 1 - i : i;
      const row = vertical ? rows - 1 - i : j;
      return [
        offsetX + col * PITCH + (PITCH - DOT) / 2,
        offsetY + row * PITCH + (PITCH - DOT) / 2,
      ];
    };
    const bounds = (from: number, to: number) => {
      const [x0, y0] = cell(from, 0);
      const [x1, y1] = cell(to - 1, across - 1);
      const pad = (PITCH - DOT) / 2;
      return {
        left: Math.min(x0, x1) - pad,
        top: Math.min(y0, y1) - pad,
        width: Math.abs(x1 - x0) + DOT + pad * 2,
        height: Math.abs(y1 - y0) + DOT + pad * 2,
      };
    };

    let frame = 0;
    let previousTime = 0;
    let lastShimmer = 0;

    const draw = (now: number) => {
      scanFrom.current ??= now;
      const scan = Math.min((now - scanFrom.current) / SCAN_MS, 1);
      // The head travels for most of the scan, then its heat and halo fade out at the end.
      const travel = Math.min(scan / (1 - FADE), 1);
      const head = scan < 1 ? filled * (1 - (1 - travel) ** 2) : along;
      const tail = scan < 1 - FADE ? 1 : Math.max(0, (1 - scan) / FADE);
      const fade = tail * tail * (3 - 2 * tail);
      const step = previousTime ? Math.min(now - previousTime, 64) : 16;
      previousTime = now;
      const seed = shimmer && !still ? Math.floor(now / SHIMMER_MS) : 0;

      let moving = scan < 1;
      for (const span of spans.current) {
        const goal = target.current === span.key ? 1 : 0;
        const change = step / HOVER_MS;
        span.heat =
          goal > span.heat
            ? Math.min(goal, span.heat + change)
            : Math.max(goal, span.heat - change);
        if (still) span.heat = goal;
        if (span.heat !== goal) moving = true;
      }

      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      lights.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      lights.clearRect(0, 0, width, height);

      // The empty grid past the filled part, or past the scan head.
      context.fillStyle = "rgba(255,255,255,0.07)";
      for (let i = Math.min(Math.floor(head), filled); i < along; i++) {
        for (let j = 0; j < across; j++) {
          const [x, y] = cell(i, j);
          context.fillRect(x + 1, y + 1, 2, 2);
        }
      }

      for (const [index, span] of spans.current.entries()) {
        if (span.start >= head) continue;
        const heat = easeOut(span.heat);
        const base = whiten(span.rgb, 0.72 * heat);
        const visible = Math.min(span.end, Math.ceil(head));
        const area = bounds(span.start, visible);

        context.fillStyle = rgba(base, 0.07 + 0.1 * heat);
        context.fillRect(area.left, area.top, area.width, area.height);

        for (let i = span.start; i < visible; i++) {
          const position = (i - span.start + 1) / (span.end - span.start);
          const scanHeat =
            scan < 1 ? Math.max(0, 1 - (head - i) / 8) * fade : 0;
          for (let j = 0; j < across; j++) {
            const [x, y] = cell(i, j);
            const edge = j === 0 || j === across - 1 ? 0.45 : 0;
            const roll = noise(i, j, index + 11);
            const flicker = seed ? (noise(i, j, seed + index) - 0.5) * 0.08 : 0;
            // Hover raises every pixel's chance, so they cross the line one by one.
            const chance =
              0.1 +
              0.6 * position ** 2.4 +
              edge +
              scanHeat * 0.8 +
              heat * 0.45 +
              flicker;

            if (roll >= chance) {
              context.fillStyle = rgba(base, 0.28 + 0.2 * heat);
              context.fillRect(x + 1, y + 1, 2, 2);
              continue;
            }
            const light = whiten(
              base,
              Math.min(1, 0.1 + 0.3 * position + scanHeat + 0.25 * heat),
            );
            lights.fillStyle = rgba(light, 1);
            lights.fillRect(x, y, DOT, DOT);
          }
        }

        // The segment's outline, glowing in its own colour.
        context.save();
        context.shadowColor = rgba(base, 1);
        context.shadowBlur = 8 + 18 * heat;
        context.strokeStyle = rgba(whiten(base, 0.15 + 0.4 * heat), 1);
        context.lineWidth = 1.25;
        context.strokeRect(
          area.left + 0.5,
          area.top + 0.5,
          area.width - 1,
          area.height - 1,
        );
        context.restore();
      }

      // Bloom: the lit pixels blurred twice and added back, then drawn sharp on top.
      context.save();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.globalCompositeOperation = "lighter";
      context.filter = `blur(${4 * ratio}px)`;
      context.globalAlpha = 0.9;
      context.drawImage(glow, 0, 0);
      context.filter = `blur(${12 * ratio}px)`;
      context.globalAlpha = 0.6;
      context.drawImage(glow, 0, 0);
      context.filter = "none";
      context.globalAlpha = 1;
      context.globalCompositeOperation = "source-over";
      context.drawImage(glow, 0, 0);
      context.restore();

      // Halos: one following the scan head, and one over a hovered segment.
      const halo = (x: number, y: number, radius: number, alpha: number) => {
        const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(0, `rgba(255,255,255,${alpha})`);
        gradient.addColorStop(0.45, `rgba(255,255,255,${alpha * 0.25})`);
        gradient.addColorStop(1, "rgba(255,255,255,0)");
        context.save();
        context.globalCompositeOperation = "lighter";
        context.fillStyle = gradient;
        context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        context.restore();
      };
      if (scan < 1 && head > 0) {
        const [x, y] = cell(
          Math.max(0, Math.floor(head) - 1),
          Math.floor(across / 2),
        );
        halo(x, y, Math.max(across * PITCH, 48), 0.6 * fade);
      }
      for (const span of spans.current) {
        if (span.heat <= 0 || span.start >= head) continue;
        const area = bounds(span.start, span.end);
        halo(
          area.left + area.width / 2,
          area.top + area.height / 2,
          Math.max(area.width, area.height) * 0.75,
          0.22 * easeOut(span.heat),
        );
      }

      return moving || (shimmer && !still && onScreen.current);
    };

    const loop = (now: number) => {
      const busy =
        scanFrom.current === null || now - scanFrom.current < SCAN_MS;
      const hovering = spans.current.some(
        (span) => span.heat !== (target.current === span.key ? 1 : 0),
      );
      if (busy || hovering || now - lastShimmer >= SHIMMER_MS) {
        lastShimmer = now;
        if (!draw(now)) {
          frame = 0;
          previousTime = 0;
          return;
        }
      }
      frame = requestAnimationFrame(loop);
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
  }, [size, signature, capacity, vertical, reverse, shimmer]);

  // New numbers scan in again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the signature stands for the segments.
  useEffect(() => {
    scanFrom.current = null;
  }, [signature, capacity]);

  function pointer(event: PointerEvent<HTMLDivElement>) {
    if (!onHighlight || !box.current) return;
    const rect = box.current.getBoundingClientRect();
    const along = Math.floor(
      ((vertical ? rect.height : rect.width) - 2) / PITCH,
    );
    const offset = ((vertical ? rect.height : rect.width) - along * PITCH) / 2;
    const distance = vertical
      ? rect.bottom - event.clientY - offset
      : reverse
        ? rect.right - event.clientX - offset
        : event.clientX - rect.left - offset;
    const index = Math.floor(distance / PITCH);
    const span = spans.current.find((s) => index >= s.start && index < s.end);
    onHighlight(span?.key ?? null);
  }

  return (
    <div
      ref={box}
      role="img"
      aria-label={label}
      className={cn(
        "relative bg-surface-1 shadow-[inset_0_0_0_1px_var(--border)]",
        className,
      )}
      style={style}
      onPointerMove={pointer}
      onPointerLeave={() => onHighlight?.(null)}
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

/** A horizontal bar of segments out of `capacity` (defaults to their total). */
export function PixelBar({
  segments,
  capacity,
  label,
  height = 96,
  highlighted,
  onHighlight,
  className,
}: {
  segments: Segment[];
  capacity?: number;
  label: string;
  height?: number;
  highlighted?: string | null;
  onHighlight?: (key: string | null) => void;
  className?: string;
}) {
  return (
    <Matrix
      segments={segments}
      capacity={capacity}
      label={label}
      highlighted={highlighted}
      onHighlight={onHighlight}
      className={className}
      style={{ height }}
    />
  );
}

/**
 * Two bars from a zero line in the middle, such as owed against held: `left`
 * grows leftward and `right` rightward, both on one scale so the larger side
 * fills its half.
 */
export function PixelBalance({
  left,
  right,
  label,
  leftLabel,
  rightLabel,
  height = 72,
  highlighted,
  onHighlight,
}: {
  left: Segment[];
  right: Segment[];
  label: string;
  leftLabel: string;
  rightLabel: string;
  height?: number;
  highlighted?: string | null;
  onHighlight?: (key: string | null) => void;
}) {
  const total = (segments: Segment[]) =>
    segments.reduce((sum, s) => sum + Math.max(s.value, 0), 0);
  const scale = Math.max(total(left), total(right));

  return (
    <div
      role="img"
      aria-label={label}
      className="relative grid grid-cols-2 gap-1"
    >
      <Matrix
        reverse
        label={leftLabel}
        segments={left}
        capacity={scale}
        highlighted={highlighted}
        onHighlight={onHighlight}
        style={{ height }}
      />
      <Matrix
        label={rightLabel}
        segments={right}
        capacity={scale}
        highlighted={highlighted}
        onHighlight={onHighlight}
        style={{ height }}
      />
      <span
        aria-hidden="true"
        className="-translate-x-1/2 -inset-y-1.5 pointer-events-none absolute left-1/2 w-0.5 bg-foreground/70 shadow-[0_0_10px_1px_oklch(1_0_0/35%)]"
      />
    </div>
  );
}

/** A thin bar in the same style, for progress. Lights up while its row is hovered; `over` turns it to danger. */
export function PixelProgress({
  percent,
  over,
  label,
  lit,
}: {
  percent: number;
  over?: boolean;
  label: string;
  lit?: boolean;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <Matrix
        label={label}
        segments={[
          {
            key: "done",
            label,
            value: percent,
            color: over ? "var(--danger)" : "var(--accent)",
          },
        ]}
        capacity={100}
        highlighted={lit ? "done" : null}
        style={{ height: 26 }}
      />
    </div>
  );
}

/** Vertical columns of segments, one per period, scaled to the tallest. */
export function PixelColumns({
  columns,
  active,
  onSelect,
}: {
  columns: { key: string; label: string; title: string; segments: Segment[] }[];
  active?: string;
  onSelect?: (key: string) => void;
}) {
  const [hovered, setHovered] = useState<{
    column: string;
    segment: string | null;
  } | null>(null);
  const tallest = Math.max(
    ...columns.map((column) =>
      column.segments.reduce((sum, s) => sum + Math.max(s.value, 0), 0),
    ),
    0,
  );

  return (
    <div className="grid auto-cols-fr grid-flow-col gap-2">
      {columns.map((column) => (
        <button
          key={column.key}
          type="button"
          aria-label={column.title}
          aria-pressed={column.key === active}
          onClick={() => onSelect?.(column.key)}
          className="group flex min-w-0 cursor-pointer flex-col"
        >
          <Matrix
            vertical
            label={column.title}
            segments={column.segments}
            capacity={tallest}
            highlighted={
              hovered?.column === column.key ? hovered.segment : null
            }
            onHighlight={(segment) =>
              setHovered(segment ? { column: column.key, segment } : null)
            }
            style={{ height: 168 }}
          />
          <span
            className={cn(
              "pixel-11 mt-2 text-center uppercase group-hover:text-foreground",
              column.key === active ? "text-accent" : "text-faint",
            )}
          >
            {column.label}
          </span>
        </button>
      ))}
    </div>
  );
}

/** The key under a graph: a lit swatch, a name, and its value, in columns. */
export function Legend({
  segments,
  format,
  highlighted,
  onHighlight,
  onSelect,
}: {
  segments: Segment[];
  format: (value: number) => string;
  highlighted?: string | null;
  onHighlight?: (key: string | null) => void;
  onSelect?: (segment: Segment) => void;
}) {
  return (
    <ul className="mt-5 grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
      {segments.map((segment) => (
        <li key={segment.key}>
          <button
            type="button"
            onClick={() => onSelect?.(segment)}
            onPointerEnter={() => onHighlight?.(segment.key)}
            onPointerLeave={() => onHighlight?.(null)}
            onFocus={() => onHighlight?.(segment.key)}
            onBlur={() => onHighlight?.(null)}
            data-lit={highlighted === segment.key || undefined}
            className="legend-row -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 px-2 py-1.5 text-muted-foreground text-sm"
          >
            <span
              className="legend-swatch"
              style={{ "--block": segment.color } as CSSProperties}
            />
            <span className="min-w-0 flex-1 truncate text-left text-foreground">
              {segment.label}
            </span>
            <span className="whitespace-nowrap tabular-nums">
              {format(segment.value)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
