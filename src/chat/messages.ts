import { BuiltinActionType, buildMessage, type ActionEvent } from "@openuidev/react-lang";

/**
 * The user turn sent when someone clicks a @ToAssistant button or submits a
 * form. Same shape as OpenUI's web chat, so a model or backend that works there
 * reads terminal turns the same way: the button's message as content, and a
 * context block with "User clicked: …", the form values and any action context.
 */
export function actionToUserMessage(event: ActionEvent): string {
  const context: unknown[] = [`User clicked: ${event.humanFriendlyMessage}`];
  const extra = (event.params as Record<string, unknown> | undefined)?.["context"];
  if (event.formState || extra !== undefined) context.push(event.formState ?? {});
  if (extra !== undefined) context.push(extra);
  const built = buildMessage({ content: event.humanFriendlyMessage, context });
  return event.humanFriendlyMessage ? built : built.slice(built.indexOf("\n") + 1);
}

/** What a chat does with an action: send a turn, open a link, or nothing. */
export type ChatActionPlan = { kind: "send"; turn: string; label: string } | { kind: "open"; url: string } | { kind: "none" };

export function planAction(event: ActionEvent): ChatActionPlan {
  if (event.type === BuiltinActionType.ContinueConversation) {
    return { kind: "send", turn: actionToUserMessage(event), label: event.humanFriendlyMessage || "(form sent)" };
  }
  const url = (event.params as Record<string, unknown> | undefined)?.["url"];
  if (event.type === BuiltinActionType.OpenUrl && typeof url === "string") return { kind: "open", url };
  return { kind: "none" };
}

/**
 * Models sometimes wrap the program in a markdown fence. Drop an opening
 * ``` line (even while it is still streaming) and a closing one.
 */
export function stripFence(text: string): string {
  const open = /^\s*```[\w-]*[ \t]*(\r?\n|$)/.exec(text);
  if (!open) return text;
  const body = text.slice(open[0].length);
  return body.replace(/\r?\n```\s*$/, "");
}
