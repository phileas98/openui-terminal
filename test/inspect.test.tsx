import { describe, expect, test } from "bun:test";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { buildTree, levelOf, toTerminal } from "../src";
import { debugSession } from "../examples/samples";
import { resolve } from "node:path";
import { insideCwd, systemTools } from "../src/tools";
import { renderFrames } from "./harness";

const library = toTerminal(openuiLibrary, { extras: true });
const open = () => renderFrames(library, debugSession, { width: 100, height: 80, view: true });

describe("inspection components", () => {
  test("helpers", () => {
    const tree = buildTree(["src/b.ts", "src/a/x.ts", "README.md"]);
    expect(tree.children.map((c) => c.name)).toEqual(["src", "README.md"]);
    expect(tree.children[0].children.map((c) => c.name)).toEqual(["a", "b.ts"]);
    expect(levelOf("12:00 ERROR boom")).toBe("error");
    expect(levelOf("warning: disk")).toBe("warn");
    expect(levelOf("plain line")).toBeNull();
  });

  test("renders logs with counts, JSON and the file tree", async () => {
    const f = (await open()).capture();
    for (const s of ["api.log", "error(3)", "504 timeout", "Last failed response", 'code: "UPSTREAM_TIMEOUT"', "timeoutMs: 3000", "Files involved", "├─ ▾ src/", "payments.ts  M", "checkout.test.ts  A"]) {
      expect(f).toContain(s);
    }
  });

  test("keyboard: log filter, JSON collapse, tree folder toggle", async () => {
    const r = await open();
    await r.keys("tab", "right", "right", "right"); // logs: errors only
    let f = r.capture();
    expect(f).toContain("▸error");
    expect(f).not.toContain("api started");
    await r.keys("tab", "down", "down", "left"); // JSON: collapse "error"
    f = r.capture();
    expect(f).toContain("▸ error: {3}");
    expect(f).not.toContain("UPSTREAM_TIMEOUT");
    await r.keys("tab", "left"); // tree: close src/
    expect(r.capture()).toContain("▸ src/");
    expect(r.capture()).not.toContain("payments.ts");
  });
});

describe("read_file tool", () => {
  test("reads project files and refuses anything outside or secret", async () => {
    expect(insideCwd("src/index.ts", "/w")).toBe(resolve("/w", "src/index.ts"));
    expect(insideCwd("../etc/passwd", "/w")).toBeNull();
    expect(insideCwd("/etc/passwd", "/w")).toBeNull();
    expect(insideCwd(".env", "/w")).toBeNull();
    expect(insideCwd("config/.env.local", "/w")).toBeNull();
    const ok: any = await systemTools.read_file({ path: "package.json", maxLines: 3 });
    expect(ok.language).toBe("json");
    expect(ok.content.split("\n").length).toBe(3);
    expect(ok.truncated).toBe(true);
    const no: any = await systemTools.read_file({ path: "../../etc/passwd" });
    expect(no.error).toBeTruthy();
  });
});
