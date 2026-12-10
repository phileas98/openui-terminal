# openui-terminal

[![CI](https://github.com/phileas98/openui-terminal/actions/workflows/ci.yml/badge.svg)](https://github.com/phileas98/openui-terminal/actions/workflows/ci.yml)

**Generative UI for terminal agents.** Claude Code, Codex and every CLI agent answer in plain text. `openui-terminal` is a renderer for [OpenUI Lang](https://openui.com) that lets them answer with real interfaces instead: live dashboards, forms with a calendar, tables, charts, flowcharts, diffs to review. The interface builds itself in the terminal while the model is still streaming, and every button or form sends the next turn back to the model.

![Live machine dashboard, refreshing every 2 seconds](docs/dashboard.png)

## Try it

Requires [Bun](https://bun.sh). For the chat: [Claude Code](https://claude.com/claude-code) signed in to your Claude account, or any OpenAI-compatible API.

```sh
bunx openui-terminal chat   # nothing to clone: chat with Claude right away
```

Or from the source:

```sh
git clone https://github.com/phileas98/openui-terminal && cd openui-terminal
bun install
bun run chat          # chat with Claude, through your Claude subscription
bun run demo          # replay built-in answers, no model needed
```

`bun run demo <name>` picks a sample: `deployReport`, `salesCharts`, `bookingForm`, `agentSession`, `debugSession`, `powerSession`, `claudeAnswer`, `counter`.

Ask for interfaces, not answers:

- *Show this machine's CPU and memory, refreshing every 2 seconds*
- *A form to book a meeting room: date, time, people, projector yes/no*
- *Review src/components/calendar.tsx: strengths, risks, suggested diffs*
- *Explain the OAuth flow as a flowchart*

`Enter` sends, `Shift+Tab` reaches the controls of the last answer, typing goes back to the input, `Esc` stops an answer, `Ctrl+C` quits.

| | |
|---|---|
| ![Claude reads the project and reviews a file](docs/review.png) | ![Suggested fixes as reviewable diffs](docs/diff.png) |
| ![A form result handed back to the model](docs/booking.png) | ![Flowchart laid out in the terminal](docs/flowchart.png) |

The review above is real: asked to review this project's own calendar, Claude read the file and found two bugs (impossible dates such as 2024-02-30 were accepted, and the selected day looked like today). Both fixes are in the code now.

## One library, two screens

```ts
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { Renderer } from "@openuidev/react-lang";
import { toTerminal } from "openui-terminal";

const library = toTerminal(openuiLibrary);
// <Renderer response={text} library={library} isStreaming /> inside an OpenTUI app
```

- **Same contract as the web.** `toTerminal()` swaps only the renderers. Component names, schemas and the system prompt stay the same (`library.prompt()` is identical to the character), so one model output renders in the browser and in the terminal.
- **Official runtime.** Parsing, streaming, `$state`, `Action`, `Query` and `Mutation` run in `@openuidev/react-lang`, unchanged. This package only draws.
- **Complete.** All 82 components of the standard library have a terminal renderer. A component with no renderer falls back to a readable block instead of breaking the answer.

## What the terminal adds

`toTerminal(openuiLibrary, { extras: true })` adds components that only make sense in a terminal, described to the model in the same prompt:

| Group | Components |
|---|---|
| Agent work | `Diff` (with Accept / Reject), `CommandBlock` (Run, Edit, Copy: it never runs anything itself), `TaskProgress`, `FileTree`, `JsonTree`, `LogTail` |
| Power | `Flowchart` (auto layout, branches and loops), `FuzzyPicker`, `Live` (a Query that refreshes on a timer), `Video` (files and direct links, with sound, through ffmpeg) |

And underneath:

- **Keyboard first.** Tab order follows the screen (top to bottom, left to right), fields edit in place, the date picker opens a month calendar, and the view scrolls instead of squeezing.
- **Charts drawn with characters.** Bars use eighth blocks, pies and donuts half-block pixels, lines braille.
- **Sharp images** in terminals that support Sixel or Kitty graphics (Windows Terminal, WezTerm, kitty...), character blocks elsewhere.
- **Themes.** `ember` and `paper` follow the terminal's dark or light background. `contrast`, `dracula`, `nord` and `gruvbox` are also built in. Press `t` to cycle.
- **Read-only machine tools** the model can `Query`: `system_stats`, `list_files`, `read_file`, `git_log`, `time_now`. `read_file` stays inside the current folder and refuses `.env` files and keys.

## How the chat works

```mermaid
flowchart LR
  U[You type] --> C[Chat]
  C -->|turn on stdin| B{Backend}
  B -->|claude -p, stream-json| CC[Claude Code<br/>your subscription]
  B -->|/chat/completions, SSE| API[OpenAI-compatible API]
  CC -->|text deltas, tool activity| C
  API -->|text deltas| C
  C --> R[OpenUI Renderer<br/>terminal library]
  R -->|button, form| C
```

- **Claude Code backend.** Each turn runs `claude -p --output-format stream-json --include-partial-messages` with the OpenUI prompt as system prompt, and continues the conversation with `--resume`. Claude may use three read-only tools (`Read`, `Glob`, `Grep`) to look at the project; edits, shell and web stay off. What it reads shows above the answer (`⋯ read src/app.ts`). By default it answers from your Claude account, even if your Claude Code settings route to an API key or a gateway (`--claude-settings` keeps your setup, `--no-files` turns reading off).
- **Any OpenAI-compatible API** for public demos: `bun run chat --api` with `OPENUI_BASE_URL`, `OPENUI_API_KEY` and `OPENUI_MODEL` (Nebius, OpenRouter, OpenAI, a local server...).
- **Actions are turns.** A `@ToAssistant` button or a submitted form becomes the next user message, in the same format as OpenUI's web chat, so a model behaves the same on both screens.

## Record a demo hands-free

`bun run chat --autopilot demo/autopilot.txt` plays a scripted session with the real model: it types each question like a person, waits for the answer, fills the form, scrolls. Start a screen recording first. The script is plain text (`say`, `key`, `type`, `focus <text>`, `await`, `wait`, `clear`), so a demo can be re-shot until it is right.

## Pin an answer

Press `p` in the demo to save the current interface to `pins/`. `bun bin/openui.tsx run pins/<file>.oui` reopens it later, and its live queries keep refreshing: a dashboard you generated once becomes a tool you keep.

## Development

```sh
bun test              # rendering, streaming, keyboard, forms, charts, chat, backends
bun run typecheck
```

```
src/
  to-terminal.ts      toTerminal(): swap renderers, keep the contract
  components/         terminal renderers (layout, text, data, fields, calendar, charts, agent, power...)
  chat/               Chat view, Claude Code and OpenAI-compatible backends, action messages
  focus.tsx           Tab order from screen position, keys, paste
  view.tsx            ScrollView / OpenUIView: scrolling and keyboard shell
  edit.ts             text editing shared by fields and the chat input
  tools.ts            read-only tools for Query()
  image.tsx video.tsx terminal graphics (Sixel / Kitty / blocks), ffmpeg playback
bin/openui.tsx        the CLI: chat, run, ls
```

Found along the way: OpenUI's built-in `required` rule treats a `Date` object as empty, so a required DatePicker can never pass on the web either. This renderer stores dates as `YYYY-MM-DD` strings, which also keeps time zones from shifting the day the model receives.

Built for the [Burn The Chat](https://www.burnthechat.com/) buildathon (Renderer category). MIT license.
