// Image diagnostics: shows the same photo three ways and writes image-check.json.
// Usage: bun examples/image-check.tsx   (press q to quit)
import { useEffect, useState } from "react";
import { createCliRenderer } from "@opentui/core";
import { createRoot, useKeyboard, useRenderer } from "@opentui/react";

const URL_ = process.env.IMG ?? "https://picsum.photos/id/1015/960/540.jpg";
const report: Record<string, unknown> = { url: URL_, errors: {} as Record<string, string>, protocols: {} as Record<string, string> };

function Probe({ id, ...props }: { id: string } & Record<string, any>) {
  return (
    <image
      ref={(r: any) => r && setTimeout(() => ((report.protocols as any)[id] = r.effectiveProtocol), 800)}
      source={URL_}
      fit="cover"
      protocol="auto"
      onError={(e: any) => ((report.errors as any)[id] = String(e?.message ?? e))}
      {...props}
    />
  );
}

function App({ quit }: { quit: () => void }) {
  const r: any = useRenderer();
  const [done, setDone] = useState(false);
  useKeyboard((k) => (k.name === "q" || (k.ctrl && k.name === "c")) && quit());
  useEffect(() => {
    const id = setTimeout(async () => {
      Object.assign(report, {
        capabilities: r.capabilities,
        resolution: r.resolution,
        terminal: { width: r.width, height: r.height },
        env: { TERM: process.env.TERM, TERM_PROGRAM: process.env.TERM_PROGRAM, WT_SESSION: !!process.env.WT_SESSION },
      });
      await Bun.write("image-check.json", JSON.stringify(report, null, 2));
      setDone(true);
    }, 2000);
    return () => clearTimeout(id);
  }, []);
  return (
    <box flexDirection="column" padding={1} gap={1}>
      <text>{`A: image alone · B: image on a colored box · C: image inside a scrollbox · ${done ? "report saved to image-check.json, press q" : "measuring…"}`}</text>
      <box flexDirection="row" gap={2}>
        <box flexDirection="column">
          <text>A</text>
          <Probe id="A_alone" width={30} height={9} />
        </box>
        <box flexDirection="column">
          <text>B</text>
          <box backgroundColor="#22201C" width={30} height={9}>
            <Probe id="B_on_box" width={30} height={9} />
          </box>
        </box>
        <box flexDirection="column" height={11}>
          <text>C</text>
          <scrollbox height={9} width={30}>
            <Probe id="C_scrollbox" width={30} height={9} />
          </scrollbox>
        </box>
      </box>
    </box>
  );
}

const renderer = await createCliRenderer({ exitOnCtrlC: false });
const quit = () => {
  renderer.destroy();
  process.exit(0);
};
createRoot(renderer).render(<App quit={quit} />);
