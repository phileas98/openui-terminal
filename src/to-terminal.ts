import { createLibrary } from "@openuidev/react-lang";
import { terminalComponents, type TerminalComponent } from "./components";
import { installDomAdapter } from "./dom";
import { fallbackFor } from "./fallback";

type AnyLibrary = {
  components: Record<string, any>;
  componentGroups?: any;
  functions?: Record<string, any>;
  actions?: Record<string, any>;
  root?: string;
};

export interface ToTerminalOptions {
  /** Your own terminal renderers, by component name. They win over the built-in ones. */
  components?: Record<string, TerminalComponent>;
}

/**
 * Turn any OpenUI library into a terminal library. Component names, schemas,
 * descriptions, functions and actions are kept as they are, so the system
 * prompt (library.prompt()) is identical to the web one: the same model output
 * renders in the browser and in the terminal. Only the renderers change.
 */
export function toTerminal<L extends AnyLibrary>(library: L, options: ToTerminalOptions = {}) {
  installDomAdapter();
  const renderers = { ...terminalComponents, ...options.components };
  return createLibrary({
    root: library.root,
    componentGroups: library.componentGroups,
    functions: Object.values(library.functions ?? {}),
    actions: Object.values(library.actions ?? {}),
    components: Object.values(library.components).map((c: any) => ({
      ...c,
      component: renderers[c.name] ?? fallbackFor(c.name),
    })),
  } as any);
}

/** Which components of a library have a dedicated terminal renderer. */
export function coverage(library: AnyLibrary, extra: Record<string, TerminalComponent> = {}) {
  const names = Object.keys(library.components);
  const covered = names.filter((n) => n in terminalComponents || n in extra);
  return {
    covered,
    missing: names.filter((n) => !covered.includes(n)),
    ratio: names.length ? covered.length / names.length : 1,
  };
}
