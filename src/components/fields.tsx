import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { KeyEvent } from "@opentui/core";
import {
  FormNameContext,
  FormValidationContext,
  parseStructuredRules,
  useCreateFormValidation,
  useFormName,
  useFormValidation,
  useIsStreaming,
  useSetDefaultValue,
  useStateField,
} from "@openuidev/react-lang";
import { useFocusable } from "../focus";
import { theme, useTheme } from "../theme";
import { asArray, cellWidth, str } from "../util";
import { iconGlyph } from "./data";
import { DataOnly, type TerminalComponent } from "./types";
import { editText } from "../edit";
import { Calendar, addDays, addMonths, fromDay, toDay } from "./calendar";

/* ------------------------------------------------------------------ */
/* Shared plumbing: same field wiring as the official web components. */
/* ------------------------------------------------------------------ */

function useField(props: Record<string, any>) {
  const isStreaming = useIsStreaming();
  const formValidation = useFormValidation();
  const field = useStateField<any>(props.name, props.value);
  const rules = useMemo(() => parseStructuredRules(props.rules), [props.rules]);
  const hasRules = rules.length > 0;
  useEffect(() => {
    if (!isStreaming && hasRules && formValidation) {
      formValidation.registerField(field.name, rules, () => field.value);
      return () => formValidation.unregisterField(field.name);
    }
  }, [field.name, field.value, formValidation, hasRules, isStreaming, rules]);
  const set = (value: unknown, validate = hasRules) => {
    field.setValue(value);
    if (validate) formValidation?.validateField(field.name, value, rules);
  };
  const clearError = () => formValidation?.clearFieldError(field.name);
  const validateNow = () => hasRules && formValidation?.validateField(field.name, field.value, rules);
  return { field, set, isStreaming, clearError, validateNow, hasRules };
}

/** Persist a default (defaultValue / defaultChecked) into form state once streaming ends. */
function useDefault(componentType: string, name: string, existing: unknown, defaultValue: unknown) {
  const formName = useFormName();
  useSetDefaultValue({ formName, componentType, name, existingValue: existing, defaultValue });
}

const isKey = (k: KeyEvent, ...names: string[]) => names.includes(k.name);

/** Focus marker drawn at the left of every field. */
function Rail({ focused, error }: { focused: boolean; error?: boolean }) {
  const t = useTheme();
  return <text fg={error ? t.danger : focused ? t.accent : t.border} flexShrink={0}>{focused ? "▌" : "│"}</text>;
}

/* ------------------------------------------------------------------ */
/* Form, FormControl                                                    */
/* ------------------------------------------------------------------ */

export const Form: TerminalComponent = ({ props, renderNode }) => {
  const formValidation = useCreateFormValidation();
  return (
    <FormValidationContext.Provider value={formValidation}>
      <FormNameContext.Provider value={props.name}>
        <box flexDirection="column" gap={1}>
          {renderNode(props.fields)}
          {renderNode(props.buttons)}
        </box>
      </FormNameContext.Provider>
    </FormValidationContext.Provider>
  );
};

export const FormControl: TerminalComponent = ({ props, renderNode }) => {
  const t = useTheme();
  const formValidation = useFormValidation();
  const input = props.input;
  const rawName = input?.type === "element" ? input.props?.name : undefined;
  const fieldName = typeof rawName === "object" && rawName?.name ? rawName.name : rawName;
  const error = fieldName ? formValidation?.errors?.[fieldName] : undefined;
  const required = input?.type === "element" && input.props?.rules?.required === true;
  return (
    <box flexDirection="column">
      <text fg={t.text}>
        <b>{str(props.label)}</b>
        {required ? <span fg={t.danger}>{" *"}</span> : null}
      </text>
      {renderNode(input)}
      {error ? (
        <text fg={t.danger}>{`✕ ${error}`}</text>
      ) : props.hint ? (
        <text fg={t.faint}>{str(props.hint)}</text>
      ) : null}
    </box>
  );
};

/* ------------------------------------------------------------------ */
/* Text input & text area                                               */
/* ------------------------------------------------------------------ */

