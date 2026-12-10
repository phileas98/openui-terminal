/** Small helpers shared by the terminal renderers. */

export type Gap = "none" | "xs" | "s" | "m" | "l" | "xl" | "2xl";

/** Vertical gaps are counted in lines, so they stay small. */
const COLUMN_GAP: Record<Gap, number> = { none: 0, xs: 0, s: 0, m: 1, l: 1, xl: 2, "2xl": 2 };
/** Horizontal gaps are counted in cells, so they can be wider. */
const ROW_GAP: Record<Gap, number> = { none: 0, xs: 1, s: 1, m: 2, l: 3, xl: 4, "2xl": 6 };

export function gapFor(direction: string | undefined, gap: string | undefined): number {
  const key = (gap ?? "m") as Gap;
  return direction === "row" ? (ROW_GAP[key] ?? 2) : (COLUMN_GAP[key] ?? 1);
}

const ALIGN: Record<string, "flex-start" | "center" | "flex-end" | "stretch" | "baseline"> = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
  baseline: "baseline",
};
const JUSTIFY: Record<string, "flex-start" | "center" | "flex-end" | "space-between" | "space-around" | "space-evenly"> = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  between: "space-between",
  around: "space-around",
  evenly: "space-evenly",
};

export const alignFor = (a: string | undefined) => (a ? ALIGN[a] : undefined);
export const justifyFor = (j: string | undefined) => (j ? JUSTIFY[j] : undefined);

/** Stringify a prop value that should be shown as plain text. */
export function str(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

export function asArray<T = unknown>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value == null) return [];
  return [value as T];
}

/** True when a value is a parsed OpenUI element node. */
export function isElement(value: unknown): value is { type: "element"; typeName: string; props: Record<string, any> } {
  return typeof value === "object" && value !== null && (value as any).type === "element";
}

/** Display width of a string in terminal cells (handles common wide glyphs). */
export function cellWidth(text: string): number {
  let w = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp >= 0x1100 && (cp <= 0x115f || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe4f) || (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0x1f300 && cp <= 0x1faff))) w += 2;
    else if (cp >= 0x300 && cp <= 0x36f) w += 0;
    else w += 1;
  }
  return w;
}

export function pad(text: string, width: number, align: "left" | "right" = "left"): string {
  const fill = " ".repeat(Math.max(0, width - cellWidth(text)));
  return align === "right" ? fill + text : text + fill;
}
