import { describe, expect, test } from "bun:test";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { coverage, toTerminal } from "../src";
import { richContent, sunsetDataUrl } from "../examples/samples";
import { renderFrames } from "./harness";

const library = toTerminal(openuiLibrary);
const sample = richContent(sunsetDataUrl());
const open = async () => {
  const r = await renderFrames(library, sample, { width: 100, height: 120, view: true });
  await r.settle(); // images decode asynchronously
  return r;
};

describe("rich content", () => {
  test("covers the whole standard library", () => {
    const c = coverage(openuiLibrary);
    expect(c.missing).toEqual([]);
  });

  test("renders images, tabs, cards, accordion, editable table and gallery", async () => {
    const r = await open();
    const f = r.capture();
    for (const s of ["Ouidah weekend guide", "Plan", "Budget", "Morning", "Drive", "45 min", "▸ Do I need cash?", "▾ Is it safe to swim?", "Sunscreen", "Me ▾", "The bay"]) {
      expect(f).toContain(s);
    }
    expect(f).toContain("▀"); // decoded image pixels
  });

  test("keyboard: tabs switch, accordion toggles, table cell edits and saves", async () => {
    const r = await open();
    // Focus order: tabs, 4 snippet cards, 2 accordion rows, table.
    await r.keys("tab", "right");
    expect(r.capture()).toContain("15 500 F");
    await r.keys("tab", "enter"); // first snippet card → action with item context
    expect(JSON.stringify(r.actions.at(-1))).toContain("Selected item");
    await r.keys("tab", "tab", "tab", "tab", "tab", "enter"); // cards 2-4, accordion row 1, row 2 → opens
    expect(r.capture()).toContain("cash only");
    await r.keys("tab", "right", "enter", "backspace", "3", "enter"); // qty 1 -> 3
    expect(r.capture()).toContain("1 cell changed");
    await r.keys("down", "right", "enter"); // select cycles Ama -> Me
    await r.keys("enter");
    const before = r.actions.length;
    r.setup.mockInput.pressKey("s", { ctrl: true });
    await r.settle();
    expect(r.actions.length).toBe(before + 1);
    const saved = JSON.stringify(r.actions.at(-1));
    expect(saved).toContain('"values":["Sunscreen",3,"me"]');
  });
});