function TextField({ props, multiline }: { props: Record<string, any>; multiline: boolean }) {
  const t = useTheme();
  const { field, set, isStreaming, clearError, validateNow } = useField(props);
  const formValidation = useFormValidation();
  const value: string = typeof field.value === "string" ? field.value : field.value == null ? "" : String(field.value);
  const [cursor, setCursor] = useState(value.length);
  // Keys can arrive faster than React re-renders (typing, paste): edit through refs
  // so each key builds on the previous one, then sync to form state.
  const live = useRef({ value, cursor, sent: new Set<string>() });
  if (value !== live.current.value && !live.current.sent.has(value)) {
    // Changed from outside (an action reset it, the model filled it): adopt it.
    live.current = { value, cursor: value.length, sent: new Set() };
  }
  const caret = Math.min(cursor, value.length);
  const error = formValidation?.errors?.[field.name];

  const apply = (next: string, nextCursor: number) => {
    const changed = next !== live.current.value;
    const sent = live.current.sent;
    live.current = { value: next, cursor: nextCursor, sent };
    if (changed) {
      sent.add(next);
      if (sent.size > 64) sent.delete(sent.values().next().value as string);
      set(next, false);
      clearError();
    }
    setCursor(nextCursor);
  };

  const { ref, focused, focus } = useFocusable({
    kind: "text",
    disabled: isStreaming,
    onKey: (key) => {
      const r = editText(live.current.value, live.current.cursor, key, multiline);
      if (!r) return false;
      apply(r[0], r[1]);
      return true;
    },
    onPaste: (text) => {
      const clean = multiline ? text : text.replace(/\s*\n\s*/g, " ");
      const { value: v, cursor: c } = live.current;
      apply(v.slice(0, c) + clean + v.slice(c), c + clean.length);
    },
  });

  // Validate when focus leaves the field, like the web onBlur.
  const [wasFocused, setWasFocused] = useState(false);
  useEffect(() => {
    if (focused) {
      setWasFocused(true);
      clearError();
    } else if (wasFocused) {
      setWasFocused(false);
      validateNow();
    }
  }, [focused]);

  const shown = props.type === "password" ? "•".repeat(value.length) : value;
  const placeholder = str(props.placeholder);
  const lines: ReactNode[] = [];
  if (!shown && !focused) {
    lines.push(
      <text key="p" fg={t.faint}>
        {placeholder || " "}
      </text>,
    );
  } else {
    // Draw the text with an inverse caret cell when focused.
    let pos = 0;
    shown.split("\n").forEach((line, i, all) => {
      const start = pos;
      const end = start + line.length;
      pos = end + 1;
      if (focused && caret >= start && caret <= end) {
        const k = caret - start;
        lines.push(
          <text key={i} fg={t.text}>
            {line.slice(0, k)}
            <span bg={t.accent} fg={t.onAccent}>{line[k] ?? " "}</span>
            {line.slice(k + 1)}
          </text>,
        );
      } else lines.push(<text key={i} fg={t.text}>{line || " "}</text>);
      if (i === all.length - 1 && !shown && placeholder && focused) {
        lines.push(<text key="ph" fg={t.faint}>{placeholder}</text>);
      }
    });
  }
  const minRows = multiline ? Math.max(2, Number(props.rows) || 3) : 1;

  return (
    <box ref={ref} flexDirection="row" gap={1} onMouseDown={focus} maxWidth={72}>
      <Rail focused={focused} error={!!error} />
      <box flexDirection="column" flexGrow={1} backgroundColor={t.sunk} paddingX={1} minHeight={minRows}>
        {lines}
      </box>
    </box>
  );
}

export const Input: TerminalComponent = ({ props }) => <TextField props={props} multiline={false} />;
export const TextArea: TerminalComponent = ({ props }) => <TextField props={props} multiline />;

/* ------------------------------------------------------------------ */
/* Select                                                               */
/* ------------------------------------------------------------------ */

