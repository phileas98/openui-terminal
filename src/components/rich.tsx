import { useEffect, useState, type ReactNode } from "react";
import {
  ACTION_STEPS,
  BuiltinActionType,
  useFormName,
  useGetFieldValue,
  useIsStreaming,
  useSetFieldValue,
  useStateField,
  useTriggerAction,
} from "@openuidev/react-lang";
import { MeasuredWidth } from "../charts/canvas";
import { useFocusable } from "../focus";
import { TerminalImage } from "../image";
import { Markdown } from "../markdown";
import { theme, toneColor, useTheme } from "../theme";
import { asArray, cellWidth, isElement, pad, str } from "../util";
import { iconGlyph } from "./data";
import { DataOnly, type TerminalComponent } from "./types";

/* ------------------------------------------------------------------ */
/* Images                                                               */
/* ------------------------------------------------------------------ */

export const Image: TerminalComponent = ({ props }) => (
  <MeasuredWidth max={48}>{(w) => <TerminalImage src={str(props.src)} alt={str(props.alt)} width={Math.min(w, 48)} />}</MeasuredWidth>
);

export const ImageBlock: TerminalComponent = ({ props }) => {
  const t = useTheme();
  return (
    <MeasuredWidth max={72}>
      {(w) => (
        <box flexDirection="column">
          <TerminalImage src={str(props.src)} alt={str(props.alt)} width={w} />
          {props.alt ? <text fg={t.faint}>{str(props.alt)}</text> : null}
        </box>
      )}
    </MeasuredWidth>
  );
};

export const ImageGallery: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const images = asArray<any>(props.images).filter((i) => i && (i.src || i.alt));
  return (
    <box flexDirection="row" flexWrap="wrap" gap={2}>
      {images.map((img, i) => (
        <box key={i} flexDirection="column" width={22}>
          <TerminalImage src={str(img.src)} alt={str(img.alt)} width={22} height={7} />
          {img.alt ? <text fg={t.text}>{str(img.alt)}</text> : null}
          {img.details ? <text fg={t.muted}>{str(img.details)}</text> : null}
        </box>
      ))}
    </box>
  );
};

/* ------------------------------------------------------------------ */
/* Icon / image + text rows                                             */
/* ------------------------------------------------------------------ */

function iconColor(variant: string | undefined): string {
  const t = theme();
  if (!variant || variant === "neutral" || variant === "soft" || variant === "filled") return t.accent;
  if (variant === "inverted") return t.text;
  return toneColor(variant);
}

function TitleBlock({ title, subtitle, bold }: { title: string; subtitle?: string; bold?: boolean }) {
  const t = useTheme();
  return (
    <box flexDirection="column" flexShrink={1}>
      <text fg={t.text}>{bold ? <b>{title}</b> : title}</text>
      {subtitle ? <text fg={t.muted}>{subtitle}</text> : null}
    </box>
  );
}

export const IconText: TerminalComponent = ({ props }) => {
  const glyph = props.icon?.props ? iconGlyph(props.icon.props.name) : "●";
  const vertical = props.layout === "vertical";
  return (
    <box flexDirection={vertical ? "column" : "row"} gap={vertical ? 0 : 1}>
      <text fg={iconColor(props.iconVariant)} flexShrink={0}>
        {glyph}
      </text>
      <TitleBlock title={str(props.title)} subtitle={str(props.subtitle)} bold={props.bold} />
    </box>
  );
};

export const ImageText: TerminalComponent = ({ props }) => {
  const vertical = props.layout === "vertical";
  return (
    <box flexDirection={vertical ? "column" : "row"} gap={1} alignItems={vertical ? "flex-start" : "center"}>
      <TerminalImage src={str(props.src)} alt={str(props.alt)} width={6} height={3} />
      <TitleBlock title={str(props.title)} subtitle={str(props.subtitle)} bold={props.bold} />
    </box>
  );
};

export const ImageTextLarge: TerminalComponent = ({ props }) => (
  <MeasuredWidth max={72}>
    {(w) => (
      <box flexDirection="column">
        <TerminalImage src={str(props.src)} alt={str(props.alt)} width={w} height={Math.max(5, Math.round(w / 5))} />
        <TitleBlock title={str(props.title)} subtitle={str(props.subtitle)} bold={props.bold !== false} />
      </box>
    )}
  </MeasuredWidth>
);

