import { act, createRef } from "react";
import { describe, expect, test } from "bun:test";
import { testRender } from "@opentui/react/test-utils";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { Chat, ScriptError, parseScript, runAutopilot, toTerminal, type ChatBackend, type ChatController } from "../src";

const library = toTerminal(openuiLibrary, { extras: true });

describe("autopilot script", () => {
  test("parses every step and skips comments", () => {
    const steps = parseScript(`# demo
wait 1.5
say Show my CPU
key down x3
key shift+tab
type 4
focus Book
await
clear`);
    expect(steps).toEqual([
      { op: "wait", seconds: 1.5 },
      { op: "say", text: "Show my CPU" },
      { op: "key", key: "down", times: 3 },
      { op: "key", key: "shift+tab", times: 1 },
      { op: "type", text: "4" },
      { op: "focus", text: "Book" },
      { op: "await" },
      { op: "clear" },
    ]);
  });

  test("points at the line of a mistake", () => {
    expect(() => parseScript("say hi\nkey ctrl+z")).toThrow(new ScriptError('line 2: unknown key "ctrl+z"'));
    expect(() => parseScript("wait soon")).toThrow(/line 1/);
    expect(() => parseScript("jump")).toThrow(/unknown step/);
  });

  test("the bundled demo script is valid", async () => {
    const steps = parseScript(await Bun.file(new URL("../demo/autopilot.txt", import.meta.url)).text());
    expect(steps.filter((s) => s.op === "say").length).toBe(4);
  });
});

/** First turn: a form. Later turns: echo what was received. */
function formBackend(): ChatBackend & { sent: string[] } {
  const sent: string[] = [];
  return {
    label: "fake",
    sent,
    async *send(turn) {
      sent.push(turn);
      const answer =
        sent.length === 1
          ? `root = Form("f", btns, [c])\nc = FormControl("Name", Input("who", "Your name"))\nbtns = Buttons([Button("Send", Action([@ToAssistant("Send")]), "primary")])`
          : `root = TextContent("Got turn ${sent.length}")`;
      for (const part of answer.match(/.{1,8}/gs)!) {
        await new Promise((r) => setTimeout(r, 2));
        yield { type: "text", text: part };
      }
    },
  };
}

describe("autopilot in the chat", () => {
  test("types, waits for answers, fills a form, submits it and clears", async () => {
    const backend = formBackend();
    const chat = createRef<ChatController>();
    const s = await testRender(
      <box flexDirection="column" height="100%">
        <Chat backend={backend} library={library} controller={chat} />
      </box>,
      { width: 90, height: 30 },
    );
    // Keep drawing while the autopilot runs, like the real render loop.
    let drawing = true;
    const loop = (async () => {
      while (drawing) {
        await act(async () => void (await new Promise((r) => setTimeout(r, 15))));
        await s.renderOnce();
      }
    })();

    const script = parseScript(`say make me a form
focus Your name
type Ada
focus Send
key enter
await`);
    await runAutopilot(
      script,
      {
        press: (bytes) => s.renderer.stdin.emit("data", Buffer.from(bytes)),
        answers: () => chat.current!.answers(),
        focusedText: () => chat.current!.focusedText(),
        focusInput: () => chat.current!.focusInput(),
        clear: () => chat.current!.clear(),
      },
      { typingMs: 1, keyMs: 30 },
    );
    expect(backend.sent[0]).toBe("make me a form");
    expect(backend.sent[1]).toContain('"Ada"');
    expect(s.captureCharFrame()).toContain("Got turn 2");

    await runAutopilot(parseScript("clear"), { press: () => {}, answers: () => 0, focusedText: () => "", focusInput: () => {}, clear: () => chat.current!.clear() });
    await new Promise((r) => setTimeout(r, 100));
    expect(s.captureCharFrame()).not.toContain("Got turn 2");
    drawing = false;
    await loop;
  }, 20000);
});
