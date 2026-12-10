import { useEffect, useRef, useState, type ReactNode } from "react";
import { z } from "zod";
import { useRenderer } from "@opentui/react";
import { defineComponent, useFormName, useIsStreaming, useTriggerAction } from "@openuidev/react-lang";
import { useFocusable } from "../focus";
import { theme, useTheme } from "../theme";
import { asArray, cellWidth, pad, str } from "../util";
import { dim } from "./charts";

/**
 * Terminal-native components that have no web counterpart in the standard
 * library: what people do in a terminal with an agent (review a patch,
 * approve a command, follow a task). Added to a library with
 * toTerminal(lib, { extras: true }); the model sees them in library.prompt().
 */

/* ------------------------------------------------------------------ */
/* Small shared button                                                  */
/* ------------------------------------------------------------------ */

function TermButton({
  label,
  hint,
  tone = "accent",
  primary = false,
  disabled = false,
  onPress,
}: {
  label: string;
  hint?: string;
  tone?: "accent" | "success" | "danger" | "muted";
  primary?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const color = tone === "success" ? t.success : tone === "danger" ? t.danger : tone === "muted" ? t.muted : t.accent;
  const { ref, focused, focus } = useFocusable({ kind: "action", disabled, onActivate: onPress });
  const click = disabled ? undefined : () => (focus(), onPress());
  return (
    <box ref={ref} flexDirection="row" flexShrink={0} onMouseDown={click}>
      <text fg={focused ? color : "transparent"}>{"▸"}</text>
      {primary ? (
        <box backgroundColor={disabled ? t.faint : focused ? t.text : color} paddingX={1}>
          <text fg={t.onAccent}>
            <b>{label}</b>
            {hint ? `  ${hint}` : ""}
          </text>
        </box>
      ) : (
        <text fg={disabled ? t.faint : color}>
          <span fg={focused ? color : t.border}>{"[ "}</span>
          {focused ? <b>{label}</b> : label}
          {hint ? <span fg={t.faint}>{`  ${hint}`}</span> : null}
          <span fg={focused ? color : t.border}>{" ]"}</span>
        </text>
      )}
    </box>
  );
}

const actionSchema = z.any().optional();

/** Fire an action prop, or tell the assistant in plain words when the model gave none. */
function useFire() {
  const trigger = useTriggerAction();
  const formName = useFormName();
  return (label: string, action: unknown, fallbackMessage: string) => {
    if (action) trigger(label, formName, action as any);
    // No action given: the default action continues the conversation with this message.
    else trigger(fallbackMessage, formName);
  };
}

/* ------------------------------------------------------------------ */
/* Diff                                                                 */
/* ------------------------------------------------------------------ */

interface DiffLine {
  kind: "add" | "del" | "ctx" | "hunk" | "meta";
  text: string;
  oldNo?: number;
  newNo?: number;
}

/** Parse a unified diff; tolerates a missing header and partial (streaming) input. */
export function parsePatch(patch: string): DiffLine[] {
  const out: DiffLine[] = [];
  let oldNo = 1;
  let newNo = 1;
  for (const raw of patch.replace(/\r/g, "").split("\n")) {
    if (raw.startsWith("--- ") || raw.startsWith("+++ ") || raw.startsWith("diff ") || raw.startsWith("index ")) continue;
    const h = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(raw);
    if (h) {
      oldNo = Number(h[1]);
      newNo = Number(h[2]);
      out.push({ kind: "hunk", text: h[3].trim() });
    } else if (raw.startsWith("+")) out.push({ kind: "add", text: raw.slice(1), newNo: newNo++ });
    else if (raw.startsWith("-")) out.push({ kind: "del", text: raw.slice(1), oldNo: oldNo++ });
    else if (raw.startsWith("\\")) out.push({ kind: "meta", text: raw });
    else if (raw.length || out.length) out.push({ kind: "ctx", text: raw.startsWith(" ") ? raw.slice(1) : raw, oldNo: oldNo++, newNo: newNo++ });
  }
  while (out.length && out[out.length - 1].kind === "ctx" && out[out.length - 1].text === "") out.pop();
  return out;
}

const DiffSchema = z.object({
  path: z.string(),
  patch: z.string(),
  acceptAction: actionSchema,
  rejectAction: actionSchema,
});

export const Diff = defineComponent({
  name: "Diff",
  description:
    "Proposed change to one file as a unified diff (lines starting with + / - / space, @@ hunk headers). The user accepts or rejects it with buttons. Omit actions to let the user's choice go back to you as a message.",
  props: DiffSchema,
  component: ({ props }) => {
    const t = useTheme();
    const fire = useFire();
    const streaming = useIsStreaming();
    const [decision, setDecision] = useState<"accepted" | "rejected" | null>(null);
    const lines = parsePatch(str(props.patch));
    const adds = lines.filter((l) => l.kind === "add").length;
    const dels = lines.filter((l) => l.kind === "del").length;
    const numW = Math.max(2, ...lines.map((l) => String(l.newNo ?? l.oldNo ?? "").length));
    const path = str(props.path);
    const addBg = dim(t.success, 0.22);
    const delBg = dim(t.danger, 0.22);

    const decide = (d: "accepted" | "rejected") => {
      setDecision(d);
      if (d === "accepted") fire("Accept", props.acceptAction, `Accepted the changes to ${path}`);
      else fire("Reject", props.rejectAction, `Rejected the changes to ${path}`);
    };

    return (
      <box flexDirection="column" border borderStyle="rounded" borderColor={t.border} flexShrink={0}>
        <box flexDirection="row" justifyContent="space-between" paddingX={1}>
          <text fg={t.text}>
            <b>{path}</b>
          </text>
          <text>
            <span fg={t.success}>{`+${adds}`}</span> <span fg={t.danger}>{`−${dels}`}</span>
          </text>
        </box>
        <box flexDirection="column">
          {lines.map((l, i) => {
            if (l.kind === "hunk") {
              return (
                <text key={i} fg={t.info} bg={t.sunk}>
                  {` ${"⋯".padStart(numW)}  ${l.text}`}
                </text>
              );
            }
            if (l.kind === "meta") return <text key={i} fg={t.faint}>{`  ${l.text}`}</text>;
            const sign = l.kind === "add" ? "+" : l.kind === "del" ? "−" : " ";
            const fg = l.kind === "add" ? t.success : l.kind === "del" ? t.danger : t.muted;
            const bg = l.kind === "add" ? addBg : l.kind === "del" ? delBg : undefined;
            const no = String(l.kind === "del" ? l.oldNo : l.newNo).padStart(numW);
            return (
              <box key={i} flexDirection="row" backgroundColor={bg}>
                <text fg={t.faint} flexShrink={0}>{` ${no} `}</text>
                <text fg={fg} flexShrink={0}>{`${sign} `}</text>
                <text fg={l.kind === "ctx" ? t.muted : t.text}>{l.text || " "}</text>
              </box>
            );
          })}
        </box>
        <box flexDirection="row" gap={1} paddingX={1} paddingTop={1}>
          {decision ? (
            <text fg={decision === "accepted" ? t.success : t.danger}>
              <b>{decision === "accepted" ? "✓ Accepted" : "✕ Rejected"}</b>
            </text>
          ) : (
            <>
              <TermButton label="Accept" tone="success" primary disabled={streaming} onPress={() => decide("accepted")} />
              <TermButton label="Reject" tone="danger" disabled={streaming} onPress={() => decide("rejected")} />
            </>
          )}
        </box>
      </box>
    );
  },
});

/* ------------------------------------------------------------------ */
/* CommandBlock                                                         */
/* ------------------------------------------------------------------ */

const CommandSchema = z.object({
  command: z.string(),
  description: z.string().optional(),
  cwd: z.string().optional(),
  output: z.string().optional(),
  runAction: actionSchema,
});

export const CommandBlock = defineComponent({
  name: "CommandBlock",
  description:
    "A shell command the user reviews before it runs: Run, Edit (change it first) and Copy. Never claim a command ran; the user decides. output shows the result of a command that already ran.",
  props: CommandSchema,
  component: ({ props }) => {
    const t = useTheme();
    const fire = useFire();
    const renderer = useRenderer();
    const streaming = useIsStreaming();
    const original = str(props.command);
    const [cmd, setCmd] = useState<string | null>(null);
    const [editing, setEditing] = useState(false);
    const [status, setStatus] = useState<"" | "sent" | "copied">("");
    const command = cmd ?? original;
    const draft = useRef(command);

    const run = () => {
      setEditing(false);
      setStatus("sent");
      fire(`Run: ${command}`, props.runAction, `Run this command: ${command}`);
    };
    const copy = () => {
      renderer.copyToClipboardOSC52(command);
      setStatus("copied");
    };
    const edit = useFocusable({
      kind: editing ? "text" : "action",
      disabled: streaming,
      onActivate: () => {
        draft.current = command;
        setEditing(true);
      },
      onKey: (k) => {
        if (!editing) return false;
        if (k.name === "return" || k.name === "enter") return setCmd(draft.current), setEditing(false), true;
        if (k.name === "escape") return setEditing(false), true;
        if (k.name === "backspace") return (draft.current = draft.current.slice(0, -1)), setCmd(draft.current), true;
        if (!k.ctrl && !k.meta && k.sequence && k.sequence >= " ") return (draft.current += k.sequence), setCmd(draft.current), true;
        return true;
      },
    });

    return (
      <box flexDirection="column" flexShrink={0}>
        {props.description ? <text fg={t.muted}>{str(props.description)}</text> : null}
        <box flexDirection="column" backgroundColor={t.sunk} paddingX={1} border={["left"]} borderColor={editing ? t.accent : t.border}>
          {props.cwd ? <text fg={t.faint}>{str(props.cwd)}</text> : null}
          <text>
            <span fg={t.accent}>{"$ "}</span>
            <span fg={t.text}>{command}</span>
            {editing ? <span bg={t.accent}>{" "}</span> : null}
            {cmd != null && cmd !== original && !editing ? <span fg={t.faint}>{"  (edited)"}</span> : null}
          </text>
          {props.output ? <text fg={t.muted}>{str(props.output).replace(/\n$/, "")}</text> : null}
        </box>
        <box flexDirection="row" gap={1} paddingTop={0}>
          <TermButton label="Run" hint="⏎" primary disabled={streaming} onPress={run} />
          <box ref={edit.ref} flexShrink={0} onMouseDown={() => (edit.focus(), (draft.current = command), setEditing(true))}>
            <text fg={edit.focused ? t.accent : t.text}>
              <span fg={edit.focused ? t.accent : "transparent"}>{"▸"}</span>
              <span fg={edit.focused ? t.accent : t.border}>{"[ "}</span>
              {editing ? "⏎ done · esc" : "Edit"}
              <span fg={edit.focused ? t.accent : t.border}>{" ]"}</span>
            </text>
          </box>
          <TermButton label="Copy" disabled={streaming} onPress={copy} />
          {status ? <text fg={t.success}>{status === "sent" ? "  ✓ sent to the assistant" : "  ✓ copied"}</text> : null}
        </box>
      </box>
    );
  },
});

/* ------------------------------------------------------------------ */
/* TaskProgress                                                         */
/* ------------------------------------------------------------------ */

const STATUS = ["pending", "running", "done", "failed", "skipped"] as const;

const TaskStep = defineComponent({
  name: "TaskStep",
  description: "One step of a TaskProgress. status: pending | running | done | failed | skipped. detail is a short note (a file name, an error).",
  props: z.object({ label: z.string(), status: z.enum(STATUS).optional(), detail: z.string().optional() }),
  component: () => null,
});
export { TaskStep };

const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

function useSpinner(active: boolean) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setFrame((f) => (f + 1) % SPINNER.length), 90);
    return () => clearInterval(id);
  }, [active]);
  return SPINNER[frame];
}

