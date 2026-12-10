import type { CliRenderer } from "@opentui/core";

/**
 * Ask OpenTUI to redraw every cell on the next frame instead of only the cells
 * that changed. On Windows, output goes through ConPTY, which can drop or shift
 * lines when a screen is updated in many small diffs (fast streaming). One full
 * repaint after a burst of updates puts the screen back in sync.
 */
export function repaint(renderer: CliRenderer): void {
  (renderer as any).forceFullRepaintRequested = true;
  renderer.requestRender();
}