export const Select: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const { field, set, isStreaming } = useField(props);
  const items = asArray<any>(props.items).filter((it) => it?.props).map((it) => ({ value: str(it.props.value), label: str(it.props.label) }));
  const [open, setOpen] = useState(false);
  const selectedIndex = items.findIndex((it) => it.value === field.value);
  const [hi, setHi] = useState(Math.max(0, selectedIndex));

  const choose = (i: number) => {
    if (!items[i]) return;
    set(items[i].value, true);
    setOpen(false);
  };
  const { ref, focused, focus } = useFocusable({
    kind: "group",
    disabled: isStreaming,
    onActivate: () => (open ? choose(hi) : (setHi(Math.max(0, selectedIndex)), setOpen(true))),
    onKey: (key) => {
      if (open && isKey(key, "up")) return setHi((h) => Math.max(0, h - 1)), true;
      if (open && isKey(key, "down")) return setHi((h) => Math.min(items.length - 1, h + 1)), true;
      if (open && isKey(key, "escape")) return setOpen(false), true;
      if (!open && isKey(key, "left", "right")) {
        const d = key.name === "left" ? -1 : 1;
        const next = ((selectedIndex < 0 ? (d > 0 ? -1 : 0) : selectedIndex) + d + items.length) % items.length;
        set(items[next].value, true);
        return true;
      }
      return false;
    },
  });
  useEffect(() => {
    if (!focused) setOpen(false);
  }, [focused]);

  const current = items[selectedIndex];
  return (
    <box ref={ref} flexDirection="column" onMouseDown={() => (focus(), setOpen((o) => !o))} maxWidth={72}>
      <box flexDirection="row" gap={1}>
        <Rail focused={focused} />
        <box flexDirection="row" backgroundColor={t.sunk} paddingX={1} flexGrow={1} justifyContent="space-between">
          <text fg={current ? t.text : t.faint}>{current ? current.label : str(props.placeholder) || "Select…"}</text>
          <text fg={focused ? t.accent : t.muted}>{open ? "▴" : "▾"}</text>
        </box>
      </box>
      {open ? (
        <box flexDirection="column" marginLeft={2} border={["left"]} borderColor={t.accent} paddingLeft={1}>
          {items.map((it, i) => (
            <text key={i} fg={i === hi ? t.accent : t.text} onMouseDown={() => choose(i)}>
              {i === hi ? <b>{`› ${it.label}`}</b> : `  ${it.label}`}
              {it.value === field.value ? <span fg={t.success}>{"  ✓"}</span> : null}
            </text>
          ))}
        </box>
      ) : null}
    </box>
  );
};
export const SelectItem = DataOnly;

/* ------------------------------------------------------------------ */
/* Choice groups: radio, checkbox, switch                               */
/* ------------------------------------------------------------------ */

function useCursor(count: number, focused: boolean, horizontal = false) {
  const [cursor, setCursor] = useState(0);
  const prev = horizontal ? ["left"] : ["up", "left"];
  const next = horizontal ? ["right"] : ["down", "right"];
  const onKey = (key: KeyEvent) => {
    if (prev.includes(key.name)) return setCursor((c) => Math.max(0, c - 1)), true;
    if (next.includes(key.name)) return setCursor((c) => Math.min(count - 1, c + 1)), true;
    return false;
  };
  return { cursor: Math.min(cursor, Math.max(0, count - 1)), setCursor, onKey, show: focused };
}

function ChoiceRow({ mark, markColor, label, description, active }: { mark: string; markColor: string; label: string; description?: string; active: boolean }) {
  const t = useTheme();
  return (
    <box flexDirection="column">
      <text fg={active ? t.accent : t.text}>
        <span fg={markColor}>{mark}</span>
        {" "}
        {active ? <b>{label}</b> : label}
      </text>
      {description ? <text fg={t.muted}>{`    ${description}`}</text> : null}
    </box>
  );
}

