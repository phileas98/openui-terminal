import { describe, expect, test } from "bun:test";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { toTerminal } from "../src";
import { addMonths, fromDay, monthGrid, toDay } from "../src/components/calendar";
import { renderFrames } from "./harness";

const library = toTerminal(openuiLibrary);
const today = fromDay(new Date())!;
const plus = (n: number) => toDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + n));

describe("calendar days", () => {
  test("YYYY-MM-DD is a local day, never shifted by the time zone", () => {
    expect(fromDay("2026-12-11")!.getDate()).toBe(11);
    expect(toDay("2026-12-11")).toBe("2026-12-11");
    expect(toDay(new Date(2026, 11, 11, 23, 59))).toBe("2026-12-11");
    expect(toDay("not a date")).toBeNull();
    expect(toDay("2024-02-30")).toBeNull();
    expect(toDay("2026-13-01")).toBeNull();
    expect(toDay("2024-02-29")).toBe("2024-02-29");
    expect(toDay("")).toBeNull();
  });

  test("months clamp to their last day and grids start on Monday", () => {
    expect(toDay(addMonths(new Date(2026, 0, 31), 1))).toBe("2026-02-28");
    const dec = monthGrid(2026, 11); // 1 Dec 2026 is a Tuesday
    expect(dec[0][0]).toBeNull();
    expect(dec[0][1]!.getDate()).toBe(1);
    expect(dec.every((w) => w.length === 7)).toBe(true);
    expect(dec.flat().filter(Boolean).length).toBe(31);
  });
});

const form = (rules = "{required: true}", mode = "") => `root = Form("trip", btns, [f1])
f1 = FormControl("When", DatePicker("when"${mode ? `, "${mode}"` : ""}, ${rules}))
btns = Buttons([Button("Send", Action([@ToAssistant("Send")]), "primary")])`;

describe("DatePicker", () => {
  test("focus opens a calendar; Enter picks the day under the cursor", async () => {
    const r = await renderFrames(library, form(), { width: 80, height: 30, view: true });
    expect(r.capture()).toContain("YYYY-MM-DD");
    await r.keys("tab");
    expect(r.capture()).toMatch(/home today/);
    await r.keys("right", "down", "enter");
    expect(r.capture()).toContain(plus(8)!);
  });

  test("a required date passes validation and reaches the model as YYYY-MM-DD", async () => {
    const r = await renderFrames(library, form(), { width: 80, height: 30, view: true });
    await r.keys("tab", "pagedown", "enter", "tab", "enter");
    expect(r.capture()).not.toContain("required");
    expect(r.actions.length).toBe(1);
    expect(r.actions[0].formState.trip.when.value).toBe(toDay(addMonths(today, 1)));
  });

  test("a range takes two picks, in either order", async () => {
    const r = await renderFrames(library, form("{}", "range"), { width: 80, height: 30, view: true });
    await r.keys("tab", "right", "right", "right", "enter", "left", "left", "enter");
    expect(r.capture()).toContain(`${plus(1)} → ${plus(3)}`);
  });
});
