import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";

/**
 * What a backend streams back for one turn:
 * - text: the next piece of the answer;
 * - activity: something the model is doing first, e.g. "read src/app.ts";
 * - restart: drop the text so far (it was a note before a tool call, not the answer).
 */
export type ChatEvent = { type: "text"; text: string } | { type: "activity"; text: string } | { type: "restart" };

/**
 * Where answers come from. A backend keeps its own conversation history:
 * the chat hands it one user turn at a time and reads the answer back as
 * events while it streams.
 */
export interface ChatBackend {
  /** Short label for the status line, e.g. "claude code · sonnet". */
  readonly label: string;
  send(userTurn: string, signal?: AbortSignal): AsyncIterable<ChatEvent>;
}

/* ------------------------------------------------------------------ */
/* Claude Code (your Claude subscription, through the `claude` CLI)    */
/* ------------------------------------------------------------------ */

export interface ClaudeCodeOptions {
  systemPrompt: string;
  /** "sonnet", "opus", "haiku" or a full model id. Default: the CLI's own default. */
  model?: string;
  /** The CLI: a path, or a command with leading arguments (a wrapper). Default: `claude` on PATH. */
  bin?: string | string[];
  /**
   * "subscription" (default): answer from the Claude account the CLI is signed in
   * to, ignoring a user-level settings file or ANTHROPIC_* variables that route
   * Claude Code to an API key or another gateway.
   * "inherit": use the CLI exactly as configured.
   */
  auth?: "subscription" | "inherit";
  /** Let the model read files of the current folder (Read, Glob, Grep) before answering. Default true. */
  readProject?: boolean;
}

/** Variables that switch Claude Code from the signed-in account to an API key or gateway. */
const ROUTING_ENV = /^ANTHROPIC_(API_KEY|AUTH_TOKEN|BASE_URL|MODEL|SMALL_FAST_MODEL|DEFAULT_\w+_MODEL|CUSTOM_HEADERS)$/;

/** The environment for the CLI: without routing variables when answering from the subscription. */
export function claudeEnv(env: Record<string, string | undefined>, auth: "subscription" | "inherit"): Record<string, string | undefined> {
  if (auth === "inherit") return { ...env };
  return Object.fromEntries(Object.entries(env).filter(([k]) => !ROUTING_ENV.test(k)));
}

/** Turn the CLI's terse errors into something the user can act on. */
export function explainClaudeError(message: string): string {
  if (/not logged in|\/login/i.test(message)) {
    return "Claude Code is not signed in to a Claude account. Run `claude --setting-sources project,local`, type /login, pick your Claude subscription, then come back.";
  }
  return message;
}

/** What one stream-json line means to the chat. */
export type ClaudeEvent =
  | { kind: "text"; text: string }
  | { kind: "message" }
  | { kind: "tool"; name: string; input: Record<string, unknown> }
  | { kind: "session"; id: string }
  | { kind: "error"; message: string };

/**
 * Read one line of `claude -p --output-format stream-json --include-partial-messages`.
 * Text arrives as stream_event / content_block_delta / text_delta; the session id
 * (used to continue the conversation) on the init and result messages.
 */
export function parseClaudeLine(line: string): ClaudeEvent[] {
  let msg: any;
  try {
    msg = JSON.parse(line);
  } catch {
    return [];
  }
  const out: ClaudeEvent[] = [];
  if (typeof msg?.session_id === "string" && (msg.type === "system" || msg.type === "result")) {
    out.push({ kind: "session", id: msg.session_id });
  }
  if (msg?.type === "stream_event") {
    const e = msg.event;
    if (e?.type === "message_start") out.push({ kind: "message" });
    if (e?.type === "content_block_delta" && e.delta?.type === "text_delta" && typeof e.delta.text === "string") {
      out.push({ kind: "text", text: e.delta.text });
    }
  }
  // Complete assistant messages repeat the streamed text; only their tool calls are new.
  if (msg?.type === "assistant" && Array.isArray(msg.message?.content)) {
    for (const block of msg.message.content) {
      if (block?.type === "tool_use") out.push({ kind: "tool", name: String(block.name), input: block.input ?? {} });
    }
  }
  if (msg?.type === "result" && msg.is_error) {
    out.push({ kind: "error", message: String(msg.result ?? msg.subtype ?? "Claude Code returned an error") });
  }
  return out;
}

/** Split a byte stream into lines, keeping a partial last line until it completes. */
export async function* lines(stream: ReadableStream<Uint8Array>): AsyncIterable<string> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of stream as unknown as AsyncIterable<Uint8Array>) {
    rest += decoder.decode(chunk, { stream: true });
    let nl: number;
    while ((nl = rest.indexOf("\n")) >= 0) {
      const line = rest.slice(0, nl).replace(/\r$/, "");
      rest = rest.slice(nl + 1);
      if (line) yield line;
    }
  }
  rest += decoder.decode();
  if (rest.trim()) yield rest;
}

/** Read-only Claude Code tools the model may use to look at the project before answering. */
export const PROJECT_TOOLS = "Read,Glob,Grep";

/** One line for the user about a tool call: "read src/app.ts", "search \"TODO\"". */
export function describeTool(name: string, input: Record<string, unknown>, cwd = process.cwd()): string {
  const path = (p: unknown) => {
    const s = String(p ?? "");
    return isAbsolute(s) ? relative(cwd, s).replace(/\\/g, "/") || "." : s;
  };
  if (name === "Read") return `read ${path(input.file_path)}`;
  if (name === "Glob") return `find files ${String(input.pattern ?? "")}`;
  if (name === "Grep") return `search "${String(input.pattern ?? "")}"${input.path ? ` in ${path(input.path)}` : ""}`;
  return name.toLowerCase();
}