export const RadioGroup: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const { field, set, isStreaming } = useField(props);
  const items = asArray<any>(props.items).filter((it) => it?.props);
  const value = field.value ?? props.defaultValue;
  useDefault("RadioGroup", field.name, field.value, props.defaultValue);
  const index = items.findIndex((it) => it.props.value === value);
  const pick = (i: number) => items[i] && set(items[i].props.value, true);
  const { ref, focused, focus } = useFocusable({
    kind: "group",
    disabled: isStreaming,
    onActivate: () => pick(Math.max(0, index)),
    onKey: (key) => {
      if (isKey(key, "up", "left")) return pick(Math.max(0, index - 1)), true;
      if (isKey(key, "down", "right")) return pick(index < 0 ? 0 : Math.min(items.length - 1, index + 1)), true;
      return false;
    },
  });
  return (
    <box ref={ref} flexDirection="row" gap={1} onMouseDown={focus}>
      <Rail focused={focused} />
      <box flexDirection="column">
        {items.map((it, i) => (
          <box key={i} onMouseDown={() => pick(i)}>
            <ChoiceRow
              mark={i === index ? "(•)" : "( )"}
              markColor={i === index ? t.accent : t.muted}
              label={str(it.props.label)}
              description={str(it.props.description)}
              active={focused && i === Math.max(0, index)}
            />
          </box>
        ))}
      </box>
    </box>
  );
};
export const RadioItem = DataOnly;

function BooleanGroup({ props, kind }: { props: Record<string, any>; kind: "checkbox" | "switch" }) {
  const t = useTheme();
  const { field, set, isStreaming } = useField(props);
  const items = asArray<any>(props.items).filter((it) => it?.props?.name);
  const aggregate: Record<string, boolean> = {};
  for (const it of items) aggregate[it.props.name] = field.value?.[it.props.name] ?? it.props.defaultChecked ?? false;
  const toggle = (i: number) => {
    const it = items[i];
    if (!it) return;
    set({ ...aggregate, [it.props.name]: !aggregate[it.props.name] }, kind === "checkbox");
  };
  const nav = useCursor(items.length, false);
  const { ref, focused, focus } = useFocusable({
    kind: "group",
    disabled: isStreaming,
    onActivate: () => toggle(nav.cursor),
    onKey: nav.onKey,
  });
  return (
    <box ref={ref} flexDirection="row" gap={1} onMouseDown={focus}>
      <Rail focused={focused} />
      <box flexDirection="column">
        {items.map((it, i) => {
          const on = aggregate[it.props.name];
          const mark = kind === "checkbox" ? (on ? "[x]" : "[ ]") : on ? "━━●" : "○━━";
          return (
            <box key={i} onMouseDown={() => (nav.setCursor(i), toggle(i))}>
              <ChoiceRow
                mark={mark}
                markColor={on ? t.accent : t.muted}
                label={str(it.props.label) || it.props.name}
                description={str(it.props.description)}
                active={focused && i === nav.cursor}
              />
            </box>
          );
        })}
      </box>
    </box>
  );
}

export const CheckBoxGroup: TerminalComponent = ({ props }) => <BooleanGroup props={props} kind="checkbox" />;
export const CheckBoxItem = DataOnly;
export const SwitchGroup: TerminalComponent = ({ props }) => <BooleanGroup props={props} kind="switch" />;
export const SwitchItem = DataOnly;

/* ------------------------------------------------------------------ */
/* Chips & option cards (single or multiple selection)                  */
/* ------------------------------------------------------------------ */

function useSelection(props: Record<string, any>, componentType: string) {
  const { field, set, isStreaming } = useField(props);
  const type: "single" | "multiple" = props.type === "single" ? "single" : "multiple";
  const fallback = props.defaultValue;
  useDefault(componentType, field.name, field.value, type === "single" ? fallback : fallback == null ? undefined : asArray(fallback));
  const raw = field.value ?? fallback;
  const selected: string[] = type === "single" ? (raw ? [String(raw)] : []) : asArray(raw).map(String);
  const toggle = (value: string) => {
    if (type === "single") set(selected[0] === value ? undefined : value, true);
    else {
      const next = selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value];
      set(next, true);
    }
  };
  return { selected, toggle, isStreaming };
}

