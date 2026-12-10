import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { decodePasteBytes, type BoxRenderable, type KeyEvent, type Renderable } from "@opentui/core";
import { useKeyboard, usePaste } from "@opentui/react";

/**
 * Keyboard focus for generated UI. Every interactive component registers
 * itself; Tab / Shift+Tab move through them in reading order (top to bottom,
 * left to right, measured on screen, so elements that stream in late still
 * land in the right place). The focused element receives the other keys.
 */
export interface FocusEntry {
  /** "text" entries receive printable keys; Space and Enter are not shortcuts there. */
  kind: "action" | "text" | "group";
  /** Enter or Space on an action / group. */
  onActivate?: () => void;
  /** Any other key. Return true when handled. */
  onKey?: (key: KeyEvent) => boolean;
  onPaste?: (text: string) => void;
  disabled?: boolean;
}

interface Registered extends FocusEntry {
  node: () => Renderable | null;
}

interface FocusApi {
  register: (id: string, entry: Registered) => () => void;
  focus: (id: string) => void;
  /** Focus the first element in reading order (e.g. a player that should take keys at start). */
  focusFirst: () => void;
}

/** Stable API (never changes) and the focused id (changes on every move) live in separate contexts. */
const FocusContext = createContext<FocusApi | null>(null);
const FocusedIdContext = createContext<string | null>(null);

function order(entries: [string, Registered][]) {
  return entries
    .map(([id, e]) => ({ id, e, n: e.node() }))
    .filter((x) => x.n && !x.e.disabled)
    .sort((a, b) => a.n!.y - b.n!.y || a.n!.x - b.n!.x);
}

export interface FocusProviderProps {
  children: ReactNode;
  /** Called when the focused element changes, to keep it visible. */
  onFocusNode?: (node: Renderable) => void;
  /** Keys nobody handled (scrolling the view, app shortcuts...). */
  onUnhandledKey?: (key: KeyEvent) => void;
}

export function FocusProvider({ children, onFocusNode, onUnhandledKey }: FocusProviderProps) {
  const entries = useRef(new Map<string, Registered>());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const focusedRef = useRef<string | null>(null);
  focusedRef.current = focusedId;

  const onFocusNodeRef = useRef(onFocusNode);
  onFocusNodeRef.current = onFocusNode;
  const focus = useCallback((id: string) => {
    setFocusedId(id);
    const node = entries.current.get(id)?.node();
    if (node) onFocusNodeRef.current?.(node);
  }, []);

  const register = useCallback((id: string, entry: Registered) => {
    entries.current.set(id, entry);
    return () => {
      entries.current.delete(id);
      if (focusedRef.current === id) setFocusedId(null);
    };
  }, []);

  const move = (step: 1 | -1) => {
    const list = order([...entries.current.entries()]);
    if (!list.length) return;
    const at = list.findIndex((x) => x.id === focusedRef.current);
    const next = at < 0 ? (step === 1 ? 0 : list.length - 1) : (at + step + list.length) % list.length;
    focus(list[next].id);
  };

  useKeyboard((key) => {
    if (key.eventType === "release") return;
    if (key.name === "tab") {
      move(key.shift ? -1 : 1);
      return;
    }
    const current = focusedRef.current ? entries.current.get(focusedRef.current) : undefined;
    if (key.name === "escape" && current) {
      if (!current.onKey?.(key)) setFocusedId(null);
      return;
    }
    if (current && !current.disabled) {
      if (current.onKey?.(key)) return;
      const activates = key.name === "return" || key.name === "enter" || (key.name === "space" && current.kind !== "text");
      if (activates && current.onActivate) {
        current.onActivate();
        return;
      }
      if (current.kind === "text") return;
    }
    onUnhandledKey?.(key);
  });

  usePaste((event) => {
    const current = focusedRef.current ? entries.current.get(focusedRef.current) : undefined;
    current?.onPaste?.(decodePasteBytes(event.bytes));
  });

  const focusFirst = useCallback(() => {
    const list = order([...entries.current.entries()]);
    if (list.length) focus(list[0].id);
  }, [focus]);

  const api = useMemo(() => ({ register, focus, focusFirst }), [register, focus, focusFirst]);
  return (
    <FocusContext.Provider value={api}>
      <FocusedIdContext.Provider value={focusedId}>{children}</FocusedIdContext.Provider>
    </FocusContext.Provider>
  );
}

export function useFocusApi(): FocusApi | null {
  return useContext(FocusContext);
}

/**
 * Make a component focusable. Attach `ref` to its outer box. Outside a
 * FocusProvider this is inert (focused is always false), so components still
 * render in hosts that do their own input handling.
 */
export function useFocusable(entry: FocusEntry) {
  const api = useContext(FocusContext);
  const id = useId();
  const nodeRef = useRef<BoxRenderable | null>(null);
  const latest = useRef(entry);
  latest.current = entry;

  useEffect(() => {
    if (!api) return;
    return api.register(id, {
      // Read through to the latest entry: kind and disabled may change without re-registering
      // (re-registering would drop focus, e.g. a table cell switching to edit mode).
      get kind() {
        return latest.current.kind;
      },
      get disabled() {
        return latest.current.disabled;
      },
      onActivate: () => latest.current.onActivate?.(),
      onKey: (k) => latest.current.onKey?.(k) ?? false,
      onPaste: (t) => latest.current.onPaste?.(t),
      node: () => nodeRef.current,
    } as Registered);
  }, [api, id]);

  const focused = useContext(FocusedIdContext) === id;
  const focus = useCallback(() => api?.focus(id), [api, id]);
  return { ref: nodeRef, focused, focus, id };
}
