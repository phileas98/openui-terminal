import { useMemo, useState, type ReactNode } from "react";
import { z } from "zod";
import { defineComponent, useFormName, useIsStreaming, useStateField, useTriggerAction } from "@openuidev/react-lang";
import { useFocusable } from "../focus";
import { theme, useTheme } from "../theme";
import { asArray, str } from "../util";

/**
 * Inspection components for terminal agents: browse a file tree, read JSON,
 * scan logs. Keyboard-first: ↑ ↓ move a cursor, → / ← open and close, Enter acts.
 */

/** Keep a cursor inside a list and scroll a window of `size` rows around it. */
function useCursorWindow(count: number, size: number) {
  const [cursor, setCursor] = useState(0);
  const at = Math.min(cursor, Math.max(0, count - 1));
  const start = Math.max(0, Math.min(at - Math.floor(size / 2), count - size));
  return { at, setCursor, start: Math.max(0, start), end: Math.min(count, Math.max(0, start) + size) };
}

/* ------------------------------------------------------------------ */
/* FileTree                                                             */
/* ------------------------------------------------------------------ */

interface Node {
  name: string;
  path: string;
  children: Node[];
  dir: boolean;
}

/** Build a sorted tree (folders first) from flat paths like "src/app.ts". */
export function buildTree(paths: string[]): Node {
  const root: Node = { name: "", path: "", children: [], dir: true };
  for (const p of paths) {
    const parts = p.split(/[\\/]+/).filter(Boolean);
    let node = root;
    parts.forEach((part, i) => {
      const path = parts.slice(0, i + 1).join("/");
      let child = node.children.find((c) => c.name === part);
      if (!child) {
        child = { name: part, path, children: [], dir: i < parts.length - 1 || p.endsWith("/") };
        node.children.push(child);
      } else if (i < parts.length - 1) child.dir = true;
      node = child;
    });
  }
  const sort = (n: Node) => {
    n.children.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1));
    n.children.forEach(sort);
  };
  sort(root);
  return root;
}

const MARKS: Record<string, [string, "success" | "warning" | "danger" | "info"]> = {
  added: ["A", "success"],
  modified: ["M", "warning"],
  deleted: ["D", "danger"],
  renamed: ["R", "info"],
};

