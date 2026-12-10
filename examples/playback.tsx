// Live demo: replays a sample response token by token, like a model streaming.
// Usage: bun examples/playback.tsx [deployReport|counter|claudeAnswer|bookingForm|salesCharts|richContent|agentSession|debugSession|powerSession]
// Tab / Shift+Tab move between fields and buttons, Enter or Space use them, or click.
// r = replay, q = quit (when no field is focused), Ctrl+C always quits.
import { useEffect, useState } from "react";
import { createCliRenderer } from "@opentui/core";
import { createRoot, useKeyboard, useRenderer } from "@opentui/react";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { OpenUIView, autoTheme, imageMode, nextTheme, savePin, setTheme, systemTools, themes, toTerminal, useTheme, type ThemeName } from "../src";
import * as samples from "./samples";

/** Pick a sample by name. The rich sample takes an image: a real photo by default, or IMG=offline for a generated one. */
function sampleText(name: string): string {
  if (name === "richContent") {
    const img = process.env.IMG === "offline" ? samples.sunsetDataUrl() : process.env.IMG ?? "https://picsum.photos/id/1015/960/540.jpg";
    return samples.richContent(img);
  }
  const s = (samples as Record<string, unknown>)[name];
  if (typeof s === "string") return s;
  const names = Object.entries(samples).filter(([, v]) => typeof v === "string").map(([k]) => k);
  console.error(`Unknown sample "${name}". Available: ${[...names, "richContent"].join(", ")}`);
  process.exit(1);
}

const name = process.argv[2] ?? "deployReport";
const response = sampleText(name);
const library = toTerminal(openuiLibrary, { extras: true });

/** Split like a model would: a few characters at a time. */
function tokens(text: string): string[] {
  return text.match(/.{1,4}/gs) ?? [];
}

/** One line per action: what the assistant would receive, form values included. */
function describe(e: any): string {
  const head = `action → ${e.humanFriendlyMessage ?? e.type}`;
  const fields = e.formState?.[e.formName] ?? {};
  const fmt = (v: unknown): string =>
    v instanceof Date ? v.toISOString().slice(0, 10)
    : Array.isArray(v) ? v.map(fmt).join("+")
    : v && typeof v === "object" ? Object.entries(v).filter(([, x]) => x).map(([k, x]) => (x === true ? k : `${k}:${fmt(x)}`)).join("+")
    : String(v);
  const parts = Object.entries(fields).map(([k, f]: [string, any]) => `${k}=${fmt(f?.value)}`);
  return parts.length ? `${head}  ·  ${parts.join("  ")}` : head;
}

function App({ quit }: { quit: () => void }) {
  const [shown, setShown] = useState("");
  const [streaming, setStreaming] = useState(true);
  const [run, setRun] = useState(0);
  const [log, setLog] = useState<string[]>([]);

  useEffect(() => {
    const parts = tokens(response);
    let i = 0;
    setShown("");
    setStreaming(true);
    const timer = setInterval(() => {
      i++;
      setShown(parts.slice(0, i).join(""));
      if (i >= parts.length) {
        clearInterval(timer);
        setStreaming(false);
      }
    }, 18);
    return () => clearInterval(timer);
  }, [run]);

  // Ctrl+C always quits; r / q only when no field is using the key.
  useKeyboard((key) => {
    if (key.ctrl && key.name === "c") quit();
  });
  const shortcuts = (key: { name: string }) => {
    if (key.name === "q") quit();
    if (key.name === "r") setRun((n) => n + 1);
    if (key.name === "t") setLog((l) => [...l.slice(-2), `theme → ${nextTheme()}`]);
    if (key.name === "p" && !streaming) {
      // Pin: save this interface as a .oui file you can relaunch as a tool.
      savePin(response).then((file) => setLog((l) => [...l.slice(-2), `📌 pinned → ${file}   run it: bun bin/openui.tsx run ${file}`]));
    }
  };

  const t = useTheme();
  const caps: any = useRenderer().capabilities;
  const mode = imageMode();
  const images = mode === "blocks" ? "blocks" : mode !== "auto" ? `${mode} (forced)` : caps?.kitty_graphics ? "kitty (sharp)" : caps?.sixel ? "sixel (sharp)" : "blocks";
  return (
    <box flexDirection="column" padding={1} gap={1} height="100%">
      <text fg={t.faint}>
        {`openui-terminal · ${name} · ${streaming ? "streaming…" : "done"} · images: ${images}   [tab] move  [⏎/space] use  [↑↓] scroll  [t] theme  [p] pin  [r] replay  [q] quit`}
      </text>
      <OpenUIView
        onUnhandledKey={shortcuts}
        response={shown}
        library={library}
        isStreaming={streaming}
        toolProvider={systemTools}
        onAction={(e: any) => setLog((l) => [...l.slice(-2), describe(e)])}
      />
      <box flexDirection="column">
        {log.map((line, i) => (
          <text key={i} fg={t.accent}>
            {line}
          </text>
        ))}
      </box>
    </box>
  );
}

const renderer = await createCliRenderer({ exitOnCtrlC: false });
// THEME=<name> picks a palette; otherwise match the terminal's light or dark background.
if (process.env.THEME && process.env.THEME in themes) setTheme(process.env.THEME as ThemeName);
else await autoTheme(renderer);
const quit = () => {
  renderer.destroy();
  process.exit(0);
};
createRoot(renderer).render(<App quit={quit} />);
