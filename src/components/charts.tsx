"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { SegmentedControl } from "@/components/ui";
import {
  chartSummary,
  chartTotal,
  interpolateValue,
  wardrobeByBrand,
  wardrobeByFill,
  wearsOverTime,
  wearsPerBottle,
  wearsPerMonth,
  type ChartSlice,
} from "@/lib/chart-data";
import { usePrefersReducedMotion } from "@/lib/motion";
import type { Fragrance, WearLog } from "@/lib/schemas";

const appearMs = 750;
const updateMs = 700;
const tones = ["chart-tone-1", "chart-tone-2", "chart-tone-3", "chart-tone-4", "chart-tone-5", "chart-tone-6"];

function sliceSignature(slices: ChartSlice[]) {
  return slices.map((slice) => `${slice.key}:${slice.value}`).join("|");
}

function useAnimatedSlices(slices: ChartSlice[], duration: number) {
  const reduced = usePrefersReducedMotion();
  const signature = sliceSignature(slices);
  const slicesRef = useRef(slices);
  const [values, setValues] = useState(() => new Map<string, number>());
  const current = useRef(values);
  const frame = useRef(0);
  const appeared = useRef(false);

  useEffect(() => {
    slicesRef.current = slices;
  }, [slices]);

  useEffect(() => {
    current.current = values;
  }, [values]);

  useEffect(() => {
    const nextSlices = slicesRef.current;
    if (reduced) {
      appeared.current = true;
      return;
    }
    const from = new Map(nextSlices.map((slice) => [slice.key, appeared.current ? current.current.get(slice.key) ?? 0 : 0]));
    const start = performance.now();
    const span = appeared.current ? updateMs : duration;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / span);
      const next = new Map(nextSlices.map((slice) => [
        slice.key,
        interpolateValue(from.get(slice.key) ?? 0, slice.value, progress),
      ]));
      current.current = next;
      setValues(next);
      if (progress < 1) frame.current = requestAnimationFrame(tick);
      else appeared.current = true;
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [signature, reduced, duration]);

  return slices.map((slice) => ({
    ...slice,
    shown: reduced ? slice.value : values.get(slice.key) ?? 0,
  }));
}

