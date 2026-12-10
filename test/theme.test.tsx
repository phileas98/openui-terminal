import { act } from "react";
import { afterEach, describe, expect, test } from "bun:test";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { autoTheme, nextTheme, setTheme, theme, themes, toTerminal } from "../src";
import { bookingForm, salesCharts } from "../examples/samples";
import { renderFrames } from "./harness";

const library = toTerminal(openuiLibrary, { extras: true });
afterEach(() => setTheme("ember"));

/** Background color (hex) of the first cell that shows `text`. */
function bgOf(r: Awaited<ReturnType<typeof renderFrames>>, text: string): string | null {
  for (const line of r.setup.captureSpans().lines) {
    for (const span of line.spans) {
      if (span.text.trim() === text) {
        const c: any = span.bg;
        const v = [c.r, c.g, c.b].map((x: number) => Math.round(x * 255).toString(16).padStart(2, "0"));
        return `#${v.join("")}`.toUpperCase();
      }
    }
  }
  return null;
}

describe("themes", () => {
  test("every preset defines every color", () => {
    const keys = Object.keys(themes.ember);
    for (const t of Object.values(themes)) {
      expect(Object.keys(t).sort()).toEqual([...keys].sort());
      expect(t.series.length).toBeGreaterThanOrEqual(6);
    }
  });

  test("switching theme redraws in place and keeps what the user typed", async () => {
    const r = await renderFrames(library, bookingForm, { width: 90, height: 60, view: true });
    await r.keys("tab", "Ada");
    expect(bgOf(r, "Book")).toBe(themes.ember.accent.toUpperCase());
    await act(async () => setTheme("paper"));
    await r.settle();
    expect(r.capture()).toContain("Ada");
    expect(bgOf(r, "Book")).toBe(themes.paper.accent.toUpperCase());
  });

  test("overrides merge over a base theme; nextTheme cycles", () => {
    setTheme({ accent: "#FF00FF" }, "nord");
    expect(theme().accent).toBe("#FF00FF");
    expect(theme().bg).toBe(themes.nord.bg);
    setTheme("ember");
    expect(nextTheme()).toBe("paper");
  });

  test("autoTheme follows the terminal background", async () => {
    await autoTheme({ waitForThemeMode: async () => "light" });
    expect(theme().name).toBe("paper");
    await autoTheme({ waitForThemeMode: async () => null });
    expect(theme().name).toBe("paper"); // no answer: keep the current theme
  });

  test("charts render in a light theme", async () => {
    setTheme("paper");
    const r = await renderFrames(library, salesCharts, { width: 100, height: 90, view: true });
    expect(r.capture()).toContain("Revenue mix");
  });
});

describe("image mode", () => {
  const { imageMode } = require("../src");
  test("VS Code on Windows falls back to blocks; env can force a mode", () => {
    expect(imageMode({ TERM_PROGRAM: "vscode" }, "win32")).toBe("blocks");
    expect(imageMode({ TERM_PROGRAM: "vscode" }, "darwin")).toBe("auto");
    expect(imageMode({ TERM_PROGRAM: "vscode", OPENUI_IMAGES: "sixel" }, "win32")).toBe("sixel");
    expect(imageMode({}, "win32")).toBe("auto");
  });
});
