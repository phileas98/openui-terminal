import type { ReactNode } from "react";

/** Same contract as @openuidev/react-lang's ComponentRenderer, loosened for evaluated props. */
export interface RenderProps<P = Record<string, any>> {
  props: P;
  renderNode: (value: unknown) => ReactNode;
  statementId?: string;
}

export type TerminalComponent<P = Record<string, any>> = (args: RenderProps<P>) => ReactNode;

/** A component that only carries data for its parent (Col, TabItem, StepsItem...). */
export const DataOnly: TerminalComponent = () => null;
