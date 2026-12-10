// Terminal video player. Usage: bun examples/video.tsx [file or URL]
// space play/pause · ←→ seek 5 s · m sound · q quit
import { createCliRenderer } from "@opentui/core";
import { createRoot, useKeyboard, useTerminalDimensions } from "@opentui/react";
import { FocusProvider, VideoPlayer, autoTheme, imageMode, setTheme, themes, useFocusApi, useTheme, type ThemeName } from "../src";
import { useEffect } from "react";

const SRC = process.argv[2] ?? "https://www.openui.com/homepage/agents/ikea-kallax.mp4";

function Player() {
  const t = useTheme();
  const { width } = useTerminalDimensions();
  return (
    <box flexDirection="column" padding={1} gap={1}>
      <text fg={t.faint}>{`openui-terminal · video · images: ${imageMode()}   [space] play/pause  [←→] 5 s  [m] sound  [q] quit`}</text>
      <VideoPlayer src={SRC} title={SRC.split(/[\\/]/).pop()} width={Math.max(30, Math.min(width - 4, 120))} loop />
      <FocusFirst />
    </box>
  );
}

/** Focus the player at start so the keys work right away. */
function FocusFirst() {
  const api = useFocusApi();
  useEffect(() => {
    const id = setTimeout(() => api?.focusFirst(), 50);
    return () => clearTimeout(id);
  }, [api]);
  return null;
}

const renderer = await createCliRenderer({ exitOnCtrlC: false });
if (process.env.THEME && process.env.THEME in themes) setTheme(process.env.THEME as ThemeName);
else await autoTheme(renderer);
const quit = () => {
  renderer.destroy();
  process.exit(0);
};
function App() {
  useKeyboard((k) => (k.name === "q" || (k.ctrl && k.name === "c")) && quit());
  return (
    <FocusProvider>
      <Player />
    </FocusProvider>
  );
}
createRoot(renderer).render(<App />);