function useSweep(signature: string) {
  const reduced = usePrefersReducedMotion();
  const [progress, setProgress] = useState(0);
  const [appeared, setAppeared] = useState(false);
  const frame = useRef(0);

  useEffect(() => {
    if (reduced || appeared) return;
    const start = performance.now();
    const tick = (now: number) => {
      const next = Math.min(1, (now - start) / appearMs);
      setProgress(next);
      if (next < 1) frame.current = requestAnimationFrame(tick);
      else setAppeared(true);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [signature, reduced, appeared]);

  return reduced || appeared ? 1 : progress;
}

function ChartTable({ title, slices, unit }: { title: string; slices: ChartSlice[]; unit: string }) {
  return (
    <table className="sr-only">
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">Label</th>
          <th scope="col">{unit}</th>
        </tr>
      </thead>
      <tbody>
        {slices.map((slice) => (
          <tr key={slice.key}>
            <th scope="row">{slice.label}</th>
            <td>{slice.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ChartCard({
  title,
  summary,
  slices,
  unit,
  action,
  children,
}: {
  title: string;
  summary: string;
  slices: ChartSlice[];
  unit: string;
  action?: ReactNode;
  children: React.ReactNode;
}) {
  const heading = useId();
  return (
    <section className="surface chart-card rounded-3xl p-5" aria-labelledby={heading}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id={heading} className="text-xl font-semibold tracking-tight">{title}</h2>
        {action}
      </div>
      <div role="img" aria-label={summary}>{children}</div>
      <ChartTable title={title} slices={slices} unit={unit} />
    </section>
  );
}

export function BarChart({ slices, label }: { slices: ChartSlice[]; label: string }) {
  const animated = useAnimatedSlices(slices, appearMs);
  const max = Math.max(1, ...slices.map((slice) => slice.value), ...animated.map((slice) => slice.shown));
  return (
    <div className="chart-bars" aria-hidden="true">
      {animated.map((slice, index) => (
        <div key={slice.key} className="chart-bar">
          <span className="chart-bar-value">{Math.round(slice.shown)}</span>
          <span className="chart-bar-track">
            <span
              className={`chart-bar-fill ${tones[index % tones.length]}`}
              style={{ height: `${(slice.shown / max) * 100}%` }}
            />
          </span>
          <span className="chart-bar-label">{slice.label}</span>
        </div>
      ))}
      {!animated.length && <p className="text-sm text-secondary">{label}</p>}
    </div>
  );
}

export function LineChart({ slices }: { slices: ChartSlice[] }) {
  const animated = useAnimatedSlices(slices, appearMs);
  const width = 320;
  const height = 160;
  const pad = { top: 16, right: 12, bottom: 28, left: 28 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...slices.map((slice) => slice.value), ...animated.map((slice) => slice.shown));
  const points = animated.map((slice, index) => {
    const x = pad.left + (animated.length <= 1 ? innerW / 2 : (index / (animated.length - 1)) * innerW);
    const y = pad.top + innerH - (slice.shown / max) * innerH;
    return { ...slice, x, y };
  });
  const path = points.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
  const length = points.reduce((sum, point, index) => {
    if (!index) return 0;
    const prev = points[index - 1];
    return sum + Math.hypot(point.x - prev.x, point.y - prev.y);
  }, 0);
  const reduced = usePrefersReducedMotion();
  const draw = useSweep(slices.map((slice) => `${slice.key}:${slice.value}`).join("|"));

  return (
    <svg className="chart-line" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <line className="chart-axis" x1={pad.left} y1={pad.top} x2={pad.left} y2={pad.top + innerH} />
      <line className="chart-axis" x1={pad.left} y1={pad.top + innerH} x2={pad.left + innerW} y2={pad.top + innerH} />
      {path && (
        <path
          className="chart-line-path"
          d={path}
          fill="none"
          strokeDasharray={length || 1}
          strokeDashoffset={(length || 1) * (1 - (reduced ? 1 : draw))}
        />
      )}
      {points.map((point) => (
        <circle key={point.key} className="chart-line-dot" cx={point.x} cy={point.y} r="3.5" />
      ))}
      {points.filter((_, index) => index === 0 || index === points.length - 1 || points.length <= 6).map((point) => (
        <text key={`${point.key}-label`} className="chart-line-label" x={point.x} y={height - 8} textAnchor="middle">
          {point.label}
        </text>
      ))}
    </svg>
  );
}

export function DonutChart({ slices }: { slices: ChartSlice[] }) {
  const animated = useAnimatedSlices(slices, appearMs);
  const sweep = useSweep(slices.map((slice) => `${slice.key}:${slice.value}`).join("|"));
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const revealed = circumference * sweep;
  const shownTotal = Math.max(animated.reduce((sum, item) => sum + item.shown, 0), 0.0001);
  const arcs = animated.map((slice, index) => {
    const start = animated.slice(0, index).reduce((sum, item) => sum + item.shown, 0) / shownTotal * circumference;
    const portion = slice.shown / shownTotal;
    const dash = Math.max(0, Math.min(portion * circumference, revealed - start));
    return { slice, index, start, dash };
  });
  return (
    <div className="chart-donut" aria-hidden="true">
      <svg viewBox="0 0 140 140">
        <circle className="chart-donut-track" cx="70" cy="70" r={radius} />
        {arcs.map(({ slice, index, start, dash }) => dash > 0 ? (
          <circle
            key={slice.key}
            className={`chart-donut-slice ${tones[index % tones.length]}`}
            cx="70"
            cy="70"
            r={radius}
            strokeDasharray={`${Math.min(circumference, dash + 0.8)} ${Math.max(0, circumference - dash - 0.8)}`}
            strokeDashoffset={-start}
          />
        ) : null)}
        <text className="chart-donut-total" x="70" y="66" textAnchor="middle">{Math.round(animated.reduce((sum, slice) => sum + slice.shown, 0) || chartTotal(slices))}</text>
        <text className="chart-donut-caption" x="70" y="84" textAnchor="middle">bottles</text>
      </svg>
      <ul className="chart-legend">
        {slices.map((slice, index) => (
          <li key={slice.key}>
            <span className={`chart-swatch ${tones[index % tones.length]}`} />
            <span>{slice.label}</span>
            <span className="chart-legend-value">{slice.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function WearCharts({ logs, bottles }: { logs: WearLog[]; bottles: Fragrance[] }) {
  const [barMode, setBarMode] = useState<"bottle" | "month">("bottle");
  const bars = barMode === "bottle" ? wearsPerBottle(logs, bottles) : wearsPerMonth(logs);
  const line = wearsOverTime(logs);
  const barTitle = barMode === "bottle" ? "Wears per bottle" : "Wears per month";
  if (!logs.length) return null;
  return (
    <div className="chart-stack">
      <ChartCard
        title="Wears over time"
        summary={chartSummary("Wears over time", line, "wears")}
        slices={line}
        unit="wears"
      >
        <LineChart slices={line} />
      </ChartCard>
      <ChartCard
        title={barTitle}
        summary={chartSummary(barTitle, bars, "wears")}
        slices={bars}
        unit="wears"
        action={
          <SegmentedControl
            label="Bar chart grouping"
            className="chart-toggle"
            options={[{ value: "bottle", label: "Bottle" }, { value: "month", label: "Month" }]}
            value={barMode}
            onChange={setBarMode}
          />
        }
      >
        <BarChart slices={bars} label="No wears in this view." />
      </ChartCard>
    </div>
  );
}

export function WardrobeChart({ bottles }: { bottles: Fragrance[] }) {
  const [mode, setMode] = useState<"brand" | "fill">("brand");
  const slices = mode === "brand" ? wardrobeByBrand(bottles) : wardrobeByFill(bottles);
  const title = mode === "brand" ? "Wardrobe by brand" : "Wardrobe by fill level";
  if (!bottles.length) return null;
  return (
    <ChartCard
      title={title}
      summary={chartSummary(title, slices, "bottles")}
      slices={slices}
      unit="bottles"
      action={
        <SegmentedControl
          label="Donut grouping"
          className="chart-toggle"
          options={[{ value: "brand", label: "Brand" }, { value: "fill", label: "Fill" }]}
          value={mode}
          onChange={setMode}
        />
      }
    >
      <DonutChart slices={slices} />
    </ChartCard>
  );
}
