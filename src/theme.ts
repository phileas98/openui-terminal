/**
 * Terminal palette. Warm neutrals with one amber accent, tuned to read well on
 * both dark and light terminal backgrounds. Every renderer pulls colors from here.
 */
export interface TerminalTheme {
  text: string;
  muted: string;
  faint: string;
  accent: string;
  border: string;
  sunk: string;
  info: string;
  success: string;
  warning: string;
  danger: string;
}

export const defaultTheme: TerminalTheme = {
  text: "#E7E2D8",
  muted: "#9A9488",
  faint: "#5E5A52",
  accent: "#F0A83C",
  border: "#4C4840",
  sunk: "#22201C",
  info: "#79AEDB",
  success: "#86B98A",
  warning: "#E6B450",
  danger: "#E2705E",
};

let current: TerminalTheme = defaultTheme;

/** Replace the active palette (merged over the default). Call before rendering. */
export function setTheme(overrides: Partial<TerminalTheme>): void {
  current = { ...defaultTheme, ...overrides };
}

export function theme(): TerminalTheme {
  return current;
}

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "error";

export function toneColor(tone: string | undefined): string {
  const t = theme();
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
