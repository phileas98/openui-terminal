#!/usr/bin/env bun
/**
 * openui-terminal
 *
 *   chat [--model m]       chat with Claude through your Claude subscription (Claude Code CLI)
 *        --claude-settings use the CLI exactly as configured (gateway, API key...)
 *        --no-files        do not let Claude read the files of the current folder
 *        --autopilot <f>   play a scripted demo (see demo/autopilot.txt), for recording
 *   chat --api [--model m] chat through an OpenAI-compatible API
 *                          (OPENUI_BASE_URL or --base-url, OPENUI_API_KEY, OPENUI_MODEL)
 *   run <file.oui>         open a pinned interface (live queries keep refreshing)
 *   ls [dir]               list pinned interfaces (default ./pins)
 *
 * THEME=<name> picks a palette; otherwise it follows the terminal's light or dark background.
 */
import { createRef, useState, type ReactNode } from "react";
import { createCliRenderer, type CliRenderer } from "@opentui/core";
import { createRoot, useKeyboard } from "@opentui/react";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import {
  Chat,
  OpenUIView,
  autoTheme,
  claudeCode,
  listPins,
  loadPin,
  nextTheme,
  openAICompatible,
  parseScript,
  runAutopilot,
  setTheme,
  systemToolSpecs,
  systemTools,
  themes,
  toTerminal,
  useTheme,
  type ChatBackend,
  type ChatController,
  type ThemeName,
} from "../src";

const USAGE = "Usage: openui-terminal chat [--model m] [--claude-settings] [--no-files] [--api [--base-url url]] | run <file.oui> | ls [dir]";
const library = toTerminal(openuiLibrary, { extras: true });

const SUGGESTIONS = [
  "Show this machine's CPU and memory, refreshing every 2 seconds",
  "A form to book a meeting room: date, time, people, projector yes/no",
  "Compare 3 note-taking apps in a table, then let me pick one",
  "My last 10 git commits as a timeline",
  "Pick a file of this project and explain what it does",
];

