# openui-terminal

Terminal renderer for [OpenUI Lang](https://openui.com). Your agent answers with a real interface in the terminal (cards, tables, metrics, callouts, steps, buttons) that builds itself while the model streams.

```ts
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { Renderer } from "@openuidev/react-lang";
import { toTerminal } from "openui-terminal";

const library = toTerminal(openuiLibrary); // same prompt as the web, terminal renderers
// <Renderer response={text} library={library} isStreaming /> inside an OpenTUI app
```

- **Same contract as the web.** `toTerminal()` keeps every component name, schema and the system prompt (`library.prompt()` is byte-identical), so one model output renders in the browser and in the terminal.
- **Official runtime.** Parsing, streaming, `$state`, `Action`, `Query` and `Mutation` run in `@openuidev/react-lang` unchanged. This package only draws.
- **Never breaks.** Components without a terminal renderer yet fall back to a readable block.

Work in progress for the Burn The Chat buildathon.