/* ------------------------------------------------------------------ */
/* Icon button                                                          */
/* ------------------------------------------------------------------ */

export const IconButton: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const trigger = useTriggerAction();
  const formName = useFormName();
  const streaming = useIsStreaming();
  const press = () => trigger(str(props.name), formName, props.action);
  const { ref, focused, focus } = useFocusable({ kind: "action", disabled: streaming, onActivate: press });
  const glyph = props.icon?.props ? iconGlyph(props.icon.props.name) : "●";
  const primary = (props.variant ?? "primary") === "primary";
  return (
    <box ref={ref} flexShrink={0} onMouseDown={streaming ? undefined : () => (focus(), press())}>
      <text fg={focused ? t.text : primary ? t.accent : t.muted}>
        <span fg={focused ? t.accent : t.border}>{props.shape === "circle" ? "(" : "["}</span>
        {` ${glyph} `}
        <span fg={focused ? t.accent : t.border}>{props.shape === "circle" ? ")" : "]"}</span>
      </text>
    </box>
  );
};

/* ------------------------------------------------------------------ */
/* Tabs, accordion, carousel                                            */
/* ------------------------------------------------------------------ */

export const Tabs: TerminalComponent = ({ props, renderNode }) => {
  const t = useTheme();
  const items = asArray<any>(props.items).filter((it) => it?.props?.value != null);
  const [active, setActive] = useState<string>("");
  const current = items.find((it) => it.props.value === active) ?? items[0];
  const index = Math.max(0, items.indexOf(current));
  const go = (d: number) => items.length && setActive(items[(index + d + items.length) % items.length].props.value);
  const { ref, focused, focus } = useFocusable({
    kind: "group",
    onActivate: () => go(1),
    onKey: (k) => (k.name === "left" ? (go(-1), true) : k.name === "right" ? (go(1), true) : false),
  });
  if (!items.length) return null;
  return (
    <box flexDirection="column" gap={1}>
      <box ref={ref} flexDirection="row" gap={2} border={["bottom"]} borderColor={t.border} onMouseDown={focus}>
        {items.map((it, i) => {
          const on = it === current;
          return (
            <text key={i} fg={on ? t.accent : t.muted} onMouseDown={() => setActive(it.props.value)}>
              {on ? <b>{focused ? `‹ ${str(it.props.trigger)} ›` : str(it.props.trigger)}</b> : str(it.props.trigger)}
            </text>
          );
        })}
      </box>
      <box flexDirection="column" gap={1}>
        {renderNode(current?.props.content)}
      </box>
    </box>
  );
};
export const TabItem = DataOnly;

function AccordionRow({ item, renderNode, first }: { item: any; renderNode: (v: unknown) => ReactNode; first: boolean }) {
  const t = useTheme();
  const [open, setOpen] = useState(first);
  const { ref, focused, focus } = useFocusable({ kind: "action", onActivate: () => setOpen((o) => !o) });
  return (
    <box flexDirection="column">
      <box ref={ref} onMouseDown={() => (focus(), setOpen((o) => !o))}>
        <text fg={focused ? t.accent : t.text}>
          <span fg={t.accent}>{open ? "▾ " : "▸ "}</span>
          <b>{str(item.props.trigger)}</b>
        </text>
      </box>
      {open ? (
        <box flexDirection="column" paddingLeft={2} gap={1} paddingBottom={1}>
          {renderNode(item.props.content)}
        </box>
      ) : null}
    </box>
  );
}

export const Accordion: TerminalComponent = ({ props, renderNode }) => {
  const items = asArray<any>(props.items).filter((it) => it?.props?.value != null);
  return (
    <box flexDirection="column">
      {items.map((it, i) => (
        <AccordionRow key={it.props.value} item={it} renderNode={renderNode} first={i === 0} />
      ))}
    </box>
  );
};
export const AccordionItem = DataOnly;