export const TaskProgress = defineComponent({
  name: "TaskProgress",
  description:
    "Checklist of what you are doing, with a live status per step and an overall progress bar. Bind statuses to $variables or Query results to update them without a new answer.",
  props: z.object({ title: z.string().optional(), steps: z.array(TaskStep.ref) }),
  component: ({ props }) => {
    const t = useTheme();
    const steps = asArray<any>(props.steps)
      .filter((s) => s?.props)
      .map((s) => ({ label: str(s.props.label), status: (s.props.status ?? "pending") as (typeof STATUS)[number], detail: str(s.props.detail) }));
    const running = steps.some((s) => s.status === "running");
    const spin = useSpinner(running);
    const done = steps.filter((s) => s.status === "done" || s.status === "skipped").length;
    const failed = steps.some((s) => s.status === "failed");
    const width = 24;
    const filled = steps.length ? Math.round((done / steps.length) * width) : 0;
    const glyph = (s: (typeof STATUS)[number]) =>
      s === "done" ? ["✓", t.success] : s === "failed" ? ["✕", t.danger] : s === "running" ? [spin, t.accent] : s === "skipped" ? ["–", t.faint] : ["○", t.faint];

    return (
      <box flexDirection="column" flexShrink={0}>
        <box flexDirection="row" gap={2}>
          {props.title ? (
            <text fg={t.text}>
              <b>{str(props.title)}</b>
            </text>
          ) : null}
          <text>
            <span fg={failed ? t.danger : t.accent}>{"━".repeat(filled)}</span>
            <span fg={t.border}>{"─".repeat(width - filled)}</span>
            <span fg={t.muted}>{`  ${done}/${steps.length}`}</span>
          </text>
        </box>
        {steps.map((s, i) => {
          const [g, c] = glyph(s.status);
          return (
            <box key={i} flexDirection="row">
              <text fg={c} flexShrink={0}>{` ${g} `}</text>
              <text fg={s.status === "pending" || s.status === "skipped" ? t.muted : t.text}>
                {s.status === "running" ? <b>{s.label}</b> : s.label}
                {s.detail ? <span fg={s.status === "failed" ? t.danger : t.faint}>{`  ${s.detail}`}</span> : null}
              </text>
            </box>
          );
        })}
      </box>
    );
  },
});

