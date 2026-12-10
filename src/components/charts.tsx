import type { ReactNode } from "react";
import { Braille, Grid, MeasuredWidth } from "../charts/canvas";
import { theme, useTheme } from "../theme";
import { asArray, cellWidth, str } from "../util";
import { DataOnly, type TerminalComponent } from "./types";

/* ------------------------------------------------------------------ */
/* Shared helpers                                                       */
/* ------------------------------------------------------------------ */

export function seriesPalette(): string[] {
  return theme().series;
}

/** Mix a hex color toward the dark background, for fills that sit behind lines. */
export function dim(hex: string, amount = 0.35, bg = theme().bg): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const a = p(hex);
  const b = p(bg);
  return "#" + a.map((v, i) => Math.round(b[i] + (v - b[i]) * amount).toString(16).padStart(2, "0")).join("");
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v));
const finite = (v: unknown) => Number.isFinite(num(v));

/** 1234 → 1.2k, 3400000 → 3.4M; keeps small numbers readable. */
export function compact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${+(n / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${+(n / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${+(n / 1e3).toFixed(1)}k`;
  if (Number.isInteger(n)) return String(n);
  return a >= 100 ? n.toFixed(0) : a >= 10 ? n.toFixed(1) : String(+n.toFixed(2));
}

function fit(s: string, w: number): string {
  if (w <= 0) return "";
  if (cellWidth(s) <= w) return s;
  let out = "";
  for (const ch of s) {
    if (cellWidth(out + ch) > w - 1) break;
    out += ch;
  }
  return out + "…";
}

interface Series {
  name: string;
  values: number[];
  color: string;
}

function readSeries(props: Record<string, any>): { labels: string[]; series: Series[] } {
  const palette = seriesPalette();
  const labels = asArray(props.labels).map(str);
  const series = asArray<any>(props.series)
    .filter((s) => s?.props)
    .map((s, i) => ({
      name: str(s.props.category) || `Series ${i + 1}`,
      values: asArray(s.props.values).map((v) => (finite(v) ? num(v) : NaN)),
      color: palette[i % palette.length],
    }));
  return { labels, series };
}

function rowsFor(height: unknown, fallback = 8): number {
  const h = num(height);
  return Number.isFinite(h) && h > 0 ? Math.max(5, Math.min(16, Math.round(h / 30))) : fallback;
}

function Legend({ items }: { items: { name: string; color: string; extra?: string }[] }) {
  const t = useTheme();
  if (items.length < 2 && !items.some((i) => i.extra)) return null;
  return (
    <box flexDirection="row" flexWrap="wrap" gap={2}>
      {items.map((it, i) => (
        <text key={i} fg={t.text}>
          <span fg={it.color}>{"● "}</span>
          {it.name}
          {it.extra ? <span fg={t.muted}>{`  ${it.extra}`}</span> : null}
        </text>
      ))}
    </box>
  );
}

function AxisTitle({ text }: { text?: string }) {
  const t = useTheme();
  return text ? <text fg={t.faint}>{text}</text> : null;
}

/** Nice y range: includes 0 for bars and areas, pads for lines. */
function yRange(values: number[], includeZero: boolean): [number, number] {
  const v = values.filter(Number.isFinite);
  let lo = v.length ? Math.min(...v) : 0;
  let hi = v.length ? Math.max(...v) : 1;
  if (includeZero) {
    lo = Math.min(0, lo);
    hi = Math.max(0, hi);
  } else {
    const pad = (hi - lo || Math.abs(hi) || 1) * 0.08;
    lo -= pad;
    hi += pad;
  }
  if (hi === lo) hi = lo + 1;
  return [lo, hi];
}

/** Left y-axis labels and the bottom x axis, around a plot of plotW × plotH cells. */
function frame(grid: Grid, ox: number, plotW: number, plotH: number, lo: number, hi: number) {
  const t = theme();
  const ticks = [hi, (hi + lo) / 2, lo];
  ticks.forEach((v, i) => {
    const y = Math.round((i * (plotH - 1)) / 2);
    const label = compact(v);
    grid.text(ox - 1 - cellWidth(label), y, label, t.faint);
    grid.set(ox - 1, y, "┤", t.border);
  });
  for (let y = 0; y < plotH; y++) if (!grid.get(ox - 1, y)?.ch.trim()) grid.set(ox - 1, y, "│", t.border);
  grid.set(ox - 1, plotH, "└", t.border);
  for (let x = 0; x < plotW; x++) grid.set(ox + x, plotH, "─", t.border);
}

/** x labels under evenly spaced positions; skips labels that would collide. */
function xLabels(grid: Grid, ox: number, y: number, labels: string[], centerOf: (i: number) => number, slot: number) {
  const t = theme();
  let lastEnd = -1;
  labels.forEach((label, i) => {
    const s = fit(label, Math.max(3, slot));
    const x = Math.round(centerOf(i) - cellWidth(s) / 2);
    const start = Math.max(ox, x);
    if (start <= lastEnd) return;
    lastEnd = grid.text(start, y, s, t.muted);
  });
}

/* ------------------------------------------------------------------ */
/* Vertical bars                                                        */
/* ------------------------------------------------------------------ */

const LOWER = [" ", "▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"];

function BarPlot({ props, width }: { props: Record<string, any>; width: number }) {
  const t = useTheme();
  const { labels, series } = readSeries(props);
  const n = Math.max(labels.length, ...series.map((s) => s.values.length), 0);
  if (!n || !series.length) return null;
  const stacked = props.variant === "stacked";
  const plotH = rowsFor(props.height);
  const totals = Array.from({ length: n }, (_, i) => series.reduce((a, s) => a + Math.max(0, s.values[i] || 0), 0));
  const [lo, hi] = yRange(stacked ? totals : series.flatMap((s) => s.values), true);
  const yw = Math.max(...[hi, lo, (hi + lo) / 2].map((v) => cellWidth(compact(v)))) + 1;
  const plotW = Math.max(n * 2, width - yw);
  const slot = plotW / n;
  const groupW = Math.max(1, Math.floor(slot * 0.7));
  const barW = stacked ? Math.min(groupW, 8) : Math.max(1, Math.min(6, Math.floor(groupW / series.length)));
  const grid = new Grid(yw + plotW, plotH + 2);
  frame(grid, yw, plotW, plotH, lo, hi);
  const eighths = (v: number) => Math.round(((v - lo) / (hi - lo)) * plotH * 8);

  for (let i = 0; i < n; i++) {
    const used = stacked ? barW : barW * series.length;
    const x0 = yw + Math.round(i * slot + (slot - used) / 2);
    if (stacked) {
      // Paint segments bottom-up in eighths; a cell shared by two segments
      // uses the lower block in the lower color over the upper color.
      const units: (string | undefined)[] = [];
      for (const s of series) {
        const h = eighths(Math.max(0, s.values[i] || 0)) - eighths(0);
        for (let k = 0; k < h; k++) units.push(s.color);
      }
      for (let row = 0; row * 8 < units.length; row++) {
        const cell = units.slice(row * 8, row * 8 + 8);
        const lowerColor = cell[0];
        const upperColor = cell.find((c) => c !== lowerColor);
        const lowerCount = upperColor ? cell.indexOf(upperColor) : cell.length;
        const ch = LOWER[lowerCount];
        for (let b = 0; b < barW; b++) grid.set(x0 + b, plotH - 1 - row, ch, lowerColor, upperColor);
      }
    } else {
      series.forEach((s, k) => {
        const v = s.values[i];
        if (!Number.isFinite(v)) return;
        let h = eighths(v) - eighths(0);
        for (let row = 0; h > 0; row++, h -= 8) {
          for (let b = 0; b < barW; b++) grid.set(x0 + k * barW + b, plotH - 1 - row, LOWER[Math.min(8, h)], s.color);
        }
      });
    }
  }
  xLabels(grid, yw, plotH + 1, labels, (i) => yw + i * slot + slot / 2, Math.floor(slot) - 1);
  return (
    <box flexDirection="column">
      <AxisTitle text={str(props.yLabel)} />
      {grid.render()}
      <AxisTitle text={str(props.xLabel)} />
      <Legend items={series} />
    </box>
  );
}

export const BarChart: TerminalComponent = ({ props }) => <MeasuredWidth>{(w) => <BarPlot props={props} width={w} />}</MeasuredWidth>;

/* ------------------------------------------------------------------ */
/* Horizontal bars                                                      */
/* ------------------------------------------------------------------ */

const LEFT = ["", "▏", "▎", "▍", "▌", "▋", "▊", "▉", "█"];

function hbar(units: number): string {
  return "█".repeat(Math.floor(units / 8)) + LEFT[units % 8];
}

function HBarPlot({ props, width }: { props: Record<string, any>; width: number }) {
  const t = useTheme();
  const { labels, series } = readSeries(props);
  const n = Math.max(labels.length, ...series.map((s) => s.values.length), 0);
  if (!n || !series.length) return null;
  const stacked = props.variant === "stacked";
  const totals = Array.from({ length: n }, (_, i) => series.reduce((a, s) => a + Math.max(0, s.values[i] || 0), 0));
  const max = Math.max(...(stacked ? totals : series.flatMap((s) => s.values.filter(Number.isFinite))), 1e-9);
  const labelW = Math.min(18, Math.max(...labels.map(cellWidth), 1));
  const valueW = Math.max(...(stacked ? totals : series.flatMap((s) => s.values)).filter(Number.isFinite).map((v) => cellWidth(compact(v))), 1);
  const barW = Math.max(6, width - labelW - valueW - 3);
  const rows: ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const label = fit(labels[i] ?? "", labelW).padEnd(labelW);
    if (stacked) {
      let used = 0;
      const parts = series.map((s, k) => {
        const u = Math.round((Math.max(0, s.values[i] || 0) / max) * barW * 8);
        used += u;
        return (
          <span key={k} fg={s.color}>
            {hbar(u)}
          </span>
        );
      });
      rows.push(
        <text key={i}>
          <span fg={t.muted}>{label}</span> {parts} <span fg={t.text}>{compact(totals[i])}</span>
        </text>,
      );
    } else {
      series.forEach((s, k) => {
        const v = s.values[i];
        const u = Number.isFinite(v) ? Math.round((Math.max(0, v) / max) * barW * 8) : 0;
        rows.push(
          <text key={`${i}-${k}`}>
            <span fg={t.muted}>{k === 0 ? label : " ".repeat(labelW)}</span> <span fg={s.color}>{hbar(u)}</span>{" "}
            <span fg={t.text}>{Number.isFinite(v) ? compact(v) : "–"}</span>
          </text>,
        );
      });
    }
  }
  return (
    <box flexDirection="column">
      <AxisTitle text={str(props.yLabel)} />
      {rows}
      <AxisTitle text={str(props.xLabel)} />
      <Legend items={series} />
    </box>
  );
}

export const HorizontalBarChart: TerminalComponent = ({ props }) => <MeasuredWidth>{(w) => <HBarPlot props={props} width={w} />}</MeasuredWidth>;

/* ------------------------------------------------------------------ */
/* Lines and areas (braille)                                            */
/* ------------------------------------------------------------------ */

/** Catmull-Rom through the points, sampled, for the "natural" variant. */
function smooth(pts: [number, number][], samples = 8): [number, number][] {
  if (pts.length < 3) return pts;
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < samples; s++) {
      const t = s / samples;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function LinePlot({ props, width }: { props: Record<string, any>; width: number }) {
  const { labels, series } = readSeries(props);
  const n = Math.max(labels.length, ...series.map((s) => s.values.length), 0);
  if (!n || !series.length) return null;
  const plotH = rowsFor(props.height);
  const [lo, hi] = yRange(series.flatMap((s) => s.values), false);
  const yw = Math.max(...[hi, lo, (hi + lo) / 2].map((v) => cellWidth(compact(v)))) + 1;
  const plotW = Math.max(8, width - yw - 1);
  const grid = new Grid(yw + plotW + 1, plotH + 2);
  frame(grid, yw, plotW, plotH, lo, hi);
  const canvas = new Braille(plotW, plotH);
  const X = (i: number) => (n === 1 ? canvas.px / 2 : 1 + (i * (canvas.px - 3)) / (n - 1));
  const Y = (v: number) => canvas.py - 1 - ((v - lo) / (hi - lo)) * (canvas.py - 1);

  // Draw back to front so the first series stays on top.
  [...series].reverse().forEach((s) => {
    let pts: [number, number][] = s.values.map((v, i) => [X(i), Y(v)] as [number, number]).filter(([, y]) => Number.isFinite(y));
    if (props.variant === "step") {
      pts = pts.flatMap((p, i) => (i === 0 ? [p] : [[p[0], pts[i - 1][1]] as [number, number], p]));
    } else if (props.variant === "natural") pts = smooth(pts);
    for (let k = 0; k < pts.length - 1; k++) canvas.line(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], s.color);
    if (pts.length === 1) canvas.dot(pts[0][0], pts[0][1], s.color);
  });
  canvas.paint(grid, yw, 0);
  xLabels(grid, yw, plotH + 1, labels, (i) => yw + X(i) / 2, Math.floor(plotW / Math.max(1, n)) - 1);
  return (
    <box flexDirection="column">
      <AxisTitle text={str(props.yLabel)} />
      {grid.render()}
      <AxisTitle text={str(props.xLabel)} />
      <Legend items={series} />
    </box>
  );
}

function AreaPlot({ props, width }: { props: Record<string, any>; width: number }) {
  const { labels, series } = readSeries(props);
  const n = Math.max(labels.length, ...series.map((s) => s.values.length), 0);
  if (!n || !series.length) return null;
  const plotH = rowsFor(props.height);
  const [lo, hi] = yRange(series.flatMap((s) => s.values), true);
  const yw = Math.max(...[hi, lo, (hi + lo) / 2].map((v) => cellWidth(compact(v)))) + 1;
  const plotW = Math.max(8, width - yw - 1);
  const grid = new Grid(yw + plotW + 1, plotH + 2);
  frame(grid, yw, plotW, plotH, lo, hi);
  const X = (i: number) => (n === 1 ? plotW / 2 : (i * (plotW - 1)) / (n - 1));
  /** Value of a series at a column, following the chosen curve. */
  const at = (vals: number[], col: number) => {
    const f = n === 1 ? 0 : (col / (plotW - 1)) * (n - 1);
    const i = Math.min(n - 2, Math.max(0, Math.floor(f)));
    const a = vals[i] ?? 0;
    const b = vals[i + 1] ?? a;
    if (props.variant === "step") return f - i < 1 ? a : b;
    const t = f - i;
    const tt = props.variant === "natural" ? t * t * (3 - 2 * t) : t;
    return a + (b - a) * tt;
  };
  // Largest series first so smaller ones stay visible in front.
  const order = [...series].sort((a, b) => Math.max(...b.values) - Math.max(...a.values));
  for (const s of order) {
    const vals = s.values.map((v) => (Number.isFinite(v) ? v : 0));
    const color = series.length > 1 ? dim(s.color, 0.75) : s.color;
    for (let col = 0; col < plotW; col++) {
      let h = Math.round(((at(vals, col) - lo) / (hi - lo)) * plotH * 8);
      for (let row = 0; h > 0; row++, h -= 8) grid.set(yw + col, plotH - 1 - row, LOWER[Math.min(8, h)], color);
    }
  }
  xLabels(grid, yw, plotH + 1, labels, (i) => yw + X(i), Math.floor(plotW / Math.max(1, n)) - 1);
  return (
    <box flexDirection="column">
      <AxisTitle text={str(props.yLabel)} />
      {grid.render()}
      <AxisTitle text={str(props.xLabel)} />
      <Legend items={series} />
    </box>
  );
}

export const LineChart: TerminalComponent = ({ props }) => <MeasuredWidth>{(w) => <LinePlot props={props} width={w} />}</MeasuredWidth>;
export const AreaChart: TerminalComponent = ({ props }) => <MeasuredWidth>{(w) => <AreaPlot props={props} width={w} />}</MeasuredWidth>;
export const Series = DataOnly;

/* ------------------------------------------------------------------ */
/* Scatter                                                              */
/* ------------------------------------------------------------------ */

function ScatterPlot({ props, width }: { props: Record<string, any>; width: number }) {
  const t = useTheme();
  const palette = seriesPalette();
  const sets = asArray<any>(props.datasets)
    .filter((d) => d?.props)
    .map((d, i) => ({
      name: str(d.props.name) || `Set ${i + 1}`,
      color: palette[i % palette.length],
      points: asArray<any>(d.props.points)
        .map((p) => (p?.props ? [num(p.props.x), num(p.props.y)] : null))
        .filter((p): p is number[] => !!p && p.every(Number.isFinite)),
    }));
  const all = sets.flatMap((s) => s.points);
  if (!all.length) return null;
  const plotH = 10;
  const [ylo, yhi] = yRange(all.map((p) => p[1]), false);
  const [xlo, xhi] = yRange(all.map((p) => p[0]), false);
  const yw = Math.max(...[yhi, ylo, (yhi + ylo) / 2].map((v) => cellWidth(compact(v)))) + 1;
  const plotW = Math.max(10, width - yw - 1);
  const grid = new Grid(yw + plotW + 1, plotH + 2);
  frame(grid, yw, plotW, plotH, ylo, yhi);
  const canvas = new Braille(plotW, plotH);
  for (const s of sets) {
    for (const [x, y] of s.points) {
      const px = ((x - xlo) / (xhi - xlo)) * (canvas.px - 1);
      const py = canvas.py - 1 - ((y - ylo) / (yhi - ylo)) * (canvas.py - 1);
      canvas.dot(px, py, s.color);
      canvas.dot(px + 1, py, s.color);
      canvas.dot(px, py + 1, s.color);
      canvas.dot(px + 1, py + 1, s.color);
    }
  }
  canvas.paint(grid, yw, 0);
  const lx = compact(xlo);
  const rx = compact(xhi);
  grid.text(yw, plotH + 1, lx, t.faint);
  grid.text(yw + plotW - cellWidth(rx), plotH + 1, rx, t.faint);
  return (
    <box flexDirection="column">
      <AxisTitle text={str(props.yLabel)} />
      {grid.render()}
      <AxisTitle text={str(props.xLabel)} />
      <Legend items={sets} />
    </box>
  );
}

export const ScatterChart: TerminalComponent = ({ props }) => <MeasuredWidth>{(w) => <ScatterPlot props={props} width={w} />}</MeasuredWidth>;
export const ScatterSeries = DataOnly;
export const Point = DataOnly;

/* ------------------------------------------------------------------ */
/* Pie / donut (braille disc)                                           */
/* ------------------------------------------------------------------ */

function slices(props: Record<string, any>) {
  const palette = seriesPalette();
  const labels = asArray(props.labels).map(str);
  const values = asArray(props.values).map(num);
  const items = labels
    .map((name, i) => ({ name, value: Number.isFinite(values[i]) ? Math.max(0, values[i]) : 0, color: palette[i % palette.length] }))
    .filter((s) => s.value > 0);
  const total = items.reduce((a, s) => a + s.value, 0);
  return { items, total };
}

const pct = (v: number, total: number) => `${Math.round((v / total) * 100)}%`;

export const PieChart: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const { items, total } = slices(props);
  if (!items.length) return null;
  const semi = props.appearance === "semiCircular";
  const donut = props.variant === "donut";
  // Each cell shows two stacked pixels with "▀": fg paints the top, bg the bottom.
  // Cells are about twice as tall as wide, so pixels come out square.
  const rows = semi ? 5 : 9;
  const cols = semi ? rows * 4 : rows * 2;
  const pw = cols;
  const ph = rows * 2;
  const cx = pw / 2;
  const cy = semi ? ph : ph / 2;
  const R = Math.min(cx, semi ? ph : ph / 2) - 0.25;
  const inner = donut ? R * 0.58 : -1;
  const edges: number[] = [];
  let acc = 0;
  for (const s of items) edges.push((acc += s.value / total));
  const colorAt = (x: number, y: number): string | undefined => {
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    const r = Math.hypot(dx, dy);
    if (r > R || r < inner || (semi && dy > 0)) return undefined;
    const f = semi
      ? (Math.atan2(dy, dx) + Math.PI) / Math.PI
      : ((Math.atan2(dx, -dy) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI);
    const k = edges.findIndex((e) => f <= e);
    return items[k < 0 ? items.length - 1 : k].color;
  };
  const grid = new Grid(cols, rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const top = colorAt(x, y * 2);
      const bottom = colorAt(x, y * 2 + 1);
      if (top && bottom) grid.set(x, y, "▀", top, bottom);
      else if (top) grid.set(x, y, "▀", top);
      else if (bottom) grid.set(x, y, "▄", bottom);
    }
  }
  const nameW = Math.max(...items.map((x) => cellWidth(x.name)));
  return (
    <box flexDirection="row" gap={3} alignItems="center">
      {grid.render()}
      <box flexDirection="column" flexShrink={0}>
        {items.map((s, i) => (
          <text key={i} fg={t.text}>
            <span fg={s.color}>{"■ "}</span>
            {s.name.padEnd(nameW)}
            <span fg={t.text}>{`  ${pct(s.value, total).padStart(4)}`}</span>
            <span fg={t.muted}>{`  ${compact(s.value)}`}</span>
          </text>
        ))}
      </box>
    </box>
  );
};
export const Slice = DataOnly;

/* ------------------------------------------------------------------ */
/* Radial and single stacked bar                                        */
/* ------------------------------------------------------------------ */

export const RadialChart: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const { items } = slices(props);
  if (!items.length) return null;
  const max = Math.max(...items.map((s) => s.value));
  const labelW = Math.min(18, Math.max(...items.map((s) => cellWidth(s.name))));
  return (
    <MeasuredWidth>
      {(w) => {
        const barW = Math.max(6, w - labelW - 10);
        return (
          <box flexDirection="column">
            {items.map((s, i) => {
              const filled = Math.round((s.value / max) * barW);
              return (
                <text key={i}>
                  <span fg={t.muted}>{fit(s.name, labelW).padEnd(labelW)}</span>{" "}
                  <span fg={s.color}>{"━".repeat(filled)}</span>
                  <span fg={t.border}>{"─".repeat(barW - filled)}</span> <span fg={t.text}>{compact(s.value)}</span>
                </text>
              );
            })}
          </box>
        );
      }}
    </MeasuredWidth>
  );
};

export const SingleStackedBarChart: TerminalComponent = ({ props }) => {
  const { items, total } = slices(props);
  if (!items.length) return null;
  return (
    <MeasuredWidth>
      {(w) => {
        let used = 0;
        const parts = items.map((s, i) => {
          const end = i === items.length - 1 ? w * 8 : Math.round(((used + s.value) / total) * w * 8);
          const start = Math.round((used / total) * w * 8);
          used += s.value;
          return { ...s, cells: Math.max(1, Math.round((end - start) / 8)) };
        });
        return (
          <box flexDirection="column" gap={0}>
            <text>
              {parts.map((p, i) => (
                <span key={i} fg={p.color}>
                  {"█".repeat(p.cells)}
                </span>
              ))}
            </text>
            <Legend items={items.map((s) => ({ ...s, extra: pct(s.value, total) }))} />
          </box>
        );
      }}
    </MeasuredWidth>
  );
};

/* ------------------------------------------------------------------ */
/* Radar (braille web)                                                  */
/* ------------------------------------------------------------------ */

export const RadarChart: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const { labels, series } = readSeries(props);
  const n = labels.length;
  if (n < 3 || !series.length) return null;
  const max = Math.max(...series.flatMap((s) => s.values.filter(Number.isFinite)), 1e-9);
  const labelW = Math.min(14, Math.max(...labels.map(cellWidth)));
  const rows = 11;
  const plotCols = rows * 2;
  const grid = new Grid(plotCols + 2 * (labelW + 1), rows + 2);
  const ox = labelW + 1;
  const c = new Braille(plotCols, rows);
  const cx = c.px / 2;
  const cy = c.py / 2;
  const R = Math.min(cx, cy) - 1;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const at = (i: number, r: number): [number, number] => [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r];
  // Web: outer ring and spokes in the border color.
  for (let i = 0; i < n; i++) {
    const [x0, y0] = at(i, R);
    const [x1, y1] = at((i + 1) % n, R);
    c.line(x0, y0, x1, y1, t.border);
    c.line(cx, cy, x0, y0, t.border);
  }
  series.forEach((s) => {
    const pts = labels.map((_, i) => at(i, (Math.max(0, s.values[i] || 0) / max) * R));
    pts.forEach((p, i) => c.line(p[0], p[1], pts[(i + 1) % n][0], pts[(i + 1) % n][1], s.color));
  });
  c.paint(grid, ox, 1);
  // Labels just outside each spoke tip.
  labels.forEach((label, i) => {
    const [x, y] = at(i, R + 2);
    const col = ox + Math.round(x / 2);
    const row = 1 + Math.round(y / 4);
    const s = fit(label, labelW);
    const left = Math.cos(angle(i)) < -0.2 ? col - cellWidth(s) : Math.cos(angle(i)) > 0.2 ? col + 1 : col - Math.floor(cellWidth(s) / 2);
    grid.text(Math.max(0, left), Math.max(0, Math.min(rows + 1, row)), s, t.muted);
  });
  return (
    <box flexDirection="column">
      {grid.render()}
      <Legend items={series} />
    </box>
  );
};
