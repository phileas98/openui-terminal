import { act } from "react";
import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { fuzzy, layoutFlow, listPins, loadPin, pinName, savePin, toTerminal } from "../src";
import { powerSession } from "../examples/samples";
import { renderFrames } from "./harness";

const library = toTerminal(openuiLibrary, { extras: true });

describe("flowchart, fuzzy picker, live, pins", () => {
  test("flow layout: boxes never overlap, loops arrive from the right", () => {
    const nodes = ["a", "b", "c", "d", "e"].map((id) => ({ id, label: `Step ${id}`, kind: "step" as const }));
    const edges = [
      { from: "a", to: "b" },
      { from: "a", to: "c" },
      { from: "b", to: "d" },
      { from: "c", to: "d" },
      { from: "d", to: "b", label: "again" },
      { from: "d", to: "e" },
    ];
    const { boxes, grid } = layoutFlow(nodes, edges);
    const list = [...boxes.values()];
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const [p, q] = [list[i], list[j]];
        const apart = p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y;
        expect(apart).toBe(true);
      }
    const rows = grid.cells.map((c) => c.ch);
    expect(rows.includes("◀")).toBe(true);
    // b→d and c→d meet on the same arrowhead above d: 5 forward edges, 4 heads.
    expect(rows.filter((c) => c === "▼").length).toBe(4);
  });

  test("fuzzy matching prefers word starts and consecutive letters", () => {
    expect(fuzzy("cfg", "src/config/timeouts.ts")).not.toBeNull();
    expect(fuzzy("xyz", "src/app.ts")).toBeNull();
    const a = fuzzy("pay", "src/services/payments.ts")!.score;
    const b = fuzzy("pay", "src/api/display.ts")!.score;
    expect(a).toBeGreaterThan(b);
  });

  test("renders the flowchart, the live panel and the picker", async () => {
    const r = await renderFrames(library, powerSession, { width: 100, height: 120, view: true, toolProvider: fakeTools() });
    await r.settle();
    const f = r.capture();
    for (const s of ["Checkout flow", "Checkout request", "┃ Cart valid? ┃", "║ Save order ║", "retry", "◀", "● LIVE", "This machine", "CPU", "42 %", "Jump to a file", "3/3"]) {
      expect(f).toContain(s);
    }
  });

  test("live: a refreshing query updates the UI without the model", async () => {
    let n = 0;
    const tools = { ...fakeTools(), system_stats: async () => ({ ...stats, cpu: 10 + n++ }) };
    const r = await renderFrames(library, powerSession, { width: 100, height: 120, view: true, toolProvider: tools });
    await r.settle();
    const first = /(\d+) %/.exec(r.capture())?.[1];
    await act(async () => {
      await new Promise((res) => setTimeout(res, 2300));
    });
    await r.settle();
    const later = /(\d+) %/.exec(r.capture())?.[1];
    expect(Number(later)).toBeGreaterThan(Number(first));
  });

  test("fuzzy picker: type, move, pick", async () => {
    const r = await renderFrames(library, powerSession, { width: 100, height: 120, view: true, toolProvider: fakeTools() });
    await r.settle();
    await r.keys("tab", "pay");
    let f = r.capture();
    expect(f).toContain("1/3");
    expect(f).toContain("› src/services/payments.ts");
    await r.keys("enter");
    expect(r.capture()).toContain("✓ src/services/payments.ts");
    expect(JSON.stringify(r.actions.at(-1))).toContain("Picked: src/services/payments.ts");
  });

  test("pins: save, list, load", async () => {
    const dir = await mkdtemp(join(tmpdir(), "pins-"));
    try {
      expect(pinName(powerSession)).toBe("checkout-explained-and-monitored");
      const file = await savePin(powerSession, { dir });
      const again = await savePin(powerSession, { dir });
      expect(again).not.toBe(file);
      expect((await listPins(dir)).length).toBe(2);
      expect(await loadPin(file)).toBe(powerSession.trimEnd() + "\n");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

const stats = { cpu: 42, memPercent: 30, memUsedGb: 4.8, memTotalGb: 16, uptimeHours: 5.2, time: "12:00" };
function fakeTools() {
  return {
    system_stats: async () => stats,
    list_files: async () => ({ files: ["src/app.ts", "src/services/payments.ts", "README.md"], count: 3 }),
  };
}
