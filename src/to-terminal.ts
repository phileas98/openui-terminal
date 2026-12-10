import { createLibrary } from "@openuidev/react-lang";
import { terminalComponents, type TerminalComponent } from "./components";
import { agentComponents, agentGroup } from "./components/agent";
import { powerComponents, powerGroup } from "./components/power";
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
  /**
   * Add the terminal-native components (Diff, CommandBlock, TaskProgress...)
   * to the library, so the model can use them. Off by default: then the
   * prompt stays byte-identical to the web one.
   */
  extras?: boolean;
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
  const base = Object.values(library.components).map((c: any) => ({
    ...c,
    component: renderers[c.name] ?? fallbackFor(c.name),
  }));
  const extras = options.extras ? [...agentComponents, ...powerComponents].filter((c) => !(c.name in library.components)) : [];
  return createLibrary({
    root: library.root,
    componentGroups: options.extras ? [...(library.componentGroups ?? []), agentGroup, powerGroup] : library.componentGroups,
    functions: Object.values(library.functions ?? {}),
    actions: Object.values(library.actions ?? {}),
    components: [...base, ...extras],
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
