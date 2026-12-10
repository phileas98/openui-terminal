import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { KeyEvent, Renderable } from "@opentui/core";
import { Renderer, type ActionEvent } from "@openuidev/react-lang";
import { editText, isPrintable } from "../edit";
import { useFocusApi, useFocusable } from "../focus";
import { useTheme } from "../theme";
import { ScrollView, textOf, type ScrollHandle } from "../view";
import type { ChatBackend } from "./backends";
import { planAction, stripFence } from "./messages";

type Turn =
  | { id: number; role: "user"; text: string; fromAction: boolean }
  | { id: number; role: "assistant"; text: string; activity: string[]; error?: string; done: boolean };

/** Drive the chat from code: used by the demo autopilot. */
export interface ChatController {
  /** Answers finished so far (completed, stopped or failed). */
  answers: () => number;
  /** Text shown by the focused control. */
  focusedText: () => string;
  focusInput: () => void;
  /** Empty the screen (the model keeps the conversation). */
  clear: () => void;
}

export interface ChatProps {
  backend: ChatBackend;
  /** A terminal library, from toTerminal(). */
  library: any;
  toolProvider?: any;
  /** Suggestions shown before the first message. */
  suggestions?: string[];
  /** Open a link from an @OpenUrl action. */
  openUrl?: (url: string) => void;
  /** Keys nobody used (no field focused): app shortcuts. */
  onUnhandledKey?: (key: KeyEvent) => void;
  controller?: Ref<ChatController>;
}

/**
 * A chat in the terminal: the user types, the model answers in OpenUI Lang and
 * each answer renders live as it streams. Buttons and forms in an answer send
 * the next turn, like OpenUI's web chat. Tab moves between the answers'
 * controls and the input; typing anywhere goes back to the input.
 */
export function Chat({ backend, library, toolProvider, suggestions = [], openUrl, onUnhandledKey, controller }: ChatProps) {
  const t = useTheme();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const nextId = useRef(0);
  const scroll = useRef<ScrollHandle>(null);
  const composer = useRef<ComposerHandle>(null);
  const finished = useRef(0);
  const focusedNode = useRef<Renderable | null>(null);
  const rememberFocus = useCallback((node: Renderable) => void (focusedNode.current = node), []);
  useImperativeHandle(
    controller,
    () => ({
      answers: () => finished.current,
      focusedText: () => textOf(focusedNode.current),
      focusInput: () => composer.current?.focus(),
      clear: () => setTurns([]),
    }),
    [],
  );

  const patchLast = (fn: (a: Extract<Turn, { role: "assistant" }>) => Partial<Extract<Turn, { role: "assistant" }>>) =>
    setTurns((ts) => {
      const last = ts[ts.length - 1];
      if (!last || last.role !== "assistant") return ts;
      return [...ts.slice(0, -1), { ...last, ...fn(last) }];
    });

  const send = useCallback(
    async (wire: string, shown: string, fromAction: boolean) => {
      if (abort.current) return; // one answer at a time
      const controller = new AbortController();
      abort.current = controller;
      setBusy(true);
      setTurns((ts) => [
        ...ts,
        { id: nextId.current++, role: "user", text: shown, fromAction },
        { id: nextId.current++, role: "assistant", text: "", activity: [], done: false },
      ]);
      try {
        for await (const event of backend.send(wire, controller.signal)) {
          if (event.type === "text") patchLast((a) => ({ text: a.text + event.text }));
          else if (event.type === "restart") patchLast(() => ({ text: "" }));
          else patchLast((a) => ({ activity: [...a.activity, event.text] }));
        }
      } catch (err) {
        if (!controller.signal.aborted) patchLast(() => ({ error: err instanceof Error ? err.message : String(err) }));
      } finally {
        patchLast(() => ({ done: true }));
        finished.current++;
        abort.current = null;
        setBusy(false);
        composer.current?.focus();
      }
    },
    [backend],
  );

  const onAction = useCallback(
    (event: ActionEvent) => {
      const plan = planAction(event);
      if (plan.kind === "send") void send(plan.turn, plan.label, true);
      else if (plan.kind === "open") openUrl?.(plan.url);
    },
    [send, openUrl],
  );

  // Typing while an answer's control has no use for the key: back to the input.
  const unhandled = useCallback(
    (key: KeyEvent) => {
      if (isPrintable(key) && !key.ctrl) composer.current?.type(key);
      else onUnhandledKey?.(key);
    },
    [onUnhandledKey],
  );

  const status = busy ? "answering… esc to stop" : "ready";
  return (
    <box flexDirection="column" flexGrow={1} gap={1}>
      <text fg={t.faint}>{`${backend.label} · ${status}   ⏎ send · shift+tab answer controls · pgup/pgdn scroll · ctrl+c quit`}</text>
      <ScrollView
        handle={scroll}
        onFocusNode={rememberFocus}
        streaming={busy}
        onUnhandledKey={unhandled}
        footer={<Composer handle={composer} busy={busy} onSubmit={(text) => void send(text, text, false)} onStop={() => abort.current?.abort()} onScroll={(by) => scroll.current?.scroll(by)} />}
      >
        <box flexDirection="column" gap={1} paddingRight={1}>
          {turns.length === 0 && <Welcome suggestions={suggestions} />}
          {turns.map((turn) =>
            turn.role === "user" ? (
              <text key={turn.id} fg={turn.fromAction ? t.muted : t.text}>
                <span fg={t.accent}>{turn.fromAction ? "↳ " : "› "}</span>
                {turn.text}
              </text>
            ) : (
              <Answer key={turn.id} turn={turn} library={library} toolProvider={toolProvider} onAction={onAction} />
            ),
          )}
        </box>
      </ScrollView>
    </box>
  );
}