export const Chips: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const items = asArray<any>(props.items).filter((it) => it?.props?.value);
  const { selected, toggle, isStreaming } = useSelection(props, "Chips");
  const nav = useCursor(items.length, false, true);
  const { ref, focused, focus } = useFocusable({
    kind: "group",
    disabled: isStreaming,
    onActivate: () => items[nav.cursor] && !items[nav.cursor].props.disabled && toggle(items[nav.cursor].props.value),
    onKey: nav.onKey,
  });
  return (
    <box ref={ref} flexDirection="row" gap={1} onMouseDown={focus}>
      <Rail focused={focused} />
      <box flexDirection="row" flexWrap="wrap" gap={1}>
        {items.map((it, i) => {
          const on = selected.includes(it.props.value);
          const active = focused && i === nav.cursor;
          const icon = it.props.icon?.props ? `${iconGlyph(it.props.icon.props.name)} ` : "";
          return (
            <box
              key={i}
              backgroundColor={on ? t.accent : t.sunk}
              paddingX={1}
              onMouseDown={() => (nav.setCursor(i), !it.props.disabled && toggle(it.props.value))}
            >
              <text fg={on ? t.onAccent : it.props.disabled ? t.faint : active ? t.accent : t.text}>
                {active ? <u>{`${icon}${str(it.props.label)}`}</u> : `${icon}${str(it.props.label)}`}
              </text>
            </box>
          );
        })}
      </box>
    </box>
  );
};
export const ChipItem = DataOnly;

export const OptionCards: TerminalComponent = ({ props, renderNode }) => {
  const t = useTheme();
  const items = asArray<any>(props.items).filter((it) => it?.props?.value);
  const { selected, toggle, isStreaming } = useSelection(props, "OptionCards");
  const nav = useCursor(items.length, false);
  const { ref, focused, focus } = useFocusable({
    kind: "group",
    disabled: isStreaming,
    onActivate: () => items[nav.cursor] && !items[nav.cursor].props.disabled && toggle(items[nav.cursor].props.value),
    onKey: nav.onKey,
  });
  const width = Math.min(30, Math.max(14, ...items.map((it) => cellWidth(str(it.props.title)) + 6)));
  return (
    <box ref={ref} flexDirection="row" gap={1} onMouseDown={focus}>
      <Rail focused={focused} />
      <box flexDirection="row" flexWrap="wrap" gap={1}>
        {items.map((it, i) => {
          const on = selected.includes(it.props.value);
          const active = focused && i === nav.cursor;
          const top = it.props.topContent;
          const glyph = top?.typeName === "Icon" ? iconGlyph(top.props?.name) : null;
          return (
            <box
              key={i}
              width={width}
              border
              borderStyle="rounded"
              borderColor={on ? t.accent : active ? t.text : t.border}
              paddingX={1}
              flexDirection="column"
              onMouseDown={() => (nav.setCursor(i), !it.props.disabled && toggle(it.props.value))}
            >
              <text fg={on ? t.accent : t.muted}>
                {on ? "●" : "○"}
                {glyph ? `  ${glyph}` : ""}
              </text>
              {top && !glyph ? renderNode(top) : null}
              <text fg={it.props.disabled ? t.faint : t.text}>
                <b>{str(it.props.title)}</b>
              </text>
              {it.props.subtitle ? <text fg={t.muted}>{str(it.props.subtitle)}</text> : null}
            </box>
          );
        })}
      </box>
    </box>
  );
};
export const OptionCard = DataOnly;

/* ------------------------------------------------------------------ */
/* Slider                                                               */
/* ------------------------------------------------------------------ */

const TRACK = 28;

export const Slider: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const { field, set, isStreaming } = useField(props);
  const min = Number(props.min ?? 0);
  const max = Number(props.max ?? 100);
  const step = Number(props.step) || (props.variant === "discrete" ? 1 : (max - min) / 50);
  const values: number[] = asArray<number>(field.value ?? props.defaultValue ?? [min]).map(Number);
  useDefault("Slider", field.name, field.value, props.defaultValue);
  const [thumb, setThumb] = useState(0);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round((v - min) / step) * step + min));
  const nudge = (d: number) => {
    const next = [...values];
    next[thumb] = clamp((next[thumb] ?? min) + d * step);
    if (next.length === 2 && next[0] > next[1]) next.reverse();
    set(next, true);
  };
  const { ref, focused, focus } = useFocusable({
    kind: "group",
    disabled: isStreaming,
    onActivate: () => values.length > 1 && setThumb((x) => (x + 1) % values.length),
    onKey: (key) => {
      if (isKey(key, "left", "down")) return nudge(key.shift ? -10 : -1), true;
      if (isKey(key, "right", "up")) return nudge(key.shift ? 10 : 1), true;
      return false;
    },
  });
  const pos = (v: number) => Math.round(((v - min) / (max - min || 1)) * (TRACK - 1));
  const p = values.map(pos);
  const lo = values.length > 1 ? Math.min(...p) : 0;
  const hi = Math.max(...p);
  const cells = Array.from({ length: TRACK }, (_, i) => {
    if (p.includes(i)) return { ch: "●", fg: focused && p[thumb] === i ? t.accent : t.text };
    return { ch: i >= lo && i <= hi ? "━" : "─", fg: i >= lo && i <= hi ? t.accent : t.border };
  });
  const fmt = (v: number) => (Number.isInteger(step) ? String(Math.round(v)) : v.toFixed(1));
  return (
    <box ref={ref} flexDirection="row" gap={1} onMouseDown={focus}>
      <Rail focused={focused} />
      <text fg={t.faint}>{fmt(min)}</text>
      <text>
        {cells.map((c, i) => (
          <span key={i} fg={c.fg}>
            {c.ch}
          </span>
        ))}
      </text>
      <text fg={t.faint}>{fmt(max)}</text>
      <text fg={t.text}>
        <b>{values.map(fmt).join(" – ")}</b>
      </text>
    </box>
  );
};

