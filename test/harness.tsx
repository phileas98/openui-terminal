import { act, useState } from "react";
import { testRender } from "@opentui/react/test-utils";
import { Renderer } from "@openuidev/react-lang";
import { OpenUIView } from "../src";

const KEY: Record<string, string> = {
  tab: "TAB",
  "shift+tab": "TAB",
  enter: "RETURN",
  space: " ",
  esc: "ESCAPE",
  up: "ARROW_UP",
  down: "ARROW_DOWN",
  left: "ARROW_LEFT",
  right: "ARROW_RIGHT",
  backspace: "BACKSPACE",
  pageup: "\x1b[5~",
  pagedown: "\x1b[6~",
  home: "HOME",
};

/** Render an OpenUI Lang response in an off-screen terminal and return frames. */
export async function renderFrames(
  library: any,
  response: string,
  { width = 90, height = 40, chunks = 1, toolProvider, view = false }: { width?: number; height?: number; chunks?: number; toolProvider?: any; view?: boolean } = {},
) {
  let push: (s: string, streaming: boolean) => void = () => {};
  const actions: any[] = [];
  function Host() {
    const [state, set] = useState({ text: "", streaming: true });
    push = (text, streaming) => set({ text, streaming });
    const common = {
      response: state.text,
      library,
      isStreaming: state.streaming,
      toolProvider,
      onAction: (e: any) => actions.push(e),
    };
    return view ? (
      <box flexDirection="column" height="100%">
        <OpenUIView {...common} followStream={false} />
      </box>
    ) : (
      <Renderer {...common} />
    );
  }
  const setup = await testRender(<Host />, { width, height });
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });
      await setup.renderOnce();
    }
  };
  const frames: string[] = [];
  const capture = () => setup.captureCharFrame().replace(/[ \t]+$/gm, "").replace(/\n+$/, "");
  for (let c = 1; c <= chunks; c++) {
    const end = Math.round((response.length * c) / chunks);
    await act(async () => push(response.slice(0, end), c < chunks));
    await settle();
    frames.push(capture());
  }
  /** Send keys (names from KeyCodes or plain text) and wait for the UI to settle. */
  const keys = async (...input: string[]) => {
    for (const k of input) {
      await act(async () => {
        if (k in KEY) setup.mockInput.pressKey(KEY[k] as any, k === "shift+tab" ? { shift: true } : undefined);
        else await setup.mockInput.typeText(k);
      });
      await settle();
    }
  };
  return { frames, actions, settle, capture, setup, keys };
}
