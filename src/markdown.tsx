import type { ReactNode } from "react";
import { theme, useTheme } from "./theme";

/**
 * Minimal markdown for model text: headings, bullet and numbered lists,
 * quotes, fenced code, and inline **bold**, *italic*, `code` and [links](url).
 * Built to stay readable while the text is still streaming (unclosed markers
 * are shown as plain text until they close).
 */
const INLINE = /(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|\[[^\]\n]+\]\([^)\n]+\))/g;

export function inline(text: string, key = ""): ReactNode[] {
  const t = theme();
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(INLINE)) {
    const tok = m[0];
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const k = `${key}-${i++}`;
    if (tok.startsWith("**") || tok.startsWith("__")) out.push(<b key={k}>{tok.slice(2, -2)}</b>);
    else if (tok.startsWith("`")) out.push(<span key={k} fg={t.accent}>{tok.slice(1, -1)}</span>);
    else if (tok.startsWith("[")) {
      const label = tok.slice(1, tok.indexOf("]"));
      const href = tok.slice(tok.indexOf("(") + 1, -1);
      out.push(<a key={k} href={href} fg={t.info}><u>{label}</u></a>);
    } else out.push(<i key={k}>{tok.slice(1, -1)}</i>);
    last = at + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text, color }: { text: string; color?: string }) {
  const t = useTheme();
  const fg = color ?? t.text;
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let code: string[] | null = null;

  lines.forEach((line, n) => {
    if (line.trimStart().startsWith("```")) {
      if (code) {
        blocks.push(
          <box key={`c${n}`} backgroundColor={t.sunk} paddingX={1}>
            <text fg={t.text}>{code.join("\n")}</text>
          </box>,
        );
        code = null;
      } else code = [];
      return;
    }
    if (code) {
      code.push(line);
      return;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const bullet = /^(\s*)[-*+]\s+(.*)$/.exec(line);
    const numbered = /^(\s*)(\d+)[.)]\s+(.*)$/.exec(line);
    const quote = /^>\s?(.*)$/.exec(line);
    if (heading) {
      blocks.push(
        <text key={n} fg={heading[1].length <= 2 ? t.accent : fg}>
          <b>{inline(heading[2], `h${n}`)}</b>
        </text>,
      );
    } else if (bullet) {
      blocks.push(
        <box key={n} flexDirection="row" paddingLeft={Math.floor(bullet[1].length / 2) * 2}>
          <text fg={t.accent}>{"• "}</text>
          <text fg={fg} flexShrink={1}>{inline(bullet[2], `b${n}`)}</text>
        </box>,
      );
    } else if (numbered) {
      blocks.push(
        <box key={n} flexDirection="row" paddingLeft={Math.floor(numbered[1].length / 2) * 2}>
          <text fg={t.accent}>{`${numbered[2]}. `}</text>
          <text fg={fg} flexShrink={1}>{inline(numbered[3], `n${n}`)}</text>
        </box>,
      );
    } else if (quote) {
      blocks.push(
        <box key={n} flexDirection="row">
          <text fg={t.faint}>{"│ "}</text>
          <text fg={t.muted} flexShrink={1}><i>{inline(quote[1], `q${n}`)}</i></text>
        </box>,
      );
    } else if (line.trim() === "") {
      if (n > 0 && n < lines.length - 1) blocks.push(<text key={n}> </text>);
    } else {
      blocks.push(<text key={n} fg={fg}>{inline(line, `p${n}`)}</text>);
    }
  });
  // Unclosed fence while streaming: show what has arrived so far.
  if (code) {
    blocks.push(
      <box key="c-open" backgroundColor={t.sunk} paddingX={1}>
        <text fg={t.text}>{(code as string[]).join("\n")}</text>
      </box>,
    );
  }
  return <box flexDirection="column">{blocks}</box>;
}
