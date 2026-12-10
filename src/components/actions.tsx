import { ACTION_STEPS, useFormName, useFormValidation, useIsStreaming, useTriggerAction } from "@openuidev/react-lang";
import { theme } from "../theme";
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
  const t = theme();
  const label = str(props.label);
  const variant = props.variant ?? "primary";
  const destructive = props.type === "destructive";
  const streaming = useIsStreaming();
  const press = usePress(label, props.action, variant);
  const onMouseDown = streaming ? undefined : press;
  const color = destructive ? t.danger : t.accent;

  if (variant === "primary") {
    return (
      <box backgroundColor={streaming ? t.faint : color} paddingX={1} flexShrink={0} onMouseDown={onMouseDown}>
        <text fg="#1A1814">
          <b>{label}</b>
        </text>
      </box>
    );
  }
  if (variant === "secondary") {
    return (
      <box flexShrink={0} onMouseDown={onMouseDown}>
        <text fg={streaming ? t.faint : destructive ? t.danger : t.text}>
          <span fg={t.border}>{"[ "}</span>
          {label}
          <span fg={t.border}>{" ]"}</span>
        </text>
      </box>
    );
  }
  return (
    <box flexShrink={0} onMouseDown={onMouseDown}>
      <text fg={streaming ? t.faint : color}>
        <u>{label}</u>
      </text>
    </box>
  );
};

export const Buttons: TerminalComponent = ({ props, renderNode }) => (
  <box flexDirection={props.direction === "column" ? "column" : "row"} gap={props.direction === "column" ? 0 : 2} flexWrap="wrap">
    {renderNode(props.buttons)}
  </box>
);
