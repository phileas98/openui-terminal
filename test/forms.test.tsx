import { describe, expect, test } from "bun:test";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { toTerminal } from "../src";
import { bookingForm } from "../examples/samples";
import { renderFrames } from "./harness";

const library = toTerminal(openuiLibrary);
const open = () => renderFrames(library, bookingForm, { width: 90, height: 60, view: true });

describe("forms and keyboard navigation", () => {
  test("renders every field type", async () => {
    const r = await open();
    const f = r.capture();
    for (const s of ["Full name *", "Ada Lovelace", "Select…", "YYYY-MM-DD", "[x] Breakfast", "[ ] Airport pickup", "(•) Card", "Beach", "Book", "[ Cancel ]"]) {
      expect(f).toContain(s);
    }
  });

  test("Tab moves focus in reading order, typing fills the focused input", async () => {
    const r = await open();
    await r.keys("tab", "Ada");
    await r.keys("tab", "ada@example.com");
    const f = r.capture();
    expect(f).toContain("Ada");
    expect(f).toContain("ada@example.com");
  });

  test("validation blocks submit and shows the error; fixing it sends the form", async () => {
    const r = await open();
    await r.keys("tab", "Ada", "tab", "not-an-email", "tab");
    expect(r.capture()).toMatch(/✕ .*email/i);
    // Shift+Tab back to the email, clear it, retype.
    await r.keys("shift+tab");
    for (let i = 0; i < 12; i++) await r.keys("backspace");
    await r.keys("ada@example.com");
    // Move to the Book button (last focusable before Cancel) and press Enter.
    for (let i = 0; i < 7; i++) await r.keys("tab");
    expect(r.capture()).toContain("▸");
    await r.keys("enter");
    expect(r.actions.length).toBe(1);
    const sent = JSON.stringify(r.actions[0]);
    expect(sent).toContain("Book this stay");
    expect(sent).toContain("ada@example.com");
  });

  test("arrows and space drive select, slider, checkboxes, radios and chips", async () => {
    const r = await open();
    await r.keys("tab", "tab", "tab"); // room select
    await r.keys("right");
    expect(r.capture()).toContain("Single");
    await r.keys("tab", "tab", "right", "right"); // slider: 2 -> 4
    expect(r.capture()).toMatch(/━●.*\b4\b/);
    await r.keys("tab", "down", "space"); // toggle airport pickup
    expect(r.capture()).toContain("[x] Airport pickup");
    await r.keys("tab", "down"); // radio -> On site
    expect(r.capture()).toContain("(•) On site");
    await r.keys("tab", "right", "space"); // chip Food
    await r.keys("tab", "tab");
    await r.keys("enter"); // Book
    const sent = JSON.stringify(r.actions.at(-1) ?? {});
    expect(sent).toContain("single");
    expect(sent).toContain("pickup");
    expect(sent).toContain("onsite");
    expect(sent).toContain("food");
  });
});
