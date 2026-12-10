import { ACTION_STEPS, useFormName, useFormValidation, useIsStreaming, useTriggerAction } from "@openuidev/react-lang";
import { useFocusable } from "../focus";
import { theme, useTheme } from "../theme";
import { str } from "../util";
import type { TerminalComponent } from "./types";

/**
 * Same click semantics as the official web Button: primary buttons inside a
 * form validate it first when the action talks to the assistant or runs a mutation.
 */
export function usePress(label: string, action: any, variant: string) {
  const triggerAction = useTriggerAction();
  const formName = useFormName();
  const formValidation = useFormValidation();
  return () => {
    if (formValidation && variant === "primary") {
      if (action?.steps) {
        const needsValid = action.steps.some(
          (s: any) =>
            s.type === ACTION_STEPS.ToAssistant ||
            s.type === "custom_action" ||
            (s.type === ACTION_STEPS.Run && s.refType === "mutation"),
        );
        if (needsValid && !formValidation.validateForm()) return;
      } else if (!formValidation.validateForm()) return;
    }
    triggerAction(label, formName, action);
  };
}

export const Button: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const label = str(props.label);
  const variant = props.variant ?? "primary";
  const destructive = props.type === "destructive";
  const streaming = useIsStreaming();
  const press = usePress(label, props.action, variant);
  const { ref, focused, focus } = useFocusable({ kind: "action", disabled: streaming, onActivate: press });
  const onMouseDown = streaming ? undefined : () => (focus(), press());
  const color = destructive ? t.danger : t.accent;

  if (variant === "primary") {
    return (
      <box ref={ref} flexDirection="row" flexShrink={0} onMouseDown={onMouseDown}>
        <text fg={focused ? color : "transparent"}>{"▸"}</text>
        <box backgroundColor={streaming ? t.faint : focused ? t.text : color} paddingX={1}>
          <text fg={t.onAccent}>
            <b>{label}</b>
          </text>
        </box>
      </box>
    );
  }
  if (variant === "secondary") {
    return (
      <box ref={ref} flexDirection="row" flexShrink={0} onMouseDown={onMouseDown}>
        <text fg={focused ? color : "transparent"}>{"▸"}</text>
        <text fg={streaming ? t.faint : destructive ? t.danger : t.text}>
          <span fg={focused ? color : t.border}>{"[ "}</span>
          {focused ? <b>{label}</b> : label}
          <span fg={focused ? color : t.border}>{" ]"}</span>
        </text>
      </box>
    );
  }
  return (
    <box ref={ref} flexDirection="row" flexShrink={0} onMouseDown={onMouseDown}>
      <text fg={focused ? color : "transparent"}>{"▸"}</text>
      <text fg={streaming ? t.faint : color}>{focused ? <b><u>{label}</u></b> : <u>{label}</u>}</text>
    </box>
  );
};

export const Buttons: TerminalComponent = ({ props, renderNode }) => (
  <box flexDirection={props.direction === "column" ? "column" : "row"} gap={props.direction === "column" ? 0 : 1} flexWrap="wrap">
    {renderNode(props.buttons)}
  </box>
);