export const Carousel: TerminalComponent = ({ props, renderNode }) => {
  const t = useTheme();
  const slides = asArray<any>(props.children).map((s) => asArray(s));
  const [i, setI] = useState(0);
  const at = Math.min(i, Math.max(0, slides.length - 1));
  const go = (d: number) => setI(Math.max(0, Math.min(slides.length - 1, at + d)));
  const { ref, focused, focus } = useFocusable({
    kind: "group",
    onActivate: () => go(1),
    onKey: (k) => (k.name === "left" ? (go(-1), true) : k.name === "right" ? (go(1), true) : false),
  });
  if (!slides.length) return null;
  const sunk = props.variant === "sunk";
  return (
    <box flexDirection="column" gap={0}>
      <box
        flexDirection="column"
        gap={1}
        border={sunk ? false : true}
        borderStyle="rounded"
        borderColor={t.border}
        backgroundColor={sunk ? t.sunk : undefined}
        paddingX={1}
      >
        {renderNode(slides[at])}
      </box>
      <box ref={ref} flexDirection="row" gap={1} justifyContent="center" onMouseDown={focus}>
        <text fg={at > 0 ? (focused ? t.accent : t.text) : t.faint} onMouseDown={() => go(-1)}>
          {"‹"}
        </text>
        <text>
          {slides.map((_, k) => (
            <span key={k} fg={k === at ? t.accent : t.faint}>
              {k === at ? "●" : "○"}
            </span>
          ))}
        </text>
        <text fg={at < slides.length - 1 ? (focused ? t.accent : t.text) : t.faint} onMouseDown={() => go(1)}>
          {"›"}
        </text>
      </box>
    </box>
  );
};

/* ------------------------------------------------------------------ */
/* Modal                                                                */
/* ------------------------------------------------------------------ */

export const Modal: TerminalComponent = ({ props, renderNode }) => {
  const t = useTheme();
  const field = useStateField<any>("open", props.open);
  const isOpen = field.value === true || field.value === "true";
  const close = () => field.setValue(false);
  const { ref, focused, focus } = useFocusable({
    kind: "action",
    disabled: !isOpen,
    onActivate: close,
    onKey: (k) => (k.name === "escape" ? (close(), true) : false),
  });
  // Pull focus into the dialog when it opens.
  useEffect(() => {
    if (isOpen) focus();
  }, [isOpen]);
  if (!isOpen) return null;
  const width = props.size === "sm" ? 44 : props.size === "lg" ? 84 : 64;
  return (
    <box
      flexDirection="column"
      width={width}
      border
      borderStyle="double"
      borderColor={t.accent}
      paddingX={1}
      gap={1}
      alignSelf="center"
      backgroundColor={t.overlay}
    >
      <box flexDirection="row" justifyContent="space-between">
        <text fg={t.text}>
          <b>{str(props.title)}</b>
        </text>
        <box ref={ref} onMouseDown={close}>
          <text fg={focused ? t.accent : t.muted}>{focused ? "[ esc ✕ ]" : "  esc ✕  "}</text>
        </box>
      </box>
      {renderNode(props.children)}
    </box>
  );
};

/* ------------------------------------------------------------------ */
/* Card blocks (snippet, overview, context, composite, visual)          */
/* ------------------------------------------------------------------ */

const dropUndefined = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** Same merge as the web library: item context reaches the assistant with the block's action. */
export function withItemContext(action: any, itemContext: Record<string, unknown>) {
  const context = dropUndefined(itemContext);
  if (action == null) return { type: BuiltinActionType.ContinueConversation, params: context };
  if (typeof action === "object" && Array.isArray(action.steps)) {
    if (!Object.keys(context).length) return action;
    const suffix = `Selected item: ${JSON.stringify(context)}`;
    return {
      ...action,
      steps: action.steps.map((step: any) => {
        if (step.type !== ACTION_STEPS.ToAssistant) return step;
        if (step.context == null) return { ...step, context: suffix };
        const existing = typeof step.context === "string" ? step.context : JSON.stringify(step.context);
        return { ...step, context: `${existing}\n${suffix}` };
      }),
    };
  }
  return {
    type: action.type ?? BuiltinActionType.ContinueConversation,
    params: {
      ...(action.params ?? {}),
      ...(action.url !== undefined ? { url: action.url } : {}),
      ...(action.context ? { context: action.context } : {}),
      ...context,
    },
  };
}