export const FileTree = defineComponent({
  name: "FileTree",
  description:
    "Browsable file tree from flat paths (folders open and close). marks flags files as added | modified | deleted | renamed. With name, the files the user selects (Space) are stored as a form field; action fires on Enter with the file path.",
  props: z.object({
    paths: z.array(z.string()),
    title: z.string().optional(),
    marks: z.array(z.object({ path: z.string(), status: z.enum(["added", "modified", "deleted", "renamed"]) })).optional(),
    name: z.string().optional(),
    action: z.any().optional(),
  }),
  component: ({ props }) => {
    const t = useTheme();
    const trigger = useTriggerAction();
    const formName = useFormName();
    const streaming = useIsStreaming();
    const field = useStateField<string[]>(str(props.name) || "__filetree", undefined);
    const selected = new Set(props.name ? asArray<string>(field.value) : []);
    const paths = asArray<string>(props.paths).map(str).filter(Boolean);
    const tree = useMemo(() => buildTree(paths), [paths.join("\n")]);
    const marks = new Map(asArray<any>(props.marks).map((m) => [str(m?.path).replace(/\\/g, "/"), str(m?.status)]));
    // Folders start open down to 2 levels, closed below.
    const [closed, setClosed] = useState<Set<string>>(new Set());
    const [opened, setOpened] = useState<Set<string>>(new Set());
    const isOpen = (n: Node, depth: number) => (depth < 2 ? !closed.has(n.path) : opened.has(n.path));
    const toggle = (n: Node, depth: number, open?: boolean) => {
      const want = open ?? !isOpen(n, depth);
      if (depth < 2) setClosed((s) => { const x = new Set(s); want ? x.delete(n.path) : x.add(n.path); return x; });
      else setOpened((s) => { const x = new Set(s); want ? x.add(n.path) : x.delete(n.path); return x; });
    };

    const rows: { node: Node; depth: number; prefix: string }[] = [];
    const walk = (n: Node, depth: number, prefix: string) => {
      n.children.forEach((c, i) => {
        const last = i === n.children.length - 1;
        rows.push({ node: c, depth, prefix: prefix + (last ? "└─ " : "├─ ") });
        if (c.dir && isOpen(c, depth)) walk(c, depth + 1, prefix + (last ? "   " : "│  "));
      });
    };
    walk(tree, 0, "");
    const win = useCursorWindow(rows.length, 18);
    const cur = rows[win.at];

    const { ref, focused, focus } = useFocusable({
      kind: "group",
      disabled: streaming,
      onActivate: () => {
        if (!cur) return;
        if (cur.node.dir) return toggle(cur.node, cur.depth);
        if (props.action) trigger(cur.node.path, formName, props.action);
        else if (props.name) select(cur.node.path);
      },
      onKey: (k) => {
        if (k.name === "up") return win.setCursor(Math.max(0, win.at - 1)), true;
        if (k.name === "down") return win.setCursor(Math.min(rows.length - 1, win.at + 1)), true;
        if (k.name === "right" && cur?.node.dir) return toggle(cur.node, cur.depth, true), true;
        if (k.name === "left" && cur?.node.dir) return toggle(cur.node, cur.depth, false), true;
        if (k.name === "space" && cur && !cur.node.dir && props.name) return select(cur.node.path), true;
        return false;
      },
    });
    function select(path: string) {
      const next = new Set(selected);
      next.has(path) ? next.delete(path) : next.add(path);
      field.setValue([...next]);
    }

    return (
      <box ref={ref} flexDirection="column" flexShrink={0} onMouseDown={focus}>
        {props.title ? (
          <text fg={t.text}>
            <b>{str(props.title)}</b>
            {props.name && selected.size ? <span fg={t.accent}>{`  ${selected.size} selected`}</span> : null}
          </text>
        ) : null}
        {rows.slice(win.start, win.end).map((r, i) => {
          const here = focused && win.start + i === win.at;
          const mark = marks.get(r.node.path);
          const [letter, tone] = mark ? MARKS[mark] ?? ["•", "info"] : ["", "info"];
          const name = r.node.dir ? `${isOpen(r.node, r.depth) ? "▾" : "▸"} ${r.node.name}/` : r.node.name;
          return (
            <text key={r.node.path} bg={here ? t.sunk : undefined}>
              <span fg={t.border}>{r.prefix}</span>
              {props.name && !r.node.dir ? <span fg={selected.has(r.node.path) ? t.accent : t.faint}>{selected.has(r.node.path) ? "[x] " : "[ ] "}</span> : null}
              <span fg={here ? t.accent : r.node.dir ? t.info : mark === "deleted" ? t.faint : t.text}>{here ? <b>{name}</b> : name}</span>
              {letter ? <span fg={(t as any)[tone]}>{`  ${letter}`}</span> : null}
            </text>
          );
        })}
        {rows.length > win.end - win.start ? <text fg={t.faint}>{`  ${win.start + 1}–${win.end} of ${rows.length}  ↑↓`}</text> : null}
      </box>
    );
  },
});

/* ------------------------------------------------------------------ */
/* JsonTree                                                             */
/* ------------------------------------------------------------------ */

interface JRow {
  path: string;
  depth: number;
  key: string;
  value: unknown;
  container: boolean;
}

function summarize(v: unknown): string {
  if (Array.isArray(v)) return `[${v.length}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).length}}`;
  return "";
}

