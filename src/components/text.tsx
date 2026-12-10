import { Markdown, inline } from "../markdown";
import { theme, toneColor, useTheme } from "../theme";
import { str } from "../util";
import type { TerminalComponent } from "./types";

export const TextContent: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const size = props.size ?? "default";
  const text = str(props.text);
  if (size === "large-heavy" || size === "large") {
    return (
      <text fg={size === "large-heavy" ? t.accent : t.text}>
        <b>{inline(text, "tc")}</b>
      </text>
    );
  }
  if (size === "small-heavy") {
    return (
      <text fg={t.muted}>
        <b>{inline(text, "tc")}</b>
      </text>
    );
  }
  return <Markdown text={text} color={size === "small" ? t.muted : t.text} />;
};

export const MarkDownRenderer: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const body = <Markdown text={str(props.textMarkdown)} />;
  if (props.variant === "card") {
    return (
      <box border borderStyle="rounded" borderColor={t.border} paddingX={1}>
        {body}
      </box>
    );
  }
  if (props.variant === "sunk") {
    return (
      <box backgroundColor={t.sunk} paddingX={1}>
        {body}
      </box>
    );
  }
  return body;
};

const TONE_GLYPH: Record<string, string> = {
  info: "ℹ",
  success: "✓",
  warning: "!",
  error: "✕",
  danger: "✕",
  neutral: "•",
};

function CalloutBox({ tone, title, description }: { tone: string; title: string; description: string }) {
  const t = useTheme();
  const color = toneColor(tone);
  return (
    <box flexDirection="row" border={["left"]} borderColor={color} paddingLeft={1}>
      <box flexDirection="column" flexShrink={1}>
        {title ? (
          <text fg={color}>
            <b>{`${TONE_GLYPH[tone] ?? "•"} ${title}`}</b>
          </text>
        ) : null}
        {description ? <Markdown text={description} color={t.text} /> : null}
      </box>
    </box>
  );
}

export const Callout: TerminalComponent = ({ props }) => {
  if (props.visible === false) return null;
  return <CalloutBox tone={props.variant ?? "info"} title={str(props.title)} description={str(props.description)} />;
};

export const TextCallout: TerminalComponent = ({ props }) => (
  <CalloutBox tone={props.variant ?? "neutral"} title={str(props.title)} description={str(props.description)} />
);

export const CodeBlock: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const lang = str(props.language);
  return (
    <box flexDirection="column" backgroundColor={t.sunk} paddingX={1}>
      {lang ? <text fg={t.faint}>{lang}</text> : null}
      <text fg={t.text}>{str(props.codeString).replace(/\n$/, "")}</text>
    </box>
  );
};

export const Label: TerminalComponent = ({ props }) => <text fg={useTheme().muted}>{str(props.text)}</text>;

function subtextColor(variant: string | undefined, subtext: string): string {
  const t = theme();
  if (variant === "metric") {
    if (subtext.trim().startsWith("+")) return t.success;
    if (subtext.trim().startsWith("-") || subtext.trim().startsWith("−")) return t.danger;
  }
  return t.muted;
}

function TextLine({ props, bold }: { props: Record<string, any>; bold: boolean }) {
  const t = useTheme();
  const value = str(props.value);
  const subtext = str(props.subtext);
  return (
    <text fg={t.text}>
      {bold ? <b>{value}</b> : value}
      {subtext ? <span fg={subtextColor(props.subtextVariant, subtext)}>{`  ${subtext}`}</span> : null}
    </text>
  );
}

export const Text: TerminalComponent = ({ props }) => <TextLine props={props} bold={false} />;
export const BoldText: TerminalComponent = ({ props }) => <TextLine props={props} bold />;

function Trend({ trend }: { trend?: { direction?: string; value?: number } }) {
  const t = useTheme();
  if (!trend || trend.value == null) return null;
  const up = trend.direction !== "down";
  return <span fg={up ? t.success : t.danger}>{`  ${up ? "▲" : "▼"} ${Math.abs(Number(trend.value))}%`}</span>;
}

export const MetricIndicatorInline: TerminalComponent = ({ props }) => {
  const t = useTheme();
  return (
    <text fg={t.text}>
      <b>{str(props.value)}</b>
      <Trend trend={props.trend} />
      {props.subtext ? <span fg={t.muted}>{`  ${str(props.subtext)}`}</span> : null}
    </text>
  );
};

export const MetricIndicatorWithStrikethrough: TerminalComponent = ({ props }) => {
  const t = useTheme();
  return (
    <box flexDirection="column">
      <text fg={t.text}>
        <b>{str(props.value)}</b>
        {props.previousValue ? <span fg={t.faint}>{`  ${strike(str(props.previousValue))}`}</span> : null}
        <Trend trend={props.trend} />
      </text>
      {props.subtext ? <text fg={t.muted}>{str(props.subtext)}</text> : null}
    </box>
  );
};

/** Combining long stroke overlay: terminals render it as a strikethrough. */
function strike(text: string): string {
  return [...text].map((c) => c + "̶").join("");
}