const textOf = (el: any, key = "title") => (isElement(el) ? str(el.props?.[key] ?? el.props?.value ?? el.props?.text) : str(el));

/** A card in a block: bordered, focusable and clickable when the block has an action. */
function BlockCard({
  children,
  onPress,
  tint,
  width,
}: {
  children: ReactNode;
  onPress?: () => void;
  tint?: boolean;
  width?: number | `${number}%`;
}) {
  const t = useTheme();
  const streaming = useIsStreaming();
  const clickable = !!onPress && !streaming;
  const { ref, focused, focus } = useFocusable({ kind: "action", disabled: !clickable, onActivate: onPress });
  return (
    <box
      ref={ref}
      flexDirection="column"
      width={width}
      flexGrow={1}
      flexShrink={1}
      border
      borderStyle="rounded"
      borderColor={focused ? t.accent : t.border}
      backgroundColor={tint ? t.sunk : undefined}
      paddingX={1}
      onMouseDown={clickable ? () => (focus(), onPress!()) : undefined}
    >
      {children}
    </box>
  );
}

function useBlockPress(action: any) {
  const trigger = useTriggerAction();
  const formName = useFormName();
  return (label: string, context: Record<string, unknown>) =>
    action ? () => trigger(label, formName, withItemContext(action, context)) : undefined;
}

/** Two cards per row, like the web grid; "carousel" layouts use the same grid in a terminal. */
function BlockGrid({ children }: { children: ReactNode[] }) {
  return (
    <box flexDirection="row" flexWrap="wrap" columnGap={1}>
      {children}
    </box>
  );
}

export const SnippetCardBlock: TerminalComponent = ({ props, renderNode }) => {
  const t = useTheme();
  const press = useBlockPress(props.action);
  const items = asArray<any>(props.items).filter((it) => it?.props);
  return (
    <BlockGrid>
      {items.map((it, i) => {
        const { id, lhs, rhs } = it.props;
        return (
          <BlockCard
            key={i}
            width="49%"
            onPress={press(textOf(lhs) || id || `Snippet card ${i + 1}`, {
              itemIndex: i,
              itemId: id,
              itemTitle: textOf(lhs) || undefined,
              itemSubtitle: textOf(lhs, "subtitle") || undefined,
              itemValue: textOf(rhs, "value") || undefined,
            })}
          >
            <box flexDirection="row" justifyContent="space-between" gap={2}>
              {renderNode(lhs)}
              <box flexShrink={0}>{renderNode(rhs)}</box>
            </box>
          </BlockCard>
        );
      })}
    </BlockGrid>
  );
};
export const SnippetCardItem = DataOnly;

export const OverviewCardBlock: TerminalComponent = ({ props, renderNode }) => {
  const press = useBlockPress(props.action);
  const items = asArray<any>(props.items).filter((it) => it?.props);
  return (
    <BlockGrid>
      {items.map((it, i) => {
        const { id, top, bottom } = it.props;
        const title = textOf(top) || textOf(top, "value");
        return (
          <BlockCard key={i} width="49%" tint onPress={press(title || id || `Overview card ${i + 1}`, { itemIndex: i, itemId: id, itemTitle: title || undefined, itemValue: textOf(bottom, "value") || undefined })}>
            {renderNode(top)}
            {renderNode(bottom)}
          </BlockCard>
        );
      })}
    </BlockGrid>
  );
};
export const OverviewCardItem = DataOnly;

export const ContextCardBlock: TerminalComponent = ({ props, renderNode }) => {
  const t = useTheme();
  const press = useBlockPress(props.action);
  const items = asArray<any>(props.items).filter((it) => it?.props);
  return (
    <BlockGrid>
      {items.map((it, i) => {
        const { id, title, body, bgColor, bgImageSrc } = it.props;
        const titleText = isElement(title) ? textOf(title, "text") : str(title);
        return (
          <BlockCard key={i} width="49%" tint={bgColor === "gray" || !!bgImageSrc} onPress={press(titleText || id || `Context card ${i + 1}`, { itemIndex: i, itemId: id, itemTitle: titleText || undefined, itemBody: str(body) || undefined })}>
            {isElement(title) ? renderNode(title) : <text fg={t.muted}>{titleText}</text>}
            {body ? (
              <text fg={t.text}>
                <b>{str(body).replace(/\*\*/g, "")}</b>
              </text>
            ) : null}
          </BlockCard>
        );
      })}
    </BlockGrid>
  );
};
export const ContextCardItem = DataOnly;

