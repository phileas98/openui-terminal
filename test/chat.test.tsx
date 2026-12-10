import { act } from "react";
import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testRender } from "@opentui/react/test-utils";
import { BuiltinActionType } from "@openuidev/react-lang";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import {
  Chat,
  actionToUserMessage,
  claudeArgs,
  claudeCode,
  claudeEnv,
  explainClaudeError,
  openAICompatible,
  parseClaudeLine,
  parseSSEData,
  planAction,
  stripFence,
  toTerminal,
  describeTool,
  type ChatBackend,
  type ChatEvent,
} from "../src";

const library = toTerminal(openuiLibrary, { extras: true });
const FAKE = [process.execPath, join(import.meta.dir, "fixtures", "fake-claude.ts")];

/** The final answer text, applying restarts, plus the activity lines. */
async function collect(it: AsyncIterable<ChatEvent>) {
  let text = "";
  const activity: string[] = [];
  for await (const e of it) {
    if (e.type === "text") text += e.text;
    else if (e.type === "restart") text = "";
    else activity.push(e.text);
  }
  return Object.assign(text, { activity });
}

describe("Claude Code backend", () => {
  test("reads text deltas, the session id and errors from stream-json lines", () => {
    expect(parseClaudeLine('{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"ab"}}}')).toEqual([{ kind: "text", text: "ab" }]);
    expect(parseClaudeLine('{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"x"}}}')).toEqual([]);
    expect(parseClaudeLine('{"type":"system","subtype":"init","session_id":"s1"}')).toEqual([{ kind: "session", id: "s1" }]);
    expect(parseClaudeLine('{"type":"result","is_error":true,"result":"Not signed in","session_id":"s1"}')).toEqual([
      { kind: "session", id: "s1" },
      { kind: "error", message: "Not signed in" },
    ]);
    expect(parseClaudeLine("not json")).toEqual([]);
    expect(parseClaudeLine('{"type":"stream_event","event":{"type":"message_start"}}')).toEqual([{ kind: "message" }]);
    expect(parseClaudeLine('{"type":"assistant","message":{"content":[{"type":"text","text":"x"},{"type":"tool_use","name":"Grep","input":{"pattern":"TODO"}}]}}')).toEqual([
      { kind: "tool", name: "Grep", input: { pattern: "TODO" } },
    ]);
    expect(describeTool("Read", { file_path: "/w/src/a.ts" }, "/w")).toBe("read src/a.ts");
    expect(describeTool("Grep", { pattern: "TODO", path: "/w/src" }, "/w")).toBe('search "TODO" in src');
  });

  test("runs without Claude Code's own tools and resumes only after the first turn", () => {
    const first = claudeArgs("/p.txt", {});
    expect(first).toContain("--include-partial-messages");
    expect(first.slice(first.indexOf("--tools"), first.indexOf("--tools") + 2)).toEqual(["--tools", ""]);
    const reading = claudeArgs("/p.txt", { readProject: true });
    expect(reading.slice(reading.indexOf("--tools"), reading.indexOf("--tools") + 2)).toEqual(["--tools", "Read,Glob,Grep"]);
    expect(first).not.toContain("--resume");
    expect(claudeArgs("/p.txt", { resume: "s9", model: "haiku" })).toEqual(expect.arrayContaining(["--resume", "s9", "--model", "haiku"]));
  });

  test("streams two turns through the CLI: prompt file, stdin, then --resume", async () => {
    const log = join(await mkdtemp(join(tmpdir(), "fake-claude-")), "log.txt");
    process.env.FAKE_CLAUDE_LOG = log;
    const backend = claudeCode({ systemPrompt: "SYSTEM PROMPT", bin: FAKE });
    const first = await collect(backend.send("first question"));
    expect(String(first)).toBe('root = Card([title])\ntitle = TextContent("Hi")');
    expect(first.activity).toEqual(["read src/app.ts"]);
    await collect(backend.send("second question"));

    const calls = (await readFile(log, "utf8")).trim().split("\n");
    expect(calls[1]).toBe("STDIN first question");
    expect(calls[0]).not.toContain("--resume");
    expect(calls[2]).toContain("--resume sess-1");
    expect(calls[3]).toBe("STDIN second question");
    const promptFile = calls[0].match(/--system-prompt-file (\S+)/)![1];
    expect(await readFile(promptFile, "utf8")).toBe("SYSTEM PROMPT");
  });

  test("answers from the subscription: no user settings, no routing variables", () => {
    expect(claudeArgs("/p.txt", {})).toEqual(expect.arrayContaining(["--setting-sources", "project,local"]));
    expect(claudeArgs("/p.txt", { auth: "inherit" })).not.toContain("--setting-sources");
    const env = { PATH: "/bin", ANTHROPIC_API_KEY: "k", ANTHROPIC_BASE_URL: "https://gateway", ANTHROPIC_DEFAULT_OPUS_MODEL: "x", ANTHROPIC_LOG: "debug" };
    expect(Object.keys(claudeEnv(env, "subscription")).sort()).toEqual(["ANTHROPIC_LOG", "PATH"]);
    expect(claudeEnv(env, "inherit")).toEqual(env);
    expect(explainClaudeError("Not logged in · Please run /login")).toContain("/login");
  });

  test("a missing CLI is a clear error", async () => {
    const backend = claudeCode({ systemPrompt: "x", bin: "/nope/claude" });
    expect(collect(backend.send("hi"))).rejects.toThrow();
  });
});