export const JsonTree = defineComponent({
  name: "JsonTree",
  description:
    "Collapsible JSON viewer for API responses, configs and tool results. data is any JSON value (object, array...). expandDepth sets how many levels start open (default 2).",
  props: z.object({ data: z.any(), title: z.string().optional(), expandDepth: z.number().optional() }),
  component: ({ props }) => {
    const t = useTheme();
    const data = typeof props.data === "string" ? safeParse(props.data) : props.data;
    const depthOpen = Number(props.expandDepth ?? 2);
    const [toggled, setToggled] = useState<Set<string>>(new Set());
    const open = (path: string, depth: number) => (depth < depthOpen) !== toggled.has(path);
    const flip = (path: string) => setToggled((s) => { const x = new Set(s); x.has(path) ? x.delete(path) : x.add(path); return x; });

    const rows: JRow[] = [];
    const walk = (v: unknown, key: string, path: string, depth: number) => {
      const container = !!v && typeof v === "object";
      rows.push({ path, depth, key, value: v, container });
      if (container && open(path, depth)) {
        const entries = Array.isArray(v) ? v.map((x, i) => [String(i), x] as const) : Object.entries(v as object);
        for (const [k, x] of entries) walk(x, k, `${path}/${k}`, depth + 1);
      }
    };
    walk(data, "", "", 0);
    const win = useCursorWindow(rows.length, 20);
    const cur = rows[win.at];
    const { ref, focused, focus } = useFocusable({
      kind: "group",
      onActivate: () => cur?.container && flip(cur.path),
      onKey: (k) => {
        if (k.name === "up") return win.setCursor(Math.max(0, win.at - 1)), true;
        if (k.name === "down") return win.setCursor(Math.min(rows.length - 1, win.at + 1)), true;
        if ((k.name === "right" || k.name === "left") && cur?.container) {
          const isOpen = open(cur.path, cur.depth);
          if ((k.name === "right") !== isOpen) flip(cur.path);
          return true;
        }
        return false;
      },
    });
    const valueNode = (v: unknown): ReactNode => {
      if (v === null) return <span fg={t.faint}>null</span>;
      if (typeof v === "string") return <span fg={t.success}>{JSON.stringify(v.length > 80 ? v.slice(0, 79) + "…" : v)}</span>;
      if (typeof v === "number") return <span fg={t.info}>{String(v)}</span>;
      if (typeof v === "boolean") return <span fg={t.warning}>{String(v)}</span>;
      return <span fg={t.faint}>{summarize(v)}</span>;
    };
    return (
      <box ref={ref} flexDirection="column" flexShrink={0} onMouseDown={focus}>
        {props.title ? (
          <text fg={t.text}>
            <b>{str(props.title)}</b>
          </text>
        ) : null}
        {rows.slice(win.start, win.end).map((r, i) => {
          const here = focused && win.start + i === win.at;
          const isOpen = r.container && open(r.path, r.depth);
          return (
            <text key={r.path || "root"} bg={here ? t.sunk : undefined}>
              {"  ".repeat(r.depth)}
              <span fg={t.accent}>{r.container ? (isOpen ? "▾ " : "▸ ") : "  "}</span>
              {r.key !== "" ? <span fg={here ? t.accent : t.text}>{`${r.key}: `}</span> : null}
              {r.container && isOpen ? <span fg={t.faint}>{summarize(r.value)}</span> : valueNode(r.value)}
            </text>
          );
        })}
        {rows.length > win.end - win.start ? <text fg={t.faint}>{`  ${win.start + 1}–${win.end} of ${rows.length}  ↑↓`}</text> : null}
      </box>
    );
  },
});

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}

/* ------------------------------------------------------------------ */
/* LogTail                                                              */
/* ------------------------------------------------------------------ */

const LEVELS = ["debug", "info", "warn", "error"] as const;
type Level = (typeof LEVELS)[number];

export function levelOf(line: string): Level | null {
  const m = /\b(DEBUG|TRACE|INFO|NOTICE|WARN(?:ING)?|ERR(?:OR)?|FATAL|CRIT(?:ICAL)?)\b/i.exec(line);
  if (!m) return null;
  const l = m[1].toUpperCase();
  if (l.startsWith("ERR") || l === "FATAL" || l.startsWith("CRIT")) return "error";
  if (l.startsWith("WARN")) return "warn";
  if (l === "INFO" || l === "NOTICE") return "info";
  return "debug";
}

