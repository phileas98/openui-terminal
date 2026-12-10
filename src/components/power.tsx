import { useEffect, useRef, useState, type ReactNode } from "react";
import { z } from "zod";
import { defineComponent, useFormName, useIsQueryLoading, useIsStreaming, useStateField, useTriggerAction } from "@openuidev/react-lang";
import { Grid, MeasuredWidth } from "../charts/canvas";
import { VideoPlayer } from "../video";
import { useFocusable } from "../focus";
import { theme, useTheme } from "../theme";
import { asArray, cellWidth, str } from "../util";
import { dim } from "./charts";
import { withItemContext } from "./rich";

/* ================================================================== */
/* Flowchart: layered layout + orthogonal edges on a character grid     */
/* ================================================================== */

interface FNode {
  id: string;
  label: string;
  kind: "step" | "start" | "end" | "decision" | "data";
}
interface FEdge {
  from: string;
  to: string;
  label?: string;
}

const U = 1, R = 2, D = 4, L = 8;
const JOIN: Record<number, string> = {
  [U]: "│", [D]: "│", [U | D]: "│", [L]: "─", [R]: "─", [L | R]: "─",
  [D | R]: "┌", [D | L]: "┐", [U | R]: "└", [U | L]: "┘",
  [U | D | R]: "├", [U | D | L]: "┤", [D | L | R]: "┬", [U | L | R]: "┴", [U | D | L | R]: "┼",
};