function Answer({ turn, library, toolProvider, onAction }: { turn: Extract<Turn, { role: "assistant" }>; library: any; toolProvider?: any; onAction: (e: ActionEvent) => void }) {
  const t = useTheme();
  const response = stripFence(turn.text);
  return (
    <box flexDirection="column" gap={1}>
      {turn.activity.length > 0 && (
        <box flexDirection="column">
          {turn.activity.map((a, i) => (
            <text key={i} fg={t.faint}>{`  ⋯ ${a}`}</text>
          ))}
        </box>
      )}
      {!response.trim() && !turn.done && <text fg={t.faint}>thinking…</text>}
      {response.trim() && <Renderer response={response} library={library} isStreaming={!turn.done} toolProvider={toolProvider} onAction={onAction} />}
      {turn.error && <text fg={t.danger}>{`✕ ${turn.error}`}</text>}
    </box>
  );
}

function Welcome({ suggestions }: { suggestions: string[] }) {
  const t = useTheme();
  return (
    <box flexDirection="column">
      <text fg={t.text}>Ask for an interface, not just an answer.</text>
      {suggestions.map((s) => (
        <text key={s} fg={t.muted}>
          <span fg={t.faint}>{"  · "}</span>
          {s}
        </text>
      ))}
    </box>
  );
}

/* ------------------------------------------------------------------ */
/* Input line                                                          */
/* ------------------------------------------------------------------ */

interface ComposerHandle {
  focus: () => void;
  /** Focus the input and type this key into it. */
  type: (key: KeyEvent) => void;
}

interface ComposerProps {
  busy: boolean;
  onSubmit: (text: string) => void;
  onStop: () => void;
  onScroll: (by: number | "page" | "-page") => void;
  handle: Ref<ComposerHandle>;
}

function Composer({ busy, onSubmit, onStop, onScroll, handle }: ComposerProps) {
  const t = useTheme();
  // Keys can come faster than renders: edit through a ref, render from state.
  const live = useRef({ value: "", cursor: 0 });
  const [, redraw] = useState(0);
  const set = (value: string, cursor: number) => {
    live.current = { value, cursor };
    redraw((n) => n + 1);
  };

  const onKey = (key: KeyEvent): boolean => {
    if (key.name === "escape") {
      if (busy) onStop();
      return true; // keep the input focused
    }
    if (key.name === "return" || key.name === "enter") {
      const text = live.current.value.trim();
      if (text && !busy) {
        onSubmit(text);
        set("", 0);
      }
      return true;
    }
    if (key.name === "pageup") return onScroll("-page"), true;
    if (key.name === "pagedown") return onScroll("page"), true;
    if (key.name === "up") return onScroll(-1), true;
    if (key.name === "down") return onScroll(1), true;
    const r = editText(live.current.value, live.current.cursor, key, false);
    if (!r) return false;
    set(r[0], r[1]);
    return true;
  };

  const { ref, focused, focus } = useFocusable({
    kind: "text",
    onKey,
    onPaste: (text) => {
      const { value, cursor } = live.current;
      const clean = text.replace(/\s*\n\s*/g, " ");
      set(value.slice(0, cursor) + clean + value.slice(cursor), cursor + clean.length);
    },
  });

  useImperativeHandle(handle, () => ({ focus, type: (key) => (focus(), onKey(key)) }), [focus, busy]);
  // Start in the input.
  const api = useFocusApi();
  useEffect(() => focus(), [api]);

  const { value, cursor } = live.current;
  return (
    <box ref={ref} flexDirection="row" backgroundColor={t.sunk} paddingX={1} marginTop={1} onMouseDown={focus}>
      <text fg={focused ? t.accent : t.faint}>{"› "}</text>
      {!value && !focused ? (
        <text fg={t.faint}>{busy ? "answering…" : "Tab here to type"}</text>
      ) : (
        <text fg={t.text}>
          {value.slice(0, cursor)}
          {focused ? <span bg={t.accent} fg={t.onAccent}>{value[cursor] ?? " "}</span> : value[cursor] ?? ""}
          {value.slice(cursor + 1)}
          {!value && <span fg={t.faint}>{busy ? " answering… (esc to stop)" : " Describe what you want to see"}</span>}
        </text>
      )}
    </box>
  );
}
