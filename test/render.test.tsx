import { act } from "react";
import { describe, expect, test } from "bun:test";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { z } from "zod";
import { defineComponent } from "@openuidev/react-lang";
import { coverage, toTerminal } from "../src";
import { counter, deployReport, unknownComponent } from "../examples/samples";
import { renderFrames } from "./harness";

const library = toTerminal(openuiLibrary);

/** Find the screen position of a label in a captured frame. */
function locate(frame: string, label: string) {
  const lines = frame.split("\n");
  const y = lines.findIndex((l) => l.includes(label));
  if (y < 0) throw new Error(`"${label}" not on screen:\n${frame}`);
  return { x: lines[y].indexOf(label), y };
}

describe("toTerminal(openuiLibrary)", () => {
  test("keeps the web system prompt unchanged", () => {
    expect(library.prompt()).toBe(openuiLibrary.prompt());
  });

  test("renders a full standard-library response", async () => {
    const { frames } = await renderFrames(library, deployReport, { width: 96, height: 44 });
    const f = frames[0];
    for (const text of ["Release 2.4", "0.12%", "▼ 38%", "ap-south-1", "● degraded", "Scale ap-south-1", "[ Roll back ]"]) {
      expect(f).toContain(text);
    }
  });

  test("streams: every partial frame renders, the last matches a one-shot render", async () => {
    const streamed = await renderFrames(library, deployReport, { chunks: 12, width: 96, height: 44 });
    const oneShot = await renderFrames(library, deployReport, { width: 96, height: 44 });
    expect(streamed.frames).toHaveLength(12);
    // Content only grows while streaming: the header appears early and stays.
    const firstWithHeader = streamed.frames.findIndex((f) => f.includes("Release 2.4"));
    expect(firstWithHeader).toBeGreaterThanOrEqual(0);
    expect(firstWithHeader).toBeLessThan(4);
    for (const f of streamed.frames.slice(firstWithHeader)) expect(f).toContain("Release 2.4");
    expect(streamed.frames.at(-1)).toBe(oneShot.frames[0]);
  });

  test("reactive state: clicking a button updates the UI without the model", async () => {
    const r = await renderFrames(library, counter, { width: 60, height: 12 });
    expect(r.frames[0]).toContain("Clicks: 0");
    for (let i = 0; i < 3; i++) {
      const at = locate(r.capture(), "+1");
      await act(async () => r.setup.mockMouse.click(at.x, at.y));
      await r.settle();
    }
    expect(r.capture()).toContain("Clicks: 3");
    const reset = locate(r.capture(), "Reset");
    await act(async () => r.setup.mockMouse.click(reset.x, reset.y));
    await r.settle();
    expect(r.capture()).toContain("Clicks: 0");
  });

  test("assistant actions reach the host", async () => {
    const r = await renderFrames(library, deployReport, { width: 96, height: 44 });
    const at = locate(r.capture(), "Scale to 9 pods");
    await act(async () => r.setup.mockMouse.click(at.x + 1, at.y));
    await r.settle();
    expect(r.actions.length).toBe(1);
    expect(JSON.stringify(r.actions[0])).toContain("Scale ap-south-1 to 9 pods");
  });

  test("custom components without a terminal renderer degrade to readable content", async () => {
    const WeatherWidget = defineComponent({
      name: "WeatherWidget",
      description: "Current weather for a city",
      props: z.object({ name: z.string(), title: z.string() }),
      component: () => null,
    });
    const custom = toTerminal({ ...openuiLibrary, components: { ...openuiLibrary.components, WeatherWidget } });
    const { frames } = await renderFrames(custom, unknownComponent, { width: 80, height: 12 });
    expect(frames[0]).toContain("still shows its content");
    expect(frames[0]).toContain("WeatherWidget");
    expect(frames[0]).toContain("31 °C, sunny");
  });

  test("coverage report", () => {
    const c = coverage(openuiLibrary);
    expect(c.covered.length + c.missing.length).toBe(Object.keys(openuiLibrary.components).length);
    console.log(`terminal coverage: ${c.covered.length}/${Object.keys(openuiLibrary.components).length}`);
  });
});