describe("OpenAI-compatible backend", () => {
  test("streams server-sent events and keeps the history", async () => {
    const bodies: any[] = [];
    const fakeFetch = (async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      const sse = ['data: {"choices":[{"delta":{"content":"root = "}}]}', 'data: {"choices":[{"delta":{"content":"Card([])"}}]}', "data: [DONE]", ""].join("\n\n");
      return new Response(sse, { headers: { "content-type": "text/event-stream" } });
    }) as unknown as typeof fetch;
    const backend = openAICompatible({ systemPrompt: "SYS", baseUrl: "https://example.test/v1/", apiKey: "k", model: "m", fetch: fakeFetch });
    expect(String(await collect(backend.send("one")))).toBe("root = Card([])");
    await collect(backend.send("two"));
    expect(bodies[1].messages.map((m: any) => `${m.role}:${m.content}`)).toEqual(["system:SYS", "user:one", "assistant:root = Card([])", "user:two"]);
    expect(bodies[0].stream).toBe(true);
    expect(parseSSEData("[DONE]")).toBe("");
  });
});

describe("chat messages", () => {
  test("an action becomes the same user turn as in OpenUI's web chat", () => {
    const event = { type: BuiltinActionType.ContinueConversation, humanFriendlyMessage: "Book it", formState: { room: { value: "A" } }, params: {} } as any;
    const turn = actionToUserMessage(event);
    expect(turn).toBe(']]>openui:content\nBook it\n]]>openui:context\n["User clicked: Book it",{"room":{"value":"A"}}]');
    expect(planAction(event)).toEqual({ kind: "send", turn, label: "Book it" });
    expect(planAction({ type: BuiltinActionType.OpenUrl, params: { url: "https://x.test" } } as any)).toEqual({ kind: "open", url: "https://x.test" });
  });

  test("markdown fences around the program are dropped, even mid-stream", () => {
    expect(stripFence("```openui\nroot = Card([])\n```")).toBe("root = Card([])");
    expect(stripFence("```\nroot = Ca")).toBe("root = Ca");
    expect(stripFence("``")).toBe("``");
    expect(stripFence("root = Card([])")).toBe("root = Card([])");
  });
});

/** Answers with a card and a @ToAssistant button, in small chunks like a model. */
function fakeBackend(): ChatBackend & { sent: string[] } {
  const sent: string[] = [];
  return {
    label: "fake",
    sent,
    async *send(turn) {
      sent.push(turn);
      yield { type: "activity", text: "read README.md" };
      yield { type: "text", text: "Checking the readme." };
      yield { type: "restart" };
      const answer = `root = Card([t, b])\nt = TextContent("Answer ${sent.length}")\nb = Buttons([Button("Go on", Action([@ToAssistant("Go on please")]))])`;
      for (const part of answer.match(/.{1,6}/gs)!) {
        await new Promise((r) => setTimeout(r, 1));
        yield { type: "text", text: part };
      }
    },
  };
}

describe("Chat", () => {
  test("type, send, watch the answer render, then continue with its button", async () => {
    const backend = fakeBackend();
    const s = await testRender(
      <box flexDirection="column" height="100%">
        <Chat backend={backend} library={library} suggestions={["Show my CPU"]} />
      </box>,
      { width: 90, height: 30 },
    );
    const settle = async (ms = 10) => {
      for (let i = 0; i < 6; i++) {
        await act(async () => void (await new Promise((r) => setTimeout(r, ms))));
        await s.renderOnce();
      }
    };
    const frame = () => s.captureCharFrame();
    await settle();
    expect(frame()).toContain("Show my CPU");

    await act(async () => void (await s.mockInput.typeText("hello there")));
    await settle();
    expect(frame()).toContain("hello there");
    await act(async () => s.mockInput.pressKey("RETURN" as any));
    await settle(30);
    expect(backend.sent).toEqual(["hello there"]);
    expect(frame()).toContain("› hello there");
    expect(frame()).toContain("Answer 1");
    expect(frame()).toContain("⋯ read README.md");
    expect(frame()).not.toContain("Checking the readme");
    expect(frame()).not.toContain("Show my CPU");

    // Shift+Tab from the input reaches the answer's button; Enter sends the next turn.
    await act(async () => s.mockInput.pressKey("TAB" as any, { shift: true }));
    await settle();
    await act(async () => s.mockInput.pressKey("RETURN" as any));
    await settle(30);
    expect(backend.sent[1]).toContain("User clicked: Go on please");
    expect(frame()).toContain("↳ Go on please");
    expect(frame()).toContain("Answer 2");

    // Typing while a button is focused goes back to the input.
    await act(async () => s.mockInput.pressKey("TAB" as any, { shift: true }));
    await settle();
    await act(async () => void (await s.mockInput.typeText("x")));
    await settle();
    expect(frame()).toMatch(/› x/);
  });

  test("a backend error shows in the conversation", async () => {
    const broken: ChatBackend = {
      label: "broken",
      async *send() {
        throw new Error("Not signed in");
      },
    };
    const s = await testRender(<Chat backend={broken} library={library} />, { width: 80, height: 20 });
    await act(async () => void (await s.mockInput.typeText("hi")));
    await act(async () => s.mockInput.pressKey("RETURN" as any));
    for (let i = 0; i < 5; i++) {
      await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
      await s.renderOnce();
    }
    expect(s.captureCharFrame()).toContain("✕ Not signed in");
  });
});
