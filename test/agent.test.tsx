import { describe, expect, test } from "bun:test";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { parsePatch, toTerminal } from "../src";
import { agentSession } from "../examples/samples";
import { renderFrames } from "./harness";

const library = toTerminal(openuiLibrary, { extras: true });

describe("terminal-native components", () => {
  test("extras are in the prompt; without them the prompt stays the web one", () => {
    const p = library.prompt();
    expect(p).toContain("Diff(path: string, patch: string");
    expect(p).toContain("CommandBlock(command: string");
    expect(p).toContain("TaskProgress(");
    expect(toTerminal(openuiLibrary).prompt()).toBe(openuiLibrary.prompt());
  });

  test("parsePatch numbers lines from hunk headers", () => {
    const lines = parsePatch("@@ -10,2 +10,3 @@\n a\n-b\n+c\n+d");
    expect(lines.map((l) => l.kind)).toEqual(["hunk", "ctx", "del", "add", "add"]);
    expect(lines[2].oldNo).toBe(11);
    expect(lines[4].newNo).toBe(12);
  });

  test("renders progress, diff and command", async () => {
    const r = await renderFrames(library, agentSession, { width: 100, height: 60, view: true });
    const f = r.capture();
    for (const s of ["Working on it", "3/5", "✓ Read the failing test", "Run the test suite", "src/cart.ts", "+3 −2", "Math.round(discounted", "$ bun test cart", "Accept", "[ Reject ]", "Run  ⏎"]) {
      expect(f).toContain(s);
    }
  });

  test("keyboard: accept the diff, edit then run the command", async () => {
    const r = await renderFrames(library, agentSession, { width: 100, height: 60, view: true });
    await r.keys("tab", "enter"); // Accept
    expect(r.capture()).toContain("✓ Accepted");
    expect(JSON.stringify(r.actions.at(-1))).toContain("Accepted the changes to src/cart.ts");
    await r.keys("tab", "tab", "enter", " --watch", "enter"); // Run is focused first, then Edit
    expect(r.capture()).toContain("$ bun test cart --watch");
    await r.keys("shift+tab", "enter"); // back to Run
    expect(JSON.stringify(r.actions.at(-1))).toContain("bun test cart --watch");
    expect(r.capture()).toContain("✓ sent to the assistant");
  });

  test("a streaming patch renders as it arrives", async () => {
    const r = await renderFrames(library, agentSession, { width: 100, height: 60, view: true, chunks: 20 });
    expect(r.frames.at(-1)).toContain("+3 −2");
  });
});
