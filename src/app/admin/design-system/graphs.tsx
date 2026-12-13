"use client";

import { paletteColor, warmColor } from "@hackr/design/graph/led";
import { type AreaSeries, PixelArea } from "@hackr/design/graph/pixel-area";
import {
  Legend,
  PixelBalance,
  PixelBar,
  PixelColumns,
  PixelProgress,
  type Segment,
} from "@hackr/design/graph/pixel-bar";
import { useState } from "react";

const count = (value: number) => value.toLocaleString("en-CA");

const languages: Segment[] = [
  { key: "ts", label: "TypeScript", value: 4200, color: paletteColor(0) },
  { key: "nix", label: "Nix", value: 1900, color: paletteColor(1) },
  { key: "rust", label: "Rust", value: 1300, color: paletteColor(2) },
  { key: "css", label: "CSS", value: 800, color: paletteColor(3) },
  { key: "shell", label: "Shell", value: 350, color: paletteColor(4) },
];

/** A bar of segments with its legend; hovering either lights the other. */
export function BarSpecimen() {
  const [lit, setLit] = useState<string | null>(null);
  return (
    <div>
      <PixelBar
        segments={languages}
        label="Lines of code by language"
        highlighted={lit}
        onHighlight={setLit}
      />
      <Legend
        segments={languages}
        format={count}
        highlighted={lit}
        onHighlight={setLit}
      />
    </div>
  );
}

const added: Segment[] = [
  { key: "added-ts", label: "Added", value: 820, color: paletteColor(1) },
];
const removed: Segment[] = [
  { key: "removed-old", label: "Old code", value: 540, color: warmColor(0) },
  { key: "removed-tests", label: "Old tests", value: 160, color: warmColor(1) },
];

export function BalanceSpecimen() {
  const [lit, setLit] = useState<string | null>(null);
  return (
    <PixelBalance
      left={removed}
      right={added}
      leftLabel="Removed"
      rightLabel="Added"
      label="Lines removed against lines added"
      highlighted={lit}
      onHighlight={setLit}
    />
  );
}

const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function ColumnsSpecimen() {
  const [active, setActive] = useState("Dec");
  return (
    <PixelColumns
      active={active}
      onSelect={setActive}
      columns={months.map((month, index) => ({
        key: month,
        label: month,
        title: `${month}: commits by project`,
        segments: [
          {
            key: "site",
            label: "Site",
            value: 20 + ((index * 37) % 45),
            color: paletteColor(0),
          },
          {
            key: "tools",
            label: "Tools",
            value: 10 + ((index * 23) % 30),
            color: paletteColor(1),
          },
        ],
      }))}
    />
  );
}

export function ProgressSpecimen() {
  return (
    <div className="grid gap-3">
      <PixelProgress percent={62} label="62% done" />
      <PixelProgress percent={100} over label="Over the limit" />
    </div>
  );
}

const DAYS = 120;
const days = Array.from({ length: DAYS }, (_, i) =>
  new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
);
/** A steady wave per series, so the specimen looks the same on every load. */
const wave = (base: number, swing: number, period: number, phase: number) =>
  days.map((_, i) =>
    Math.round(base + swing * Math.sin((i / period) * Math.PI * 2 + phase)),
  );
const areaSeries: AreaSeries[] = [
  {
    key: "stars",
    label: "Stars",
    color: paletteColor(0),
    values: wave(900, 120, 60, 0),
  },
  {
    key: "forks",
    label: "Forks",
    color: paletteColor(1),
    values: wave(320, 80, 35, 1),
  },
  {
    key: "issues",
    label: "Open issues",
    color: warmColor(0),
    values: wave(-140, 60, 25, 2),
  },
];

/** A stacked area: positive series stack up from zero, negative ones down. */
export function AreaSpecimen() {
  const [lit, setLit] = useState<string | null>(null);
  const today = areaSeries.map((series) => ({
    key: series.key,
    label: series.label,
    color: series.color,
    value: series.values.at(-1) ?? 0,
  }));
  return (
    <div>
      <PixelArea
        days={days}
        series={areaSeries}
        format={count}
        label="Stars, forks and open issues over 120 days"
        highlighted={lit}
        onHighlight={setLit}
      />
      <Legend
        segments={today}
        format={count}
        highlighted={lit}
        onHighlight={setLit}
      />
    </div>
  );
}
