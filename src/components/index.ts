import * as actions from "./actions";
import * as charts from "./charts";
import * as data from "./data";
import * as fields from "./fields";
import * as layout from "./layout";
import * as rich from "./rich";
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
  // charts
  BarChart: charts.BarChart,
  HorizontalBarChart: charts.HorizontalBarChart,
  LineChart: charts.LineChart,
  AreaChart: charts.AreaChart,
  Series: charts.Series,
  ScatterChart: charts.ScatterChart,
  ScatterSeries: charts.ScatterSeries,
  Point: charts.Point,
  PieChart: charts.PieChart,
  Slice: charts.Slice,
  RadialChart: charts.RadialChart,
  SingleStackedBarChart: charts.SingleStackedBarChart,
  RadarChart: charts.RadarChart,
  // forms
  Form: fields.Form,
  FormControl: fields.FormControl,
  Input: fields.Input,
  TextArea: fields.TextArea,
  Select: fields.Select,
  SelectItem: fields.SelectItem,
  RadioGroup: fields.RadioGroup,
  RadioItem: fields.RadioItem,
  CheckBoxGroup: fields.CheckBoxGroup,
  CheckBoxItem: fields.CheckBoxItem,
  SwitchGroup: fields.SwitchGroup,
  SwitchItem: fields.SwitchItem,
  Chips: fields.Chips,
  ChipItem: fields.ChipItem,
  OptionCards: fields.OptionCards,
  OptionCard: fields.OptionCard,
  Slider: fields.Slider,
  DatePicker: fields.DatePicker,
  // rich content
  Image: rich.Image,
  ImageBlock: rich.ImageBlock,
  ImageGallery: rich.ImageGallery,
  IconText: rich.IconText,
  ImageText: rich.ImageText,
  ImageTextLarge: rich.ImageTextLarge,
  IconButton: rich.IconButton,
  Tabs: rich.Tabs,
  TabItem: rich.TabItem,
  Accordion: rich.Accordion,
  AccordionItem: rich.AccordionItem,
  Carousel: rich.Carousel,
  Modal: rich.Modal,
  SnippetCardBlock: rich.SnippetCardBlock,
  SnippetCardItem: rich.SnippetCardItem,
  OverviewCardBlock: rich.OverviewCardBlock,
  OverviewCardItem: rich.OverviewCardItem,
  ContextCardBlock: rich.ContextCardBlock,
  ContextCardItem: rich.ContextCardItem,
  CompositeCardBlock: rich.CompositeCardBlock,
  CompositeCardItem: rich.CompositeCardItem,
  VisualCardBlock: rich.VisualCardBlock,
  VisualCardItem: rich.VisualCardItem,
  EditableTable: rich.EditableTable,
  // actions
  Button: actions.Button,
  Buttons: actions.Buttons,
};

export type { TerminalComponent, RenderProps } from "./types";
