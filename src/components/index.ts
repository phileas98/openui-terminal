import * as actions from "./actions";
import * as data from "./data";
import * as layout from "./layout";
import * as text from "./text";
import type { TerminalComponent } from "./types";

/** Terminal renderers for the OpenUI standard library, keyed by component name. */
export const terminalComponents: Record<string, TerminalComponent> = {
  // layout
  Stack: layout.Stack,
  Card: layout.Card,
  CardHeader: layout.CardHeader,
  InlineHeader: layout.InlineHeader,
  Separator: layout.Separator,
  Steps: layout.Steps,
  StepsItem: layout.StepsItem,
  // text
  TextContent: text.TextContent,
  MarkDownRenderer: text.MarkDownRenderer,
  Callout: text.Callout,
  TextCallout: text.TextCallout,
  CodeBlock: text.CodeBlock,
  Label: text.Label,
  Text: text.Text,
  BoldText: text.BoldText,
  MetricIndicatorInline: text.MetricIndicatorInline,
  MetricIndicatorWithStrikethrough: text.MetricIndicatorWithStrikethrough,
  // data
  Table: data.Table,
  Col: data.Col,
  Tag: data.Tag,
  TagBlock: data.TagBlock,
  Icon: data.Icon,
  EntityList: data.EntityList,
  ListBlock: data.ListBlock,
  ListItem: data.ListItem,
  // actions
  Button: actions.Button,
  Buttons: actions.Buttons,
};

export type { TerminalComponent, RenderProps } from "./types";
