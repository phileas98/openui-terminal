import { act, useState } from "react";
import { testRender } from "@opentui/react/test-utils";
import { Renderer } from "@openuidev/react-lang";

/** Render an OpenUI Lang response in an off-screen terminal and return frames. */
export async function renderFrames(
  library: any,
  response: string,
  { width = 90, height = 40, chunks = 1, toolProvider }: { width?: number; height?: number; chunks?: number; toolProvider?: any } = {},
) {
  let push: (s: string, streaming: boolean) => void = () => {};
  const actions: any[] = [];
  function Host() {
    const [state, set] = useState({ text: "", streaming: true });
    push = (text, streaming) => set({ text, streaming });
    return (
      <Renderer
        response={state.text}
        library={library}
        isStreaming={state.streaming}
        toolProvider={toolProvider}
        onAction={(e: any) => actions.push(e)}
      />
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
  return { frames, actions, settle, capture, setup };
}
