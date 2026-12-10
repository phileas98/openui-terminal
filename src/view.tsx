import { useCallback, useEffect, useImperativeHandle, useRef, type ComponentProps, type ReactNode, type Ref } from "react";
import type { KeyEvent, Renderable, ScrollBoxRenderable } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { Renderer } from "@openuidev/react-lang";
import { FocusProvider } from "./focus";
import { repaint } from "./repaint";
import { useTheme } from "./theme";

/** Scroll the view from outside, e.g. from a chat input that keeps the keyboard. */
export interface ScrollHandle {
  /** Scroll by lines (negative = up), or by pages with "page" / "-page". */
  scroll: (by: number | "page" | "-page") => void;
}

export interface ScrollViewProps {
  children: ReactNode;
  /** Something is streaming in: follow the bottom, and resync the screen once it ends. */
  streaming?: boolean;
  /** Follow the bottom of the content while it grows, like a chat. Default true. */
  followStream?: boolean;
  /** Keys the view did not use (no focused element handled them), for app shortcuts. */
  onUnhandledKey?: (key: KeyEvent) => void;
  /** Pinned under the scrolling area and part of the same Tab order (a chat input). */
  footer?: ReactNode;
  handle?: Ref<ScrollHandle>;
  /** Called with the element that just took the keyboard focus. */
  onFocusNode?: (node: Renderable) => void;
}

/**
 * The keyboard and scrolling shell shared by OpenUIView and the chat:
 * - scrolls instead of squeezing when content is taller than the screen;
 * - Tab / Shift+Tab between interactive elements, Enter or Space to use them,
 *   ↑ ↓ PgUp PgDn Home End to scroll when nothing focused takes the key;
 * - resyncs the whole screen once streaming ends (Windows ConPTY drops
 *   some partial updates).
 */
export function ScrollView({ children, streaming = false, followStream = true, onUnhandledKey, footer, handle, onFocusNode }: ScrollViewProps) {
  const renderer = useRenderer();
  const box = useRef<ScrollBoxRenderable | null>(null);
  const t = useTheme();

  useEffect(() => {
    if (!streaming) {
      const id = setTimeout(() => repaint(renderer), 30);
      return () => clearTimeout(id);
    }
  }, [streaming, renderer]);

  const scroll = useCallback((by: number | "page" | "-page") => {
    const b = box.current;
    if (!b) return;
    const page = Math.max(1, b.height - 2);
    b.scrollBy(by === "page" ? page : by === "-page" ? -page : by);
  }, []);
  useImperativeHandle(handle, () => ({ scroll }), [scroll]);

  // Keep the focused element visible, when it lives inside the scrolling area
  // (a footer such as a chat input is always visible already).
  const reveal = useCallback((node: Renderable) => {
    onFocusNode?.(node);
    const b = box.current;
    for (let n: Renderable | null = node; n; n = n.parent as Renderable | null) {
      if (n === b) return void b.scrollChildIntoView(node, { inset: 1 } as any);
    }
  }, [onFocusNode]);

  const onKey = useCallback(
    (key: KeyEvent) => {
      const b = box.current;
      if (key.name === "up") return scroll(-1);
      if (key.name === "down") return scroll(1);
      if (key.name === "pageup") return scroll("-page");
      if (key.name === "pagedown") return scroll("page");
      if (b && key.name === "home") return void b.scrollTo(0);
      if (b && key.name === "end") return void b.scrollTo(b.scrollHeight);
      onUnhandledKey?.(key);
    },
    [onUnhandledKey, scroll],
  );

  return (
    <FocusProvider onFocusNode={reveal} onUnhandledKey={onKey}>
      <box flexDirection="column" flexGrow={1}>
        <scrollbox
          ref={box}
          stickyScroll={followStream}
          stickyStart="bottom"
          flexGrow={1}
          style={{ scrollbarOptions: { trackOptions: { foregroundColor: t.faint, backgroundColor: "transparent" } } }}
        >
          {children}
        </scrollbox>
        {footer}
      </box>
    </FocusProvider>
  );
}

type RendererProps = ComponentProps<typeof Renderer>;

export interface OpenUIViewProps extends RendererProps {
  /** Follow the bottom of the answer while it streams, like a chat. Default true. */
  followStream?: boolean;
  /** Keys the view did not use (no focused element handled them), for app shortcuts. */
  onUnhandledKey?: (key: KeyEvent) => void;
}

/** All the text drawn inside an element, e.g. a button's label or a field's value. */
export function textOf(node: Renderable | null | undefined): string {
  if (!node) return "";
  const own = "plainText" in node ? String((node as { plainText: unknown }).plainText ?? "") : "";
  return own + node.getChildren().map((c) => textOf(c as Renderable)).join(" ");
}

/** Drop-in terminal view for one OpenUI response: a Renderer inside a ScrollView. */
export function OpenUIView({ followStream = true, onUnhandledKey, ...props }: OpenUIViewProps) {
  return (
    <ScrollView streaming={props.isStreaming === true} followStream={followStream} onUnhandledKey={onUnhandledKey}>
      <Renderer {...props} />
    </ScrollView>
  );
}
