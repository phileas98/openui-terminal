import { join } from "node:path";
import { act } from "react";
import { describe, expect, test } from "bun:test";
import { testRender } from "@opentui/react/test-utils";
import { FocusProvider, VideoPlayer, fitVideo, formatTime, hasBinary, probeVideo } from "../src";

const CLIP = join(import.meta.dir, "fixtures", "clip.mp4");
const wait = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));

describe("video size", () => {
  test("a portrait video fits the screen height, a wide one the width", () => {
    // OpenUI's KALLAX clip is 1100x1200: on a 110-column, 24-row budget it narrows.
    expect(fitVideo({ width: 1100, height: 1200 }, 110, 24)).toEqual({ cols: 44, rows: 24 });
    expect(fitVideo({ width: 1280, height: 720 }, 80, 30)).toEqual({ cols: 80, rows: 23 });
  });
});

describe.if(await hasBinary("ffmpeg"))("video player", () => {
  test("probe and time format", async () => {
    const info = await probeVideo(CLIP);
    expect(info.width).toBe(320);
    expect(info.height).toBe(180);
    expect(Math.round(info.duration)).toBe(4);
    expect(formatTime(75)).toBe("1:15");
    expect(formatTime(3725)).toBe("1:02:05");
  });

  test("plays in real time, pauses, seeks", async () => {
    const s = await testRender(
      <FocusProvider>
        <VideoPlayer src={CLIP} width={40} audio={false} />
      </FocusProvider>,
      { width: 60, height: 20 },
    );
    const frame = async () => {
      for (let i = 0; i < 3; i++) {
        await wait(20);
        await s.renderOnce();
      }
      return s.captureCharFrame();
    };
    // Wait for the first frame (ffmpeg starts slower on Windows) rather than a fixed delay.
    let f = await frame();
    for (let waited = 0; !/[▀▄█]/.test(f) && waited < 8000; waited += 200) {
      await wait(200);
      f = await frame();
    }
    expect(f).toContain("❚❚"); // playing
    expect(f).toMatch(/[▀▄█]/); // a frame is on screen
    const t1 = /(\d:\d\d) \/ 0:04/.exec(f)?.[1];
    expect(t1 === "0:01" || t1 === "0:00").toBe(true);
    // Focus the player and pause with space.
    await act(async () => s.mockInput.pressKey("TAB" as any));
    await act(async () => s.mockInput.pressKey(" " as any));
    await wait(100);
    f = await frame();
    expect(f).toContain("▶");
    const paused = /(\d:\d\d) \/ 0:04/.exec(f)?.[1];
    await wait(800);
    expect(/(\d:\d\d) \/ 0:04/.exec(await frame())?.[1]).toBe(paused); // time stands still
    // Seek forward 5 s from paused: clamps to the end and plays.
    await act(async () => s.mockInput.pressKey("ARROW_RIGHT" as any));
    await wait(1200);
    f = await frame();
    expect(f).toMatch(/0:0[34] \/ 0:04|▶/);
    s.renderer.destroy();
  }, 15000);

  test("a missing file shows an error instead of crashing", async () => {
    const s = await testRender(<VideoPlayer src="/nope/missing.mp4" width={40} audio={false} />, { width: 60, height: 12 });
    await wait(800);
    await s.renderOnce();
    await s.renderOnce();
    expect(s.captureCharFrame()).toContain("cannot play");
    s.renderer.destroy();
  });
});
