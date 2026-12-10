import { theme, useTheme } from "../theme";
import { alignFor, asArray, gapFor, justifyFor, str } from "../util";
import { DataOnly, type TerminalComponent } from "./types";

export const Stack: TerminalComponent = ({ props, renderNode }) => {
  const direction = props.direction === "row" ? "row" : "column";
  return (
    <box
      flexDirection={direction}
      gap={gapFor(direction, props.gap)}
      alignItems={alignFor(props.align)}
      justifyContent={justifyFor(props.justify)}
      flexWrap={props.wrap ? "wrap" : "no-wrap"}
      flexGrow={direction === "row" ? 0 : undefined}
    >
      {renderNode(props.children)}
    </box>
  );
};

export const Card: TerminalComponent = ({ props, renderNode }) => {
  const t = useTheme();
  const variant = props.variant ?? "card";
  const direction = props.direction === "row" ? "row" : "column";
  // Sunk cards are compact tiles (KPIs, notes): keep their lines together by default.
  const gap = variant === "sunk" && !props.gap && direction === "column" ? 0 : gapFor(direction, props.gap);
  const shared = {
    flexDirection: direction,
    gap,
    alignItems: alignFor(props.align ?? "stretch"),
    justifyContent: justifyFor(props.justify),
    flexWrap: props.wrap ? "wrap" : "no-wrap",
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  } as const;
  if (variant === "clear") return <box {...shared}>{renderNode(props.children)}</box>;
  if (variant === "sunk") {
    return (
      <box {...shared} backgroundColor={t.sunk} paddingX={1}>
        {renderNode(props.children)}
      </box>
    );
  }
  return (
    <box {...shared} border borderStyle="rounded" borderColor={t.border} paddingX={1}>
      {renderNode(props.children)}
    </box>
  );
};

export const CardHeader: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const title = str(props.title);
  const subtitle = str(props.subtitle);
  if (!title && !subtitle) return null;
  return (
    <box flexDirection="column" flexShrink={0}>
      {title ? (
        <text fg={t.text}>
          <b>{title}</b>
        </text>
      ) : null}
      {subtitle ? <text fg={t.muted}>{subtitle}</text> : null}
    </box>
  );
};

export const InlineHeader: TerminalComponent = ({ props }) => {
  const t = useTheme();
  return (
    <box flexDirection="column" flexShrink={0}>
      <text fg={t.accent}>
        <b>{str(props.heading)}</b>
      </text>
      {props.description ? <text fg={t.muted}>{str(props.description)}</text> : null}
    </box>
  );
};

export const Separator: TerminalComponent = ({ props }) => {
  const t = useTheme();
  if (props.orientation === "vertical") {
    return <box width={1} border={["left"]} borderColor={t.border} alignSelf="stretch" />;
  }
  return <box height={1} border={["top"]} borderColor={t.border} alignSelf="stretch" />;
};

export const Steps: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const items = asArray<any>(props.items).filter((it) => it?.props);
  return (
    <box flexDirection="column">
      {items.map((it, i) => {
        const last = i === items.length - 1;
        return (
          <box key={i} flexDirection="row">
            <box flexDirection="column" width={4}>
              <text fg={t.accent}>
                <b>{String(i + 1).padStart(2, " ")}</b>
              </text>
              {!last ? <text fg={t.faint}>{" │"}</text> : null}
            </box>
            <box flexDirection="column" flexShrink={1} paddingBottom={last ? 0 : 1}>
              <text fg={t.text}>
                <b>{str(it.props.title)}</b>
              </text>
              {it.props.details ? <text fg={t.muted}>{str(it.props.details)}</text> : null}
            </box>
          </box>
        );
      })}
    </box>
  );
};

export const StepsItem = DataOnly;
