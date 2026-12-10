import type { ReactNode } from "react";
import { theme, toneColor, useTheme } from "../theme";
import { asArray, cellWidth, isElement, pad, str } from "../util";
import { DataOnly, type TerminalComponent } from "./types";

const MAX_ROWS = 12;
const MAX_COL = 32;

/** Best-effort plain text for a table cell, used to size columns. */
function cellText(value: unknown): string {
  if (isElement(value)) {
    const p = value.props ?? {};
    const base = str(p.text ?? p.label ?? p.value ?? p.title ?? p.name ?? "");
    return value.typeName === "Tag" ? `● ${base}` : value.typeName === "Button" ? `[ ${base} ]` : base;
  }
  if (Array.isArray(value)) return value.map(cellText).join(", ");
  return str(value);
}

function truncate(text: string, width: number): string {
  if (cellWidth(text) <= width) return text;
  let out = "";
  for (const ch of text) {
    if (cellWidth(out + ch) > width - 1) break;
    out += ch;
  }
  return out + "…";
}

export const Table: TerminalComponent = ({ props, renderNode }) => {
  const t = useTheme();
  const cols = asArray<any>(props.columns)
    .filter((c) => c?.props)
    .map((c) => ({
      label: str(c.props.label),
      data: asArray(c.props.data),
      numeric: c.props.type === "number",
    }));
  if (!cols.length) return null;
  const rowCount = Math.max(0, ...cols.map((c) => c.data.length));
  const shown = Math.min(rowCount, MAX_ROWS);
  const widths = cols.map((c) =>
    Math.min(MAX_COL, Math.max(cellWidth(c.label), ...c.data.slice(0, shown).map((v) => cellWidth(cellText(v))))),
  );

  const cell = (value: unknown, i: number, header = false): ReactNode => {
    const w = widths[i];
    const align = cols[i].numeric && !header ? "right" : "left";
    if (isElement(value)) {
      return (
        <box key={i} width={w} flexShrink={0}>
          {renderNode(value)}
        </box>
      );
    }
    const text = pad(truncate(header ? cols[i].label : cellText(value), w), w, align);
    return (
      <text key={i} fg={header ? t.muted : t.text} width={w} flexShrink={0}>
        {header ? <b>{text}</b> : text}
      </text>
    );
  };

  return (
    <box flexDirection="column">
      <box flexDirection="row" gap={2}>
        {cols.map((_, i) => cell(null, i, true))}
      </box>
      <text fg={t.border}>{widths.map((w) => "─".repeat(w)).join("──")}</text>
      {Array.from({ length: shown }, (_, r) => (
        <box key={r} flexDirection="row" gap={2}>
          {cols.map((c, i) => cell(c.data[r], i))}
        </box>
      ))}
      {rowCount > shown ? <text fg={t.faint}>{`… ${rowCount - shown} more rows`}</text> : null}
    </box>
  );
};

export const Col = DataOnly;

const ICONS: Record<string, string> = {
  check: "✓",
  "circle-check": "✓",
  "check-circle": "✓",
  x: "✕",
  "circle-x": "✕",
  "alert-triangle": "⚠",
  "triangle-alert": "⚠",
  info: "ℹ",
  star: "★",
  heart: "♥",
  clock: "◷",
  calendar: "▦",
  "map-pin": "⌖",
  mail: "✉",
  phone: "☏",
  user: "☺",
  users: "☺",
  "arrow-right": "→",
  "arrow-left": "←",
  "arrow-up": "↑",
  "arrow-down": "↓",
  "trending-up": "↗",
  "trending-down": "↘",
  dollar: "$",
  "dollar-sign": "$",
  euro: "€",
  search: "⌕",
  settings: "⚙",
  zap: "ϟ",
  sun: "☀",
  cloud: "☁",
  "cloud-rain": "☂",
  music: "♪",
  home: "⌂",
  plus: "+",
  minus: "−",
};

export function iconGlyph(name: unknown): string {
  const n = str(name).toLowerCase();
  return ICONS[n] ?? ICONS[n.replace(/-(circle|2|square)$/, "")] ?? "●";
}

export const Icon: TerminalComponent = ({ props }) => <text fg={useTheme().accent}>{iconGlyph(props.name)}</text>;

function Pill({ text, tone, icon }: { text: string; tone?: string; icon?: string }) {
  const t = useTheme();
  const toned = tone && tone !== "neutral";
  return (
    <text fg={t.text} flexShrink={0}>
      <span fg={toned ? toneColor(tone) : t.faint}>{icon ?? "●"}</span>
      {` ${text}`}
    </text>
  );
}

export const Tag: TerminalComponent = ({ props }) => (
  <Pill text={str(props.text)} tone={props.variant} icon={props.icon?.props ? iconGlyph(props.icon.props.name) : undefined} />
);

export const TagBlock: TerminalComponent = ({ props }) => (
  <box flexDirection="row" flexWrap="wrap" gap={2}>
    {asArray(props.tags).map((tag, i) => (
      <Pill key={i} text={str(tag)} />
    ))}
  </box>
);

interface EntityRow {
  left?: string;
  right?: string;
  rightVariant?: "text" | "number";
}

export const EntityList: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const rows = asArray<EntityRow>(props.rows).filter(Boolean);
  const all = [props.header, ...rows, props.footer].filter(Boolean) as EntityRow[];
  const leftW = Math.max(0, ...all.map((r) => cellWidth(str(r.left))));
  const rightW = Math.max(0, ...all.map((r) => cellWidth(str(r.right))));
  const line = (r: EntityRow, color: string, bold: boolean, key: string | number) => (
    <text key={key} fg={color}>
      {bold ? <b>{pad(str(r.left), leftW)}</b> : pad(str(r.left), leftW)}
      {"   "}
      {bold ? <b>{pad(str(r.right), rightW, "right")}</b> : pad(str(r.right), rightW, "right")}
    </text>
  );
  return (
    <box flexDirection="column">
      {props.header ? line(props.header, t.muted, true, "h") : null}
      {rows.map((r, i) => line(r, t.text, false, i))}
      {props.footer ? (
        <>
          <text fg={t.border}>{"─".repeat(leftW + 3 + rightW)}</text>
          {line(props.footer, t.text, true, "f")}
        </>
      ) : null}
    </box>
  );
};

export const ListBlock: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const items = asArray<any>(props.items).filter((it) => it?.props);
  const compact = props.size === "small";
  return (
    <box flexDirection="column" gap={compact ? 0 : 1}>
      {items.map((it, i) => {
        const p = it.props;
        const marker = props.variant === "image" ? "▪" : String(i + 1).padStart(2, " ");
        return (
          <box key={i} flexDirection="row">
            <text fg={t.accent} width={4} flexShrink={0}>
              <b>{marker}</b>
            </text>
            <box flexDirection="column" flexShrink={1} flexGrow={1}>
              <text fg={t.text}>
                <b>{str(p.title)}</b>
                {p.action || p.actionLabel ? <span fg={t.accent}>{`  ${str(p.actionLabel) || "›"}`}</span> : null}
              </text>
              {p.subtitle && !compact ? <text fg={t.muted}>{str(p.subtitle)}</text> : null}
            </box>
          </box>
        );
      })}
    </box>
  );
};

export const ListItem = DataOnly;