/** Value following --name on the command line. */
function flag(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Open http(s) links from @OpenUrl actions in the default browser. */
function openUrl(url: string) {
  if (!/^https?:\/\//i.test(url)) return;
  const cmd = process.platform === "win32" ? ["rundll32", "url.dll,FileProtocolHandler", url] : [process.platform === "darwin" ? "open" : "xdg-open", url];
  Bun.spawn(cmd, { stdout: "ignore", stderr: "ignore" });
}

/** Full-screen app with Ctrl+C to quit. */
async function mount(app: (quit: () => void) => ReactNode): Promise<CliRenderer> {
  const renderer = await createCliRenderer({ exitOnCtrlC: false });
  if (process.env.THEME && process.env.THEME in themes) setTheme(process.env.THEME as ThemeName);
  else await autoTheme(renderer);
  const quit = () => {
    renderer.destroy();
    process.exit(0);
  };
  function Root() {
    useKeyboard((k) => k.ctrl && k.name === "c" && quit());
    return <>{app(quit)}</>;
  }
  createRoot(renderer).render(<Root />);
  return renderer;
}

function chatBackend(): ChatBackend {
  // Same prompt as the web library, plus the read-only machine tools.
  const systemPrompt = library.prompt({ tools: systemToolSpecs });
  if (process.argv.includes("--api")) {
    const baseUrl = flag("base-url") ?? process.env.OPENUI_BASE_URL;
    const apiKey = process.env.OPENUI_API_KEY ?? process.env.OPENAI_API_KEY;
    const model = flag("model") ?? process.env.OPENUI_MODEL;
    if (!baseUrl || !apiKey || !model) fail("--api needs OPENUI_BASE_URL (or --base-url), OPENUI_API_KEY and OPENUI_MODEL (or --model).");
    return openAICompatible({ systemPrompt, baseUrl, apiKey, model });
  }
  if (!Bun.which("claude")) fail("Claude Code is not installed (no `claude` on PATH). Install it and sign in, or use --api.");
  const readProject = !process.argv.includes("--no-files");
  // Claude Code can also read the project itself (Read, Glob, Grep) before it answers.
  const claudePrompt = readProject
    ? library.prompt({
        tools: systemToolSpecs,
        additionalRules: [
          "You can read files of the user's current folder with the Read, Glob and Grep tools before answering, e.g. to explain or review code. Read only what the question needs.",
          "Whatever you read, your final message is only the openui-lang program: no prose before or after it.",
        ],
      })
    : systemPrompt;
  return claudeCode({ systemPrompt: claudePrompt, model: flag("model"), readProject, auth: process.argv.includes("--claude-settings") ? "inherit" : "subscription" });
}

function PinnedApp({ file, response, quit }: { file: string; response: string; quit: () => void }) {
  const t = useTheme();
  const [log, setLog] = useState<string[]>([]);
  const note = (line: string) => setLog((l) => [...l.slice(-2), line]);
  return (
    <box flexDirection="column" padding={1} gap={1} height="100%">
      <text fg={t.faint}>{`📌 ${file}   [tab] move  [⏎/space] use  [↑↓] scroll  [t] theme  [q] quit`}</text>
      <OpenUIView
        response={response}
        library={library}
        isStreaming={false}
        followStream={false}
        toolProvider={systemTools}
        onAction={(e: any) => note(`action → ${e.humanFriendlyMessage ?? e.type}`)}
        onUnhandledKey={(k) => {
          if (k.name === "q") quit();
          if (k.name === "t") note(`theme → ${nextTheme()}`);
        }}
      />
      <box flexDirection="column">
        {log.map((l, i) => (
          <text key={i} fg={t.accent}>
            {l}
          </text>
        ))}
      </box>
    </box>
  );
}

const [cmd, arg] = process.argv.slice(2);

switch (cmd) {
  case "chat": {
    const backend = chatBackend();
    const scriptFile = flag("autopilot");
    // Read the script before taking over the screen, so a mistake prints plainly.
    const script = scriptFile ? parseScript(await Bun.file(scriptFile).text().catch(() => fail(`Cannot read ${scriptFile}`))) : null;
    const chat = createRef<ChatController>();
    const renderer = await mount(() => (
      <box flexDirection="column" padding={1} height="100%">
        <Chat backend={backend} library={library} toolProvider={systemTools} suggestions={SUGGESTIONS} openUrl={openUrl} controller={chat} />
      </box>
    ));
    if (script) {
      const c = () => chat.current!;
      // Progress goes to a file: the screen belongs to the recording.
      const logLines: string[] = [];
      const log = (line: string) => {
        logLines.push(`${new Date().toLocaleTimeString()}  ${line}`);
        void Bun.write("autopilot.log", logLines.join("\n") + "\n");
      };
      runAutopilot(
        script,
        {
          press: (bytes) => renderer.stdin.emit("data", Buffer.from(bytes)),
          answers: () => c().answers(),
          focusedText: () => c().focusedText(),
          focusInput: () => c().focusInput(),
          clear: () => c().clear(),
        },
        { log },
      ).catch((err) => log(`stopped: ${err instanceof Error ? err.message : err} (the chat stays open, carry on by hand)`));
    }
    break;
  }
  case "run": {
    if (!arg) fail(USAGE);
    const response = await loadPin(arg).catch(() => fail(`Cannot read ${arg}`));
    await mount((quit) => <PinnedApp file={arg} response={response} quit={quit} />);
    break;
  }
  case "ls":
  case undefined: {
    const pins = await listPins(arg);
    if (!pins.length) console.log("No pinned interfaces yet. Press p in a demo to pin one.");
    for (const p of pins) console.log(`${p.modified.toLocaleString().padEnd(22)}  ${p.file}`);
    if (!cmd) console.log(`\n${USAGE}`);
    break;
  }
  default:
    fail(USAGE);
}
