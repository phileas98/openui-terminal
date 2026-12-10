import { BoxRenderable } from "@opentui/core";
import { extend } from "@opentui/react";

/**
 * @openuidev/react-lang's default <Renderer /> wraps generated content in a few
 * plain DOM tags (div, section, button). In the terminal there is no DOM, so we
 * register those tag names once as layout boxes. Everything else (parser,
 * streaming, state, actions, queries) runs unchanged from the official runtime.
 */
class DomBox extends BoxRenderable {
  constructor(ctx: any, options: Record<string, any> = {}) {
    // Drop web-only props (style objects, aria-*, role...) that a terminal box cannot use.
    const { style, hidden, role, className, onClick, dimmed, type, disabled, ...rest } = options;
    for (const key of Object.keys(rest)) if (key.startsWith("aria-") || key.startsWith("data-")) delete rest[key];
    super(ctx, { flexDirection: "column", ...rest, visible: !hidden });
  }
}

let installed = false;

export function installDomAdapter(): void {
  if (installed) return;
  installed = true;
  extend({ div: DomBox, section: DomBox, button: DomBox } as any);
}
