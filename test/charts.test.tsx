import { describe, expect, test } from "bun:test";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { compact, dim } from "../src/components/charts";
import { toTerminal } from "../src";
import { salesCharts } from "../examples/samples";
import { renderFrames } from "./harness";

const library = toTerminal(openuiLibrary);

describe("charts", () => {
  test("every chart type renders with its labels and legend", async () => {
    const r = await renderFrames(library, salesCharts, { width: 100, height: 90, view: true });
    const f = r.capture();
    for (const s of ["Revenue by month", "Oct", "Dec", "● Online", "W8", "Revenue mix", "49%", "Running shoes", "940", "Sun", "Speed", "Quality", "● Rival"]) {
      expect(f).toContain(s);
    }
    expect(f).toMatch(/[█▇▆▅▄▃▂▁]/); // bars
    expect(f).toMatch(/[⠁-⣿]/); // braille lines, areas, pie, radar
  });

  test("charts survive streaming: no frame throws, final frame is complete", async () => {
    const r = await renderFrames(library, salesCharts, { width: 100, height: 90, view: true, chunks: 15 });
    expect(r.frames.at(-1)).toContain("Team scores");
  });

  test("number formatting and color dimming", () => {
    expect(compact(1234)).toBe("1234");
    expect(compact(12345)).toBe("12.3k");
    expect(compact(3_400_000)).toBe("3.4M");
    expect(compact(0.125)).toBe("0.13");
    expect(dim("#FFFFFF", 0)).toBe("#1a1814");
  });
});
