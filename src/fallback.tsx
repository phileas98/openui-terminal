import { theme, useTheme } from "./theme";
import { isElement, str } from "./util";
import type { TerminalComponent } from "./components/types";

const TEXT_KEYS = ["title", "label", "text", "value", "heading", "name", "description", "subtitle", "body"];

/**
 * Renderer used for any component that has no terminal renderer yet. It never
 * hides content: it prints the component's text props and renders every nested
 * element, so an unknown component degrades into a readable block, not a crash.
 */
export function fallbackFor(name: string): TerminalComponent {
  const Fallback: TerminalComponent = ({ props, renderNode }) => {
    const t = useTheme();
    const lines = TEXT_KEYS.map((k) => str(props?.[k])).filter(Boolean);
    const nested = Object.values(props ?? {}).filter(
      (v) => isElement(v) || (Array.isArray(v) && v.some(isElement)),
    );
    return (
      <box flexDirection="column" border={["left"]} borderColor={t.faint} paddingLeft={1}>
        <text fg={t.faint}>{name}</text>
        {lines.map((l, i) => (
          <text key={i} fg={t.text}>
            {l}
          </text>
        ))}
        {nested.map((v, i) => (
          <box key={`n${i}`} flexDirection="column">
            {renderNode(v)}
          </box>
        ))}
      </box>
    );
  };
  return Fallback;
}