function wrap(text: string, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (!line) line = w;
    else if (cellWidth(line + " " + w) <= max) line += " " + w;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

export interface FlowLayout {
  grid: Grid;
  boxes: Map<string, { x: number; y: number; w: number; h: number }>;
}

/** Lay out a flowchart top-down. Pure: no React, so it can be tested on its own. */
export function layoutFlow(nodes: FNode[], edges: FEdge[]): FlowLayout {
  const t = theme();
  const ids = nodes.map((n) => n.id);
  const has = new Set(ids);
  const valid = edges.filter((e) => has.has(e.from) && has.has(e.to) && e.from !== e.to);

  // 1. Back edges: found by DFS, drawn around the right side so the rest stays a DAG.
  const out = new Map(ids.map((id) => [id, [] as string[]]));
  valid.forEach((e) => out.get(e.from)!.push(e.to));
  const state = new Map<string, number>();
  const back = new Set<FEdge>();
  const dfs = (id: string) => {
    state.set(id, 1);
    for (const e of valid.filter((x) => x.from === id)) {
      const s = state.get(e.to);
      if (s === 1) back.add(e);
      else if (!s) dfs(e.to);
    }
    state.set(id, 2);
  };
  ids.forEach((id) => !state.get(id) && dfs(id));
  const forward = valid.filter((e) => !back.has(e));

  // 2. Ranks: longest path from the sources.
  const rank = new Map(ids.map((id) => [id, 0]));
  for (let pass = 0; pass < ids.length; pass++) {
    let changed = false;
    for (const e of forward) {
      const r = rank.get(e.from)! + 1;
      if (r > rank.get(e.to)!) {
        rank.set(e.to, r);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const layers: string[][] = [];
  ids.forEach((id) => (layers[rank.get(id)!] ??= []).push(id));

  // 3. Order inside layers by the mean position of their parents (two sweeps).
  for (let sweep = 0; sweep < 2; sweep++) {
    for (let r = 1; r < layers.length; r++) {
      const prev = layers[r - 1];
      const score = (id: string) => {
        const ps = forward.filter((e) => e.to === id).map((e) => prev.indexOf(e.from)).filter((i) => i >= 0);
        return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : layers[r].indexOf(id);
      };
      layers[r] = [...layers[r]].sort((a, b) => score(a) - score(b));
    }
  }
  // Targets of loops go last in their layer, so the loop arrives from a free right side.
  const loopTargets = new Set([...back].map((e) => e.to));
  layers.forEach((l, r) => (layers[r] = [...l.filter((id) => !loopTargets.has(id)), ...l.filter((id) => loopTargets.has(id))]));

  // 4. Box sizes and positions.
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const size = new Map(
    ids.map((id) => {
      const lines = wrap(byId.get(id)!.label, 22);
      return [id, { lines, w: Math.max(...lines.map(cellWidth)) + 4, h: lines.length + 2 }];
    }),
  );
  const GAPX = 4;
  const labelled = forward.some((e) => e.label);
  const GAPY = labelled ? 4 : 3;
  const layerW = layers.map((l) => l.reduce((a, id) => a + size.get(id)!.w, 0) + GAPX * (l.length - 1));
  const coreW = Math.max(...layerW, 1);
  const boxes = new Map<string, { x: number; y: number; w: number; h: number }>();
  let y = 0;
  layers.forEach((l, r) => {
    let x = Math.floor((coreW - layerW[r]) / 2);
    const lh = Math.max(...l.map((id) => size.get(id)!.h));
    l.forEach((id) => {
      const s = size.get(id)!;
      boxes.set(id, { x, y: y + Math.floor((lh - s.h) / 2), w: s.w, h: s.h });
      x += s.w + GAPX;
    });
    y += lh + GAPY;
  });
  const height = y - GAPY;
  const loopLabel = Math.max(0, ...[...back].map((e) => cellWidth(e.label ?? "")));
  const width = coreW + (back.size ? 3 + back.size * 2 + loopLabel : 0);
  const grid = new Grid(width, Math.max(1, height));
  const bits = new Uint8Array(width * height);
  const link = (x0: number, y0: number, x1: number, y1: number) => {
    // One straight segment, cell by cell, recording connection directions.
    const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
    let x = x0, yy = y0;
    while (x !== x1 || yy !== y1) {
      const nx = x + dx, ny = yy + dy;
      const a = yy * width + x, b = ny * width + nx;
      if (dx) { bits[a] |= dx > 0 ? R : L; bits[b] |= dx > 0 ? L : R; }
      else { bits[a] |= dy > 0 ? D : U; bits[b] |= dy > 0 ? U : D; }
      x = nx; yy = ny;
    }
  };
  const heads: { x: number; y: number; ch: string }[] = [];
  const labels: { x: number; y: number; text: string }[] = [];

  for (const e of forward) {
    const a = boxes.get(e.from)!, b = boxes.get(e.to)!;
    const sx = a.x + Math.floor(a.w / 2), sy = a.y + a.h; // just below the source
    const tx = b.x + Math.floor(b.w / 2), ty = b.y - 1; // just above the target
    const mid = b.y - (labelled ? 3 : 2);
    link(sx, sy, sx, Math.max(sy, mid));
    link(sx, Math.max(sy, mid), tx, Math.max(sy, mid));
    link(tx, Math.max(sy, mid), tx, ty);
    heads.push({ x: tx, y: ty, ch: "▼" });
    if (e.label) labels.push({ x: tx + 2, y: ty - 1, text: e.label });
  }
  [...back].forEach((e, k) => {
    const a = boxes.get(e.from)!, b = boxes.get(e.to)!;
    const lane = coreW + 2 + k * 2;
    const ay = a.y + Math.floor(a.h / 2), by = b.y + Math.floor(b.h / 2);
    link(a.x + a.w, ay, lane, ay);
    link(lane, ay, lane, by);
    link(lane, by, b.x + b.w, by);
    heads.push({ x: b.x + b.w, y: by, ch: "◀" });
    if (e.label) labels.push({ x: coreW + 3 + back.size * 2, y: Math.floor((ay + by) / 2), text: e.label });
  });

  for (let i = 0; i < bits.length; i++) if (bits[i]) grid.set(i % width, Math.floor(i / width), JOIN[bits[i]] ?? "┼", t.muted);
  for (const h of heads) grid.set(h.x, h.y, h.ch, t.accent);
  for (const l of labels) grid.text(l.x, l.y, l.text, t.faint);

  // 5. Boxes last, on top of any edge that passes under them.
  const STYLE: Record<FNode["kind"], { c: string[]; color: string }> = {
    step: { c: ["┌", "┐", "└", "┘", "─", "│"], color: t.border },
    start: { c: ["╭", "╮", "╰", "╯", "─", "│"], color: t.success },
    end: { c: ["╭", "╮", "╰", "╯", "─", "│"], color: t.danger },
    decision: { c: ["┏", "┓", "┗", "┛", "━", "┃"], color: t.accent },
    data: { c: ["╔", "╗", "╚", "╝", "═", "║"], color: t.info },
  };
  for (const id of ids) {
    const bx = boxes.get(id)!;
    const n = byId.get(id)!;
    const { c, color } = STYLE[n.kind] ?? STYLE.step;
    for (let yy = bx.y; yy < bx.y + bx.h; yy++) for (let xx = bx.x; xx < bx.x + bx.w; xx++) grid.set(xx, yy, " ");
    grid.set(bx.x, bx.y, c[0], color);
    grid.set(bx.x + bx.w - 1, bx.y, c[1], color);
    grid.set(bx.x, bx.y + bx.h - 1, c[2], color);
    grid.set(bx.x + bx.w - 1, bx.y + bx.h - 1, c[3], color);
    for (let xx = bx.x + 1; xx < bx.x + bx.w - 1; xx++) {
      grid.set(xx, bx.y, c[4], color);
      grid.set(xx, bx.y + bx.h - 1, c[4], color);
    }
    size.get(id)!.lines.forEach((line, i) => {
      grid.set(bx.x, bx.y + 1 + i, c[5], color);
      grid.set(bx.x + bx.w - 1, bx.y + 1 + i, c[5], color);
      const pad = Math.floor((bx.w - 2 - cellWidth(line)) / 2);
      grid.text(bx.x + 1 + pad, bx.y + 1 + i, line, n.kind === "step" ? t.text : color, n.kind !== "step");
    });
  }
  return { grid, boxes };
}

export const Flowchart = defineComponent({
  name: "Flowchart",
  description:
    "Diagram of boxes and arrows, laid out automatically top to bottom: processes, architectures, pipelines, user flows, decision trees. kind: step (default) | start | end | decision | data. Loops back to an earlier node are drawn on the right.",
  props: z.object({
    nodes: z.array(z.object({ id: z.string(), label: z.string(), kind: z.enum(["step", "start", "end", "decision", "data"]).optional() })),
    edges: z.array(z.object({ from: z.string(), to: z.string(), label: z.string().optional() })),
    title: z.string().optional(),
  }),
  component: ({ props }) => {
    const t = useTheme();
    const nodes: FNode[] = asArray<any>(props.nodes)
      .filter((n) => n && n.id != null)
      .map((n) => ({ id: str(n.id), label: str(n.label) || str(n.id), kind: n.kind ?? "step" }));
    const edges: FEdge[] = asArray<any>(props.edges).filter((e) => e?.from != null && e?.to != null).map((e) => ({ from: str(e.from), to: str(e.to), label: str(e.label) || undefined }));
    if (!nodes.length) return null;
    const { grid } = layoutFlow(nodes, edges);
    return (
      <box flexDirection="column" flexShrink={0}>
        {props.title ? (
          <text fg={t.text}>
            <b>{str(props.title)}</b>
          </text>
        ) : null}
        {grid.render()}
      </box>
    );
  },
});

/* ================================================================== */
/* FuzzyPicker: search as you type through a long list                 */
/* ================================================================== */

/** Subsequence match; consecutive letters and word starts score higher. Returns matched indexes. */
export function fuzzy(query: string, text: string): { score: number; hits: number[] } | null {
  if (!query) return { score: 0, hits: [] };
  const q = query.toLowerCase();
  const s = text.toLowerCase();
  const hits: number[] = [];
  let score = 0;
  let qi = 0;
  for (let i = 0; i < s.length && qi < q.length; i++) {
    if (s[i] !== q[qi]) continue;
    const prev = hits[hits.length - 1];
    score += 1;
    if (prev === i - 1) score += 4;
    if (i === 0 || /[\s/_\-.:]/.test(s[i - 1])) score += 3;
    hits.push(i);
    qi++;
  }
  if (qi < q.length) return null;
  return { score: score - (s.length - q.length) * 0.01, hits };
}

interface PickItem {
  value: string;
  label: string;
  detail?: string;
}

export const FuzzyPicker = defineComponent({
  name: "FuzzyPicker",
  description:
    "Search-as-you-type picker over a long list (files, commits, contacts, products, commands): the user types a few letters, moves with ↑ ↓ and picks with Enter. items are strings or {value, label, detail}. action fires on pick with the item; with name the pick is also stored as a form field.",
  props: z.object({
    items: z.array(z.union([z.string(), z.object({ value: z.string(), label: z.string(), detail: z.string().optional() })])),
    placeholder: z.string().optional(),
    name: z.string().optional(),
    action: z.any().optional(),
  }),
  component: ({ props }) => {
    const t = useTheme();
    const trigger = useTriggerAction();
    const formName = useFormName();
    const streaming = useIsStreaming();
    const field = useStateField<string>(str(props.name) || "__fuzzy", undefined);
    const items: PickItem[] = asArray<any>(props.items)
      .map((i) => (typeof i === "string" ? { value: i, label: i } : i && { value: str(i.value), label: str(i.label) || str(i.value), detail: str(i.detail) || undefined }))
      .filter(Boolean);
    const [query, setQuery] = useState("");
    const live = useRef(query);
    const [cursor, setCursor] = useState(0);
    const [picked, setPicked] = useState<string | null>(null);
    const matches = items
      .map((it) => ({ it, m: fuzzy(query, `${it.label} ${it.detail ?? ""}`) }))
      .filter((x) => x.m)
      .sort((a, b) => b.m!.score - a.m!.score);
    const SIZE = 8;
    const at = Math.min(cursor, Math.max(0, matches.length - 1));
    const start = Math.max(0, Math.min(at - SIZE + 1, matches.length - SIZE));
    const view = matches.slice(Math.max(0, start), Math.max(0, start) + SIZE);

    const pick = (it: PickItem) => {
      setPicked(it.label);
      if (props.name) field.setValue(it.value);
      if (props.action) trigger(it.label, formName, withItemContext(props.action, { itemValue: it.value, itemLabel: it.label }));
      else trigger(`Picked: ${it.label}`, formName);
    };
    const type = (q: string) => {
      live.current = q;
      setQuery(q);
      setCursor(0);
    };
    const { ref, focused, focus } = useFocusable({
      kind: "text",
      disabled: streaming,
      onActivate: () => matches[at] && pick(matches[at].it),
      onKey: (k) => {
        if (k.name === "up") return setCursor(Math.max(0, at - 1)), true;
        if (k.name === "down") return setCursor(Math.min(matches.length - 1, at + 1)), true;
        if (k.name === "backspace") return type(live.current.slice(0, -1)), true;
        if (k.name === "escape") return type(""), true;
        if (!k.ctrl && !k.meta && k.sequence && k.sequence.length === 1 && k.sequence >= " " && k.name !== "return") return type(live.current + k.sequence), true;
        return false;
      },
      onPaste: (text) => type(live.current + text.replace(/\n/g, " ")),
    });

    const highlight = (label: string, hits: number[]) => {
      const set = new Set(hits);
      return [...label].map((ch, i) =>
        set.has(i) ? (
          <span key={i} fg={t.accent}>
            <b>{ch}</b>
          </span>
        ) : (
          ch
        ),
      );
    };
    return (
      <box ref={ref} flexDirection="column" flexShrink={0} onMouseDown={focus}>
        <box flexDirection="row" backgroundColor={t.sunk} paddingX={1} border={["left"]} borderColor={focused ? t.accent : t.border}>
          <text>
            <span fg={t.accent}>{"⌕ "}</span>
            {query ? <span fg={t.text}>{query}</span> : <span fg={t.faint}>{str(props.placeholder) || "Type to search…"}</span>}
            {focused ? <span bg={t.accent}>{" "}</span> : null}
            <span fg={t.faint}>{`   ${matches.length}/${items.length}`}</span>
          </text>
        </box>
        {view.map(({ it, m }, i) => {
          const here = focused && Math.max(0, start) + i === at;
          return (
            <text key={it.value} bg={here ? t.sunk : undefined} onMouseDown={() => pick(it)}>
              <span fg={here ? t.accent : t.faint}>{here ? " › " : "   "}</span>
              <span fg={t.text}>{highlight(it.label, m!.hits.filter((h) => h < it.label.length))}</span>
              {it.detail ? <span fg={t.muted}>{`  ${it.detail}`}</span> : null}
            </text>
          );
        })}
        {!matches.length ? <text fg={t.faint}>{"   no match"}</text> : null}
        {picked ? <text fg={t.success}>{`   ✓ ${picked}`}</text> : null}
      </box>
    );
  },
});

/* ================================================================== */
/* Live: a region that keeps updating from refreshing Queries           */
/* ================================================================== */

export const Live = defineComponent({
  name: "Live",
  description:
    'Marks a region that updates by itself: put the children that read refreshing queries inside. Refresh comes from Query\'s 4th argument in seconds, e.g. stats = Query("system_stats", {}, {cpu: 0}, 2). Shows a live indicator and the time since the last update.',
  props: z.object({ children: z.array(z.any()), title: z.string().optional() }),
  component: ({ props, renderNode }) => {
    const t = useTheme();
    const loading = useIsQueryLoading();
    const [updated, setUpdated] = useState(() => Date.now());
    const [now, setNow] = useState(() => Date.now());
    const wasLoading = useRef(loading);
    useEffect(() => {
      if (wasLoading.current && !loading) setUpdated(Date.now());
      wasLoading.current = loading;
    }, [loading]);
    useEffect(() => {
      const id = setInterval(() => setNow(Date.now()), 1000);
      return () => clearInterval(id);
    }, []);
    const ago = Math.max(0, Math.round((now - updated) / 1000));
    const pulse = Math.floor(now / 1000) % 2 === 0;
    return (
      <box flexDirection="column" flexShrink={0} border={["left"]} borderColor={t.success} paddingLeft={1}>
        <text>
          <span fg={pulse || loading ? t.success : dim(t.success, 0.4)}>{"● "}</span>
          <span fg={t.success}>
            <b>LIVE</b>
          </span>
          {props.title ? <span fg={t.text}>{`  ${str(props.title)}`}</span> : null}
          <span fg={t.faint}>{loading ? "  updating…" : `  updated ${ago}s ago`}</span>
        </text>
        <box flexDirection="column" gap={1}>
          {renderNode(props.children)}
        </box>
      </box>
    );
  },
});


/* ================================================================== */
/* Video                                                                */
/* ================================================================== */

export const Video = defineComponent({
  name: "Video",
  description:
    "Plays a video file or direct http(s) video URL inside the terminal, with sound: space play/pause, ←→ seek 5 s, m mute. Use a local file or a link to the video file itself (.mp4, .webm...), never a YouTube or other streaming-site page.",
  props: z.object({ src: z.string(), title: z.string().optional(), autoplay: z.boolean().optional(), loop: z.boolean().optional() }),
  component: ({ props }) => (
    <MeasuredWidth max={110}>
      {(w) => <VideoPlayer src={str(props.src)} title={str(props.title) || undefined} width={w} autoplay={props.autoplay !== false} loop={!!props.loop} />}
    </MeasuredWidth>
  ),
});

export const powerComponents = [Flowchart, FuzzyPicker, Live, Video];

export const powerGroup = {
  name: "Terminal (diagrams, search, live)",
  components: powerComponents.map((c) => c.name),
  notes: [
    '- Flowchart([{id: "a", label: "Request", kind: "start"}, {id: "b", label: "Valid?", kind: "decision"}, {id: "c", label: "Save"}], [{from: "a", to: "b"}, {from: "b", to: "c", label: "yes"}])',
    '- FuzzyPicker(["src/app.ts", "src/db.ts", ...], "Pick a file") for any list longer than ~10 items the user must choose from.',
    '- Live([...]) around components that read a refreshing Query: cpu = Query("system_stats", {}, {cpu: 0}, 2)',
    '- Video("https://example.com/clip.mp4", "Title") plays a video with sound; only use URLs or paths the user gave you.',
  ],
};
