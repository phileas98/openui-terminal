import type { KeyEvent } from "@opentui/core";

/** A key that types a character (not a control key or a shortcut). */
export const isPrintable = (k: KeyEvent) =>
  !k.ctrl && !k.meta && typeof k.sequence === "string" && k.sequence.length >= 1 && !/[\x00-\x1f\x7f]/.test(k.sequence);

const isKey = (k: KeyEvent, ...names: string[]) => names.includes(k.name);

/**
 * Apply one key to a text value with a caret. Returns the new value and caret,
 * or null when the key is not an editing key (so the caller can let it through).
 * Shared by form fields and the chat composer.
 */
export function editText(value: string, cursor: number, key: KeyEvent, multiline: boolean): [string, number] | null {
  if (isKey(key, "backspace")) {
    if (cursor === 0) return [value, cursor];
    return [value.slice(0, cursor - 1) + value.slice(cursor), cursor - 1];
  }
  if (isKey(key, "delete")) return [value.slice(0, cursor) + value.slice(cursor + 1), cursor];
  if (isKey(key, "left")) return [value, Math.max(0, cursor - 1)];
  if (isKey(key, "right")) return [value, Math.min(value.length, cursor + 1)];
  if (isKey(key, "home") || (key.ctrl && key.name === "a")) {
    const start = multiline ? value.lastIndexOf("\n", cursor - 1) + 1 : 0;
    return [value, start];
  }
  if (isKey(key, "end") || (key.ctrl && key.name === "e")) {
    const nl = value.indexOf("\n", cursor);
    return [value, multiline && nl >= 0 ? nl : value.length];
  }
  if (key.ctrl && key.name === "u") return ["", 0];
  if (multiline && isKey(key, "return", "enter")) return [value.slice(0, cursor) + "\n" + value.slice(cursor), cursor + 1];
  if (isPrintable(key)) {
    const ch = key.name === "space" ? " " : key.sequence;
    return [value.slice(0, cursor) + ch + value.slice(cursor), cursor + ch.length];
  }
  return null;
}
