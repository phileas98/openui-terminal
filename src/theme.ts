import { useSyncExternalStore } from "react";

/**
 * Color themes. Every renderer reads its colors from the active theme, so a
 * whole interface can switch palette at runtime without losing its state.
 * Pick a preset, override a few colors, or let the terminal decide:
 * autoTheme(renderer) asks the terminal whether its background is light or dark.
 */
export interface TerminalTheme {
  name: string;
  mode: "dark" | "light";
  /** Terminal background the palette is designed for (also used to blend fills). */
  bg: string;
  text: string;
  muted: string;
  faint: string;
  accent: string;
  /** Text drawn on an accent background (primary buttons, selected chips, carets). */
  onAccent: string;
  border: string;
  /** Slightly raised or sunk surface: inputs, code, tiles. */
  sunk: string;
  /** Dialog surface above the page. */
  overlay: string;
  info: string;
  success: string;
  warning: string;
  danger: string;
  /** Chart series colors, in order. */
  series: string[];
}

export const themes = {
  ember: {
    name: "ember",
    mode: "dark",
    bg: "#1A1814",
    text: "#E7E2D8",
    muted: "#9A9488",
    faint: "#5E5A52",
    accent: "#F0A83C",
    onAccent: "#1A1814",
    border: "#4C4840",
    sunk: "#22201C",
    overlay: "#14120F",
    info: "#79AEDB",
    success: "#86B98A",
    warning: "#E6B450",
    danger: "#E2705E",
    series: ["#F0A83C", "#79AEDB", "#86B98A", "#E2705E", "#B69CE0", "#5FC4B8", "#E6B450", "#9A9488"],
  },
  paper: {
    name: "paper",
    mode: "light",
    bg: "#FBFAF7",
    text: "#1F1D1A",
    muted: "#5F5A52",
    faint: "#9C968C",
    accent: "#B8560F",
    onAccent: "#FFFFFF",
    border: "#D6D1C7",
    sunk: "#F0EDE6",
    overlay: "#FFFFFF",
    info: "#1F6FB2",
    success: "#2E7D4F",
    warning: "#A86A00",
    danger: "#C0392B",
    series: ["#B8560F", "#1F6FB2", "#2E7D4F", "#C0392B", "#7A4FC2", "#0F8A80", "#A86A00", "#5F5A52"],
  },
  contrast: {
    name: "contrast",
    mode: "dark",
    bg: "#000000",
    text: "#FFFFFF",
    muted: "#D0D0D0",
    faint: "#9A9A9A",
    accent: "#FFD400",
    onAccent: "#000000",
    border: "#BFBFBF",
    sunk: "#1C1C1C",
    overlay: "#000000",
    info: "#4FC3FF",
    success: "#4CFF7A",
    warning: "#FFD400",
    danger: "#FF5C5C",
    series: ["#FFD400", "#4FC3FF", "#4CFF7A", "#FF5C5C", "#E08BFF", "#00E5D4", "#FF9F1C", "#D0D0D0"],
  },
  dracula: {
    name: "dracula",
    mode: "dark",
    bg: "#282A36",
    text: "#F8F8F2",
    muted: "#BFC3D9",
    faint: "#6272A4",
    accent: "#BD93F9",
    onAccent: "#282A36",
    border: "#44475A",
    sunk: "#21222C",
    overlay: "#1E1F29",
    info: "#8BE9FD",
    success: "#50FA7B",
    warning: "#F1FA8C",
    danger: "#FF5555",
    series: ["#BD93F9", "#8BE9FD", "#50FA7B", "#FF79C6", "#FFB86C", "#F1FA8C", "#FF5555", "#6272A4"],
  },
  nord: {
    name: "nord",
    mode: "dark",
    bg: "#2E3440",
    text: "#ECEFF4",
    muted: "#C0C8D6",
    faint: "#6B758A",
    accent: "#88C0D0",
    onAccent: "#2E3440",
    border: "#4C566A",
    sunk: "#3B4252",
    overlay: "#272C36",
    info: "#81A1C1",
    success: "#A3BE8C",
    warning: "#EBCB8B",
    danger: "#BF616A",
    series: ["#88C0D0", "#A3BE8C", "#EBCB8B", "#B48EAD", "#D08770", "#81A1C1", "#BF616A", "#8FBCBB"],
  },
  gruvbox: {
    name: "gruvbox",
    mode: "dark",
    bg: "#282828",
    text: "#EBDBB2",
    muted: "#BDAE93",
    faint: "#7C6F64",
    accent: "#FE8019",
    onAccent: "#282828",
    border: "#504945",
    sunk: "#32302F",
    overlay: "#1D2021",
    info: "#83A598",
    success: "#B8BB26",
    warning: "#FABD2F",
    danger: "#FB4934",
    series: ["#FE8019", "#83A598", "#B8BB26", "#FB4934", "#D3869B", "#8EC07C", "#FABD2F", "#A89984"],
  },
} satisfies Record<string, TerminalTheme>;

export type ThemeName = keyof typeof themes;

/** Kept for compatibility: the default dark palette. */
export const defaultTheme: TerminalTheme = themes.ember;

let current: TerminalTheme = themes.ember;
let version = 0;
const listeners = new Set<() => void>();

/**
 * Switch theme: a preset name, a full theme, or overrides merged over the
 * current (or named base) theme. Every mounted component redraws.
 */
export function setTheme(next: ThemeName | Partial<TerminalTheme>, base?: ThemeName): void {
  if (typeof next === "string") current = themes[next] ?? current;
  else current = { ...(base ? themes[base] : current), ...next };
  version++;
  listeners.forEach((l) => l());
}

/** The active theme, for helpers outside React components. */
export function theme(): TerminalTheme {
  return current;
}

/** The active theme inside a component; re-renders the component when the theme changes. */
export function useTheme(): TerminalTheme {
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => version,
  );
  return current;
}

/** Cycle through the presets (handy for a key binding). Returns the new theme's name. */
export function nextTheme(): ThemeName {
  const names = Object.keys(themes) as ThemeName[];
  const i = names.indexOf(current.name as ThemeName);
  const name = names[(i + 1) % names.length];
  setTheme(name);
  return name;
}

/**
 * Match the terminal: ask whether its background is light or dark and pick
 * `light` or `dark` accordingly (paper / ember by default). Keeps the current
 * theme if the terminal does not answer quickly.
 */
export async function autoTheme(
  renderer: { waitForThemeMode?: (timeoutMs?: number) => Promise<"dark" | "light" | null> },
  { light = "paper", dark = "ember", timeoutMs = 400 }: { light?: ThemeName; dark?: ThemeName; timeoutMs?: number } = {},
): Promise<"dark" | "light" | null> {
  const mode = (await renderer.waitForThemeMode?.(timeoutMs).catch(() => null)) ?? null;
  if (mode) setTheme(mode === "light" ? light : dark);
  return mode;
}

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "error";

export function toneColor(tone: string | undefined): string {
  const t = current;
  switch (tone) {
    case "info":
      return t.info;
    case "success":
      return t.success;
    case "warning":
      return t.warning;
    case "danger":
    case "error":
      return t.danger;
    default:
      return t.muted;
  }
}