export const CompositeCardBlock: TerminalComponent = ({ props, renderNode }) => {
  const press = useBlockPress(props.action);
  const items = asArray<any>(props.items).filter((it) => it?.props);
  return (
    <BlockGrid>
      {items.map((it, i) => {
        const { id, header, body, footer } = it.props;
        const title = textOf(header) || textOf(header, "value");
        return (
          <BlockCard
            key={i}
            width="49%"
            onPress={press(title || id || `Composite card ${i + 1}`, {
              itemIndex: i,
              itemId: id,
              itemHeaderTitle: title || undefined,
              itemHeaderSubtitle: textOf(header, "subtitle") || undefined,
              itemBodyCount: asArray(body).length,
              itemFooterPrice: footer?.price?.props?.value,
              itemFooterButtonLabel: footer?.button?.props?.label,
            })}
          >
            {header ? renderNode(header) : null}
            <box flexDirection="column" gap={0}>
              {renderNode(body)}
            </box>
            {footer && (footer.price || footer.button) ? (
              <box flexDirection="row" justifyContent="space-between" alignItems="center" marginTop={1}>
                {footer.price ? renderNode(footer.price) : <text> </text>}
                {footer.button ? renderNode(footer.button) : null}
              </box>
            ) : null}
          </BlockCard>
        );
      })}
    </BlockGrid>
  );
};
export const CompositeCardItem = DataOnly;

export const VisualCardBlock: TerminalComponent = ({ props, renderNode }) => {
  const press = useBlockPress(props.action);
  const items = asArray<any>(props.items).filter((it) => it?.props);
  return (
    <BlockGrid>
      {items.map((it, i) => {
        const { id, body, tag, bgImageSrc, bgImageAlt } = it.props;
        const title = textOf(body, "value");
        return (
          <BlockCard key={i} width="49%" onPress={press(title || id || `Visual card ${i + 1}`, { itemIndex: i, itemId: id, itemTitle: title || undefined })}>
            {tag ? renderNode(tag) : null}
            <MeasuredWidth max={60}>{(w) => <TerminalImage src={str(bgImageSrc)} alt={str(bgImageAlt)} width={w} height={Math.max(4, Math.round(w / 4))} />}</MeasuredWidth>
            {renderNode(body)}
          </BlockCard>
        );
      })}
    </BlockGrid>
  );
};
export const VisualCardItem = DataOnly;

/* ------------------------------------------------------------------ */
/* Editable table                                                       */
/* ------------------------------------------------------------------ */

interface EditColumn {
  type: "text" | "number" | "date-single" | "select" | "url";
  key?: string;
  header?: string;
  width?: number;
  options?: { value: string; label: string }[];
}