export const LogTail = defineComponent({
  name: "LogTail",
  description:
    "The end of a log with levels colored (ERROR, WARN, INFO, DEBUG detected per line). The user filters by minimum level with ← → and scrolls with ↑ ↓. Pass the raw lines; highlight marks a word or phrase to find.",
  props: z.object({
    lines: z.union([z.array(z.string()), z.string()]),
    title: z.string().optional(),
    highlight: z.string().optional(),
    maxLines: z.number().optional(),
  }),
  component: ({ props }) => {
    const t = useTheme();
    const all = (typeof props.lines === "string" ? props.lines.split("\n") : asArray<string>(props.lines)).map(str).filter((l) => l.length);
    const [min, setMin] = useState(0);
    const shown = all.filter((l) => {
      const lv = levelOf(l);
      return lv == null ? min === 0 : LEVELS.indexOf(lv) >= min;
    });
    const size = Math.max(4, Number(props.maxLines) || 12);
    const [offset, setOffset] = useState(0); // lines up from the bottom
    const maxOff = Math.max(0, shown.length - size);
    const off = Math.min(offset, maxOff);
    const view = shown.slice(Math.max(0, shown.length - size - off), shown.length - off);
    const { ref, focused, focus } = useFocusable({
      kind: "group",
      onActivate: () => setMin((m) => (m + 1) % LEVELS.length),
      onKey: (k) => {
        if (k.name === "left") return setMin((m) => Math.max(0, m - 1)), setOffset(0), true;
        if (k.name === "right") return setMin((m) => Math.min(LEVELS.length - 1, m + 1)), setOffset(0), true;
        if (k.name === "up") return setOffset((o) => Math.min(maxOff, o + 1)), true;
        if (k.name === "down") return setOffset((o) => Math.max(0, o - 1)), true;
        return false;
      },
    });
    const color = (lv: Level | null) => (lv === "error" ? t.danger : lv === "warn" ? t.warning : lv === "info" ? t.text : t.muted);
    const counts = LEVELS.map((lv) => all.filter((l) => levelOf(l) === lv).length);
    const hl = str(props.highlight);
    const paint = (line: string): ReactNode => {
      if (!hl) return line;
      const i = line.toLowerCase().indexOf(hl.toLowerCase());
      if (i < 0) return line;
      return (
        <>
          {line.slice(0, i)}
          <span bg={t.accent} fg={t.onAccent}>{line.slice(i, i + hl.length)}</span>
          {line.slice(i + hl.length)}
        </>
      );
    };
    return (
      <box ref={ref} flexDirection="column" flexShrink={0} onMouseDown={focus}>
        <box flexDirection="row" gap={2}>
          {props.title ? (
            <text fg={t.text}>
              <b>{str(props.title)}</b>
            </text>
          ) : null}
          <text>
            {LEVELS.map((lv, i) => (
              <span key={lv} fg={i === min ? (focused ? t.accent : t.text) : t.faint}>
                {`${i === min ? "▸" : " "}${lv}${i === 3 ? "" : "+"}${counts[i] ? `(${counts[i]})` : ""} `}
              </span>
            ))}
          </text>
        </box>
        <box flexDirection="column" backgroundColor={t.sunk} paddingX={1}>
          {view.length ? (
            view.map((l, i) => (
              <text key={i} fg={color(levelOf(l))}>
                {paint(l)}
              </text>
            ))
          ) : (
            <text fg={t.faint}>no lines at this level</text>
          )}
        </box>
        {off > 0 || shown.length > size ? (
          <text fg={t.faint}>{off > 0 ? `  ↓ ${off} newer lines below` : `  ${shown.length - view.length} earlier lines  ↑`}</text>
        ) : null}
      </box>
    );
  },
});