/* ------------------------------------------------------------------ */
/* Registration                                                         */
/* ------------------------------------------------------------------ */

import { FileTree, JsonTree, LogTail } from "./inspect";

export const agentComponents = [Diff, CommandBlock, TaskProgress, TaskStep, FileTree, JsonTree, LogTail];

export const agentGroup = {
  name: "Terminal (agent)",
  components: agentComponents.map((c) => c.name),
  notes: [
    "- These render only in a terminal. Put them in the root Stack (or any Stack), not inside Card.",
    '- Code changes: one Diff per file, e.g. Diff("src/app.ts", "@@ -1,3 +1,3 @@\\n import x\\n-const a = 1\\n+const a = 2")',
    '- Commands to run: CommandBlock("npm test", "Run the test suite"). The user runs it; never say it already ran.',
    '- Work in progress: TaskProgress("Migrating", [TaskStep("Read config", "done"), TaskStep("Update imports", "running", "12 files")])',
    '- Files: FileTree(["src/app.ts", "src/lib/db.ts", "README.md"], "Changed files", [{path: "src/app.ts", status: "modified"}])',
    '- JSON (API response, config): JsonTree({status: 200, data: {items: [1, 2]}}, "GET /orders")',
    '- Logs: LogTail(["12:01 INFO started", "12:02 ERROR timeout on db"], "api.log", "timeout")',
  ],
};