export const EditableTable: TerminalComponent = ({ props }) => {
  const t = useTheme();
  const trigger = useTriggerAction();
  const setFieldValue = useSetFieldValue();
  const getFieldValue = useGetFieldValue();
  const streaming = useIsStreaming();
  const name = str(props.name) || "table";
  const columns = asArray<EditColumn>(props.columns).filter(Boolean);
  const keys = columns.map((c, i) => c.key ?? `c${i}`);
  const source: { id: string; values: (string | number)[] }[] = getFieldValue(name, name) ?? asArray(props.data);
  const [rows, setRows] = useState(source);
  const [baseline, setBaseline] = useState(source);
  useEffect(() => {
    if (streaming) {
      setRows(source);
      setBaseline(source);
    }
  }, [JSON.stringify(source), streaming]);
  const [cur, setCur] = useState({ r: 0, c: 0 });
  const [editing, setEditing] = useState<string | null>(null);
  const changed = rows.reduce((n, row, r) => n + row.values.filter((v, c) => v !== baseline[r]?.values[c]).length, 0);

  const writeCell = (r: number, c: number, v: string | number) =>
    setRows((rs) => rs.map((row, i) => (i === r ? { ...row, values: row.values.map((x, j) => (j === c ? v : x)) } : row)));
  const commit = () => {
    if (editing == null) return;
    const col = columns[cur.c];
    const v = col?.type === "number" && editing.trim() !== "" && Number.isFinite(Number(editing)) ? Number(editing) : editing;
    writeCell(cur.r, cur.c, v);
    setEditing(null);
  };
  const save = () => {
    setFieldValue(name, "EditableTable", name, rows);
    trigger("Save Changes", name);
    setBaseline(rows);
  };
  const cycleSelect = (d: number) => {
    const col = columns[cur.c];
    const opts = col?.options ?? [];
    if (!opts.length) return;
    const i = opts.findIndex((o) => o.value === rows[cur.r]?.values[cur.c]);
    writeCell(cur.r, cur.c, opts[(i + d + opts.length) % opts.length].value);
  };

  const { ref, focused, focus } = useFocusable({
    kind: editing != null ? "text" : "group",
    disabled: streaming,
    onActivate: () => {
      const col = columns[cur.c];
      if (col?.type === "select") return cycleSelect(1);
      setEditing(String(rows[cur.r]?.values[cur.c] ?? ""));
    },
    onKey: (k) => {
      if (editing != null) {
        if (k.name === "return" || k.name === "enter") return commit(), true;
        if (k.name === "escape") return setEditing(null), true;
        if (k.name === "backspace") return setEditing((e) => (e ?? "").slice(0, -1)), true;
        if (!k.ctrl && !k.meta && k.sequence && k.sequence.length === 1 && k.sequence >= " ") return setEditing((e) => (e ?? "") + k.sequence), true;
        return true;
      }
      const max = { r: rows.length - 1, c: columns.length - 1 };
      if (k.name === "up") return setCur((p) => ({ ...p, r: Math.max(0, p.r - 1) })), true;
      if (k.name === "down") return setCur((p) => ({ ...p, r: Math.min(max.r, p.r + 1) })), true;
      if (k.name === "left") return setCur((p) => ({ ...p, c: Math.max(0, p.c - 1) })), true;
      if (k.name === "right") return setCur((p) => ({ ...p, c: Math.min(max.c, p.c + 1) })), true;
      if (k.ctrl && k.name === "s") return save(), true;
      return false;
    },
  });

  if (!columns.length) return null;
  const label = (c: EditColumn, v: unknown) => (c.type === "select" ? c.options?.find((o) => o.value === v)?.label ?? str(v) : str(v));
  const widths = columns.map((c, i) => Math.min(28, Math.max(cellWidth(str(c.header ?? keys[i])), ...rows.map((r) => cellWidth(label(c, r.values[i]))), 4)) + 2);

  return (
    <box flexDirection="column">
      <box ref={ref} flexDirection="column" onMouseDown={focus}>
        <text fg={t.muted}>
          <b>{columns.map((c, i) => pad(str(c.header ?? keys[i]), widths[i])).join(" ")}</b>
        </text>
        <text fg={t.border}>{widths.map((w) => "─".repeat(w)).join(" ")}</text>
        {rows.map((row, r) => (
          <text key={row.id ?? r}>
            {columns.map((c, i) => {
              const here = focused && cur.r === r && cur.c === i;
              const dirty = row.values[i] !== baseline[r]?.values[i];
              const shown = here && editing != null ? `${editing}▏` : label(c, row.values[i]) + (c.type === "select" ? " ▾" : "");
              return (
                <span key={i} fg={here ? t.onAccent : dirty ? t.accent : t.text} bg={here ? (editing != null ? t.text : t.accent) : undefined}>
                  {pad(shown, widths[i]) + " "}
                </span>
              );
            })}
          </text>
        ))}
      </box>
      {changed > 0 ? (
        <text fg={t.accent}>{`${changed} cell${changed > 1 ? "s" : ""} changed  ·  Ctrl+S to save`}</text>
      ) : focused ? (
        <text fg={t.faint}>{"arrows move  ·  enter edits  ·  ctrl+s saves"}</text>
      ) : null}
    </box>
  );
};