/* ------------------------------------------------------------------ */
/* Date picker                                                          */
/* ------------------------------------------------------------------ */

/**
 * Date field. Focused, it opens a month calendar: arrows move by day and week,
 * PgUp/PgDn by month, Home jumps to today, Enter or a click picks the day.
 * A range takes two picks. Values are "YYYY-MM-DD" strings (see calendar.tsx).
 */
export const DatePicker: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const { field, set, isStreaming } = useField(props);
  const range = props.mode === "range";
  const from = fromDay(range ? field.value?.from : field.value);
  const to = range ? fromDay(field.value?.to) : null;
  const [cursor, setCursor] = useState<Date>(() => from ?? fromDay(new Date())!);

  const pick = (day: Date) => {
    setCursor(day);
    if (!range) return set(toDay(day), true);
    // First pick (or a new range) sets the start; the second sets the end, in order.
    if (!from || to) return set({ from: toDay(day), to: null }, true);
    const [a, b] = day < from ? [day, from] : [from, day];
    set({ from: toDay(a), to: toDay(b) }, true);
  };

  const { ref, focused, focus } = useFocusable({
    kind: "group",
    disabled: isStreaming,
    onActivate: () => pick(cursor),
    onKey: (key) => {
      const move = (d: Date) => (setCursor(d), true);
      if (isKey(key, "left")) return move(addDays(cursor, -1));
      if (isKey(key, "right")) return move(addDays(cursor, 1));
      if (isKey(key, "up")) return move(addDays(cursor, -7));
      if (isKey(key, "down")) return move(addDays(cursor, 7));
      if (isKey(key, "pageup")) return move(addMonths(cursor, -1));
      if (isKey(key, "pagedown")) return move(addMonths(cursor, 1));
      if (isKey(key, "home")) return move(fromDay(new Date())!);
      return false;
    },
  });

  const shown = (d: Date | null) => <span fg={d ? (focused ? t.accent : t.text) : t.faint}>{toDay(d) ?? "YYYY-MM-DD"}</span>;
  const hint = range ? (from && !to ? "⏎ pick the end date" : "⏎ pick the start date") : "⏎ pick";
  return (
    <box ref={ref} flexDirection="column" onMouseDown={focus}>
      <box flexDirection="row" gap={1}>
        <Rail focused={focused} />
        <box backgroundColor={t.sunk} paddingX={1}>
          <text>
            <span fg={t.muted}>{"▦ "}</span>
            {shown(from)}
            {range ? <span fg={t.muted}>{" → "}</span> : null}
            {range ? shown(to) : null}
          </text>
        </box>
      </box>
      {focused ? (
        <box flexDirection="column" paddingLeft={2} marginTop={1}>
          <Calendar cursor={cursor} from={from} to={to} onPick={pick} onMonth={(n) => setCursor(addMonths(cursor, n))} />
          <text fg={t.faint}>{`←→ day  ↑↓ week  pgup/pgdn month  home today  ${hint}`}</text>
        </box>
      ) : null}
    </box>
  );
};