/** The command line for one turn. Kept pure so it can be tested. */
export function claudeArgs(promptFile: string, opts: { model?: string; resume?: string; auth?: "subscription" | "inherit"; readProject?: boolean }): string[] {
  const args = [
    "-p",
    "--output-format", "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--system-prompt-file", promptFile,
    // A UI generator, not a coding agent: at most read-only project tools,
    // never edits, shell or web, and no MCP servers.
    "--tools", opts.readProject ? PROJECT_TOOLS : "",
    "--strict-mcp-config",
  ];
  // Skip ~/.claude/settings.json: it may route Claude Code away from the subscription.
  if (opts.auth !== "inherit") args.push("--setting-sources", "project,local");
  if (opts.model) args.push("--model", opts.model);
  if (opts.resume) args.push("--resume", opts.resume);
  return args;
}

/** On Windows an npm install gives claude.cmd, which must go through cmd.exe. */
function command(bin: string[], args: string[]): string[] {
  return process.platform === "win32" && /\.(cmd|bat)$/i.test(bin[0]) ? ["cmd.exe", "/d", "/s", "/c", ...bin, ...args] : [...bin, ...args];
}

/**
 * Answers from Claude through the Claude Code CLI, so they count against the
 * user's own Claude plan. Each turn runs `claude -p`, the user's text goes in on
 * stdin and the reply streams back token by token. The conversation continues
 * with --resume. The (long) system prompt is written to a file, which also
 * keeps the command line short enough for Windows.
 */
export function claudeCode(opts: ClaudeCodeOptions): ChatBackend {
  const found = opts.bin ?? Bun.which("claude");
  const bin = found == null ? null : Array.isArray(found) ? found : [found];
  const auth = opts.auth ?? "subscription";
  let promptFile: Promise<string> | undefined;
  let session: string | undefined;

  return {
    label: `claude code${opts.model ? ` · ${opts.model}` : ""}${(opts.auth ?? "subscription") === "inherit" ? " · your CLI settings" : ""}`,
    async *send(userTurn, signal) {
      if (!bin) throw new Error("The `claude` command was not found. Install Claude Code and sign in, or use --api.");
      promptFile ??= mkdtemp(join(tmpdir(), "openui-")).then(async (dir) => {
        const file = join(dir, "system-prompt.txt");
        await writeFile(file, opts.systemPrompt);
        return file;
      });
      const proc = Bun.spawn(command(bin, claudeArgs(await promptFile, { model: opts.model, resume: session, auth, readProject: opts.readProject ?? true })), {
        stdin: new TextEncoder().encode(userTurn),
        env: claudeEnv(process.env, auth),
        stdout: "pipe",
        stderr: "pipe",
      });
      const stop = () => proc.kill();
      signal?.addEventListener("abort", stop, { once: true });
      let wrote = false;
      let pending = false; // text of the current message that may turn out to be a note before a tool call
      let failure: string | undefined;
      try {
        for await (const line of lines(proc.stdout)) {
          for (const e of parseClaudeLine(line)) {
            if (e.kind === "session") session = e.id;
            else if (e.kind === "error") failure = e.message;
            else if (e.kind === "message") {
              // A new model message after a tool call: the earlier text was not the answer.
              if (pending) yield { type: "restart" };
              pending = false;
            } else if (e.kind === "tool") yield { type: "activity", text: describeTool(e.name, e.input) };
            else if (e.kind === "text") {
              wrote = pending = true;
              yield { type: "text", text: e.text };
            }
          }
        }
        const code = await proc.exited;
        if (signal?.aborted) return;
        if (failure) throw new Error(explainClaudeError(failure));
        if (code !== 0 && !wrote) {
          const err = (await new Response(proc.stderr).text()).trim();
          throw new Error(explainClaudeError(err || `claude exited with code ${code}`));
        }
      } finally {
        signal?.removeEventListener("abort", stop);
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Any OpenAI-compatible API (Nebius, OpenRouter, OpenAI, a local one) */
/* ------------------------------------------------------------------ */

export interface OpenAICompatibleOptions {
  systemPrompt: string;
  /** e.g. https://api.studio.nebius.com/v1 */
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Injected in tests. */
  fetch?: typeof fetch;
}

/** Text carried by one server-sent-events data payload of a chat completion stream. */
export function parseSSEData(data: string): string {
  if (data === "[DONE]") return "";
  try {
    const msg = JSON.parse(data);
    return msg?.choices?.[0]?.delta?.content ?? "";
  } catch {
    return "";
  }
}

/** Answers from a /chat/completions endpoint with stream: true. History stays in memory. */
export function openAICompatible(opts: OpenAICompatibleOptions): ChatBackend {
  const history: { role: "system" | "user" | "assistant"; content: string }[] = [{ role: "system", content: opts.systemPrompt }];
  const doFetch = opts.fetch ?? fetch;

  return {
    label: opts.model,
    async *send(userTurn, signal) {
      history.push({ role: "user", content: userTurn });
      const res = await doFetch(`${opts.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${opts.apiKey}` },
        body: JSON.stringify({ model: opts.model, stream: true, messages: history }),
        signal,
      });
      if (!res.ok || !res.body) {
        history.pop();
        throw new Error(`${res.status} ${res.statusText}: ${(await res.text()).slice(0, 300)}`);
      }
      let answer = "";
      try {
        for await (const line of lines(res.body)) {
          if (!line.startsWith("data:")) continue;
          const text = parseSSEData(line.slice(5).trim());
          if (text) {
            answer += text;
            yield { type: "text", text };
          }
        }
      } finally {
        // Keep what was said, even when the user stopped the answer half-way.
        history.push({ role: "assistant", content: answer });
      }
    },
  };
}
