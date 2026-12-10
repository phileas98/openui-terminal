import { useState, type ReactNode } from "react";
import type { BoxRenderable } from "@opentui/core";
import { cellWidth } from "../util";

/** One terminal cell. */
export interface Cell {
  ch: string;
  fg?: string;
  bg?: string;
  bold?: boolean;
}

/** A fixed-size grid of colored cells, rendered as one <text> per row. */
export class Grid {
  readonly cells: Cell[];
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.cells = Array.from({ length: width * height }, () => ({ ch: " " }));
  }
  inside(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }
  set(x: number, y: number, ch: string, fg?: string, bg?: string, bold?: boolean) {
    if (!this.inside(x, y)) return;
    this.cells[y * this.width + x] = { ch, fg, bg, bold };
  }
  get(x: number, y: number): Cell | undefined {
    return this.inside(x, y) ? this.cells[y * this.width + x] : undefined;
  }
  /** Write a string; wide glyphs take two cells. Returns the end column. */
  text(x: number, y: number, s: string, fg?: string, bold?: boolean): number {
    for (const ch of s) {
      const w = cellWidth(ch);
      this.set(x, y, ch, fg, undefined, bold);
      if (w === 2) this.set(x + 1, y, "", fg);
      x += Math.max(1, w);
    }
    return x;
  }
  render(): ReactNode {
    const rows: ReactNode[] = [];
    for (let y = 0; y < this.height; y++) {
      const runs: ReactNode[] = [];
      let buf = "";
      let style: Cell | null = null;
      const flush = (k: number) => {
        if (!buf || !style) return;
        const content = style.bold ? <b>{buf}</b> : buf;
        runs.push(
          <span key={k} fg={style.fg} bg={style.bg}>
            {content}
          </span>,
        );
        buf = "";
      };
      for (let x = 0; x < this.width; x++) {
        const c = this.cells[y * this.width + x];
        if (!style || c.fg !== style.fg || c.bg !== style.bg || c.bold !== style.bold) {
          flush(x);
          style = c;
        }
        buf += c.ch;
      }
      flush(this.width);
      rows.push(<text key={y}>{runs}</text>);
    }
    return <box flexDirection="column" flexShrink={0}>{rows}</box>;
  }
}

const BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
];

/**
 * Braille canvas: every cell holds 2×4 dots, so a 60×10 cell area gives a
 * 120×40 dot drawing surface. Dots are roughly square on screen.
 */
export class Braille {
  readonly px: number;
  readonly py: number;
  private bits: Uint8Array;
  private colors: (string | undefined)[];
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.px = width * 2;
    this.py = height * 4;
    this.bits = new Uint8Array(width * height);
    this.colors = new Array(width * height);
  }
  dot(x: number, y: number, color?: string) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.px || y >= this.py) return;
    const i = (y >> 2) * this.width + (x >> 1);
    this.bits[i] |= BITS[y & 3][x & 1];
    if (color) this.colors[i] = color;
  }
  line(x0: number, y0: number, x1: number, y1: number, color?: string) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      this.dot(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, color);
    }
  }
  /** Copy dots into a grid at a cell offset. Empty cells are left untouched. */
  paint(grid: Grid, ox: number, oy: number) {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const b = this.bits[y * this.width + x];
        if (b) grid.set(ox + x, oy + y, String.fromCharCode(0x2800 + b), this.colors[y * this.width + x]);
      }
    }
  }
}

/** Measure the width a chart may use: it fills its parent and re-renders on resize. */
export function MeasuredWidth({ children, max = 100 }: { children: (width: number) => ReactNode; max?: number }) {
  const [width, setWidth] = useState(0);
  return (
    <box
      width="100%"
      flexDirection="column"
      flexShrink={0}
      onSizeChange={function (this: BoxRenderable) {
        if (this.width !== width) setWidth(this.width);
      }}
    >
      {width > 0 ? children(Math.min(width, max)) : null}
    </box>
  );
}
