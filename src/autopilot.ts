/**
 * Autopilot: plays a scripted demo in the real chat, with the real model.
 * It types like a person, waits for each answer to finish, then presses keys,
 * so a demo can be recorded again and again without a single typo.
 *
 * Script, one step per line (# starts a comment):
 *   say <text>        type <text> in the chat input, send it, wait for the answer
 *   type <text>       type into whatever is focused (a form field)
 *   key <name> [xN]   press a key, N times: tab, shift+tab, enter, space, esc,
 *                     up, down, left, right, pgup, pgdn, home, end
 *   focus <text>      press Tab until the focused control shows <text>
 *   await             wait for the answer a key started (a submit button)
 *   wait <seconds>    pause (let a live dashboard tick, leave time to read)
 *   clear             start again from an empty screen
 */

export type Step =
  | { op: "say"; text: string }
  | { op: "type"; text: string }
  | { op: "key"; key: string; times: number }
  | { op: "focus"; text: string }
  | { op: "wait"; seconds: number }
  | { op: "await" }
  | { op: "clear" };

/** Terminal input bytes for each key name. */
export const KEYS: Record<string, string> = {
  tab: "\t",
  "shift+tab": "\x1b[Z",
  enter: "\r",
  space: " ",
  esc: "\x1b",
  up: "\x1b[A",
  down: "\x1b[B",
  right: "\x1b[C",
  left: "\x1b[D",
  pgup: "\x1b[5~",
  pgdn: "\x1b[6~",
  home: "\x1b[H",
  end: "\x1b[F",
  backspace: "\x7f",
};

export class ScriptError extends Error {}

export function parseScript(source: string): Step[] {
  const steps: Step[] = [];
  source.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const [op, ...rest] = line.split(/\s+/);
    const arg = line.slice(op.length).trim();
    const fail = (why: string): never => {
      throw new ScriptError(`line ${i + 1}: ${why}`);
    };
    switch (op) {
      case "say":
      case "type":
      case "focus":
        if (!arg) fail(`${op} needs some text`);
        steps.push({ op, text: arg });
        break;
      case "key": {
        const key = (rest[0] ?? "").toLowerCase();
        if (!(key in KEYS)) fail(`unknown key "${rest[0] ?? ""}"`);
        const times = /^x(\d+)$/i.exec(rest[1] ?? "")?.[1];
        steps.push({ op: "key", key, times: times ? Number(times) : 1 });
        break;
      }
      case "wait": {
        const seconds = Number(arg);
        if (!Number.isFinite(seconds) || seconds < 0) fail("wait needs a number of seconds");
        steps.push({ op: "wait", seconds });
        break;
      }
      case "clear":
      case "await":
        steps.push({ op });
        break;
      default:
        fail(`unknown step "${op}"`);
    }
  });
  return steps;
}

/** What the autopilot needs from the app. */
export interface AutopilotHost {
  /** Feed bytes to the app as if typed. */
  press: (bytes: string) => void;
  /** How many answers have finished so far. */
  answers: () => number;
  /** Text shown by the focused control ("" when nothing is focused). */
  focusedText: () => string;
  /** Put the keyboard back in the chat input. */
  focusInput: () => void;
  /** Empty the screen. */
  clear: () => void;
}

export interface AutopilotOptions {
  /** Delay between typed characters, ms. Default 35 (fast, still readable). */
  typingMs?: number;
  /** Delay between keys, ms. Default 350, so viewers can follow. */
  keyMs?: number;
  /** Longest wait for an answer, ms. Default 4 minutes. */
  answerTimeoutMs?: number;
  /** Progress lines, e.g. for a log file. */
  log?: (line: string) => void;
  signal?: AbortSignal;
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("aborted"));
    const id = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => (clearTimeout(id), reject(new Error("aborted"))), { once: true });
  });

/** Poll until cond() is true. */
async function until(cond: () => boolean, timeoutMs: number, what: string, signal?: AbortSignal) {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new ScriptError(`timed out waiting for ${what}`);
    await sleep(100, signal);
  }
}

export async function runAutopilot(steps: Step[], host: AutopilotHost, opts: AutopilotOptions = {}) {
  const { typingMs = 35, keyMs = 350, answerTimeoutMs = 240_000, log = () => {}, signal } = opts;
  // Answers already finished before the last key press: `await` waits for one more.
  let answersBeforeKey = 0;
  const typeText = async (text: string) => {
    for (const ch of text) {
      host.press(ch);
      await sleep(typingMs, signal);
    }
  };

  for (const step of steps) {
    log(`${step.op} ${"text" in step ? step.text : "key" in step ? `${step.key} x${step.times}` : "seconds" in step ? step.seconds : ""}`);
    switch (step.op) {
      case "say": {
        host.focusInput();
        await sleep(200, signal);
        await typeText(step.text);
        await sleep(400, signal);
        const before = host.answers();
        host.press(KEYS.enter);
        await until(() => host.answers() > before, answerTimeoutMs, "the answer", signal);
        await sleep(600, signal);
        break;
      }
      case "type":
        await typeText(step.text);
        await sleep(keyMs, signal);
        break;
      case "key":
        answersBeforeKey = host.answers();
        for (let i = 0; i < step.times; i++) {
          host.press(KEYS[step.key]);
          await sleep(keyMs, signal);
        }
        break;
      case "focus": {
        const want = step.text.toLowerCase();
        let found = host.focusedText().toLowerCase().includes(want);
        for (let i = 0; i < 60 && !found; i++) {
          host.press(KEYS.tab);
          await sleep(120, signal);
          found = host.focusedText().toLowerCase().includes(want);
        }
        if (!found) throw new ScriptError(`no control showing "${step.text}"`);
        await sleep(keyMs, signal);
        break;
      }
      case "wait":
        await sleep(step.seconds * 1000, signal);
        break;
      case "await":
        await until(() => host.answers() > answersBeforeKey, answerTimeoutMs, "the answer", signal);
        await sleep(600, signal);
        break;
      case "clear":
        host.clear();
        await sleep(300, signal);
        break;
    }
  }
  log("done");
}
