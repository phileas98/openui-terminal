/** Hand-written OpenUI Lang responses in the official standard-library syntax. */

export const deployReport = `root = Stack([header, kpis, card, steps, cta])
header = CardHeader("Release 2.4 · production rollout", "Rolled out 2 h ago to 3 regions")
kpis = Stack([k1, k2, k3], "row", "l")
k1 = Card([TextContent("Error rate", "small"), MetricIndicatorInline("0.12%", "last hour", {direction: "down", value: 38})], "sunk")
k2 = Card([TextContent("p95 latency", "small"), MetricIndicatorInline("184 ms", "vs 2.3", {direction: "down", value: 12})], "sunk")
k3 = Card([TextContent("Requests", "small"), MetricIndicatorInline("1.2M", "today", {direction: "up", value: 9})], "sunk")
card = Card([InlineHeader("Regions", "Health checks every 30 s"), tbl, warn])
tbl = Table([Col("Region", ["eu-west-1", "us-east-1", "ap-south-1"]), Col("Status", [Tag("healthy", null, "sm", "success"), Tag("healthy", null, "sm", "success"), Tag("degraded", null, "sm", "warning")]), Col("p95 (ms)", [171, 158, 342], "number"), Col("Pods", [12, 18, 6], "number")])
warn = Callout("warning", "ap-south-1 is slower than usual", "Latency went up after the **2.4** image pull. Scaling to 9 pods should fix it.")
steps = Steps([StepsItem("Scale ap-south-1", "Raise replicas from 6 to 9"), StepsItem("Watch p95 for 10 minutes", "Target: under 200 ms"), StepsItem("Close the rollout", "Tag the release as stable")])
cta = Buttons([Button("Scale to 9 pods", Action([@ToAssistant("Scale ap-south-1 to 9 pods")]), "primary"), Button("Roll back", Action([@ToAssistant("Roll back to 2.3")]), "secondary", "destructive"), Button("Open logs", Action([@OpenUrl("https://example.com/logs")]), "tertiary")])
`;

export const counter = `root = Stack([title, Card([line, btns])])
$count = 0
title = TextContent("Reactive state, no model round-trip", "large-heavy")
line = TextContent("Clicks: " + $count)
btns = Buttons([Button("+1", Action([@Set($count, $count + 1)])), Button("Reset", Action([@Set($count, 0)]), "secondary")])
`;

export const unknownComponent = `root = Stack([note, w])
note = TextContent("A custom component with no terminal renderer still shows its content:")
w = WeatherWidget("Cotonou", "31 °C, sunny")
`;

/** Written by Claude in this session, following openuiLibrary.prompt(), for: "Quel ordinateur portable pour un étudiant en dev, budget 800 € ?" */
export const claudeAnswer = `root = Stack([head, picks, why, next])
head = CardHeader("Portable pour étudiant en dev, budget 800 €", "3 choix solides, classés par rapport qualité-prix")
picks = Table([Col("Modèle", ["MacBook Air M2 (reconditionné)", "Lenovo ThinkPad E14 Gen 6", "ASUS Vivobook 16"]), Col("Prix", [779, 749, 649], "number"), Col("RAM", ["16 Go", "16 Go", "16 Go"]), Col("Atout", [Tag("autonomie", null, "sm", "success"), Tag("clavier", null, "sm", "info"), Tag("grand écran", null, "sm", "neutral")])])
why = Callout("info", "Le critère qui compte le plus", "Prends **16 Go de RAM minimum** : Docker, un IDE et un navigateur ouverts ensemble dépassent vite 8 Go.")
next = Buttons([Button("Comparer les écrans", Action([@ToAssistant("Compare les écrans de ces 3 modèles")])), Button("Voir sous 600 €", Action([@ToAssistant("Même question avec 600 € de budget")]), "secondary")])
`;

export const bookingForm = `root = Stack([head, form])
head = CardHeader("Book your stay", "Hotel Azur · Cotonou")
form = Form("booking", btns, [f1, f2, f3, f4, f5, f6, f7, f8])
f1 = FormControl("Full name", Input("name", "Ada Lovelace", "text", {required: true}))
f2 = FormControl("Email", Input("email", "you@example.com", "email", {required: true, email: true}), "The confirmation is sent here")
f3 = FormControl("Room", Select("room", [SelectItem("single", "Single"), SelectItem("double", "Double"), SelectItem("suite", "Suite")]))
f4 = FormControl("Dates", DatePicker("dates", "range"))
f5 = FormControl("Guests", Slider("guests", "discrete", 1, 6, 1, [2]))
f6 = FormControl("Extras", CheckBoxGroup("extras", [CheckBoxItem("Breakfast", "Served 7 to 10 am", "breakfast", true), CheckBoxItem("Airport pickup", "+25 €", "pickup")]))
f7 = FormControl("Payment", RadioGroup("pay", [RadioItem("Card", "Pay now", "card"), RadioItem("On site", "Pay at check-in", "onsite")], "card"))
f8 = FormControl("Interests", Chips("tags", "multiple", [ChipItem("beach", "Beach"), ChipItem("food", "Food"), ChipItem("hiking", "Hiking")]))
btns = Buttons([Button("Book", Action([@ToAssistant("Book this stay")]), "primary"), Button("Cancel", Action([@ToAssistant("Cancel booking")]), "secondary")])
`;

export const salesCharts = `root = Stack([head, row1, row2, row3])
head = CardHeader("Q4 sales review", "October to December, all regions")
row1 = Stack([c1, c2], "row", "l")
c1 = Card([InlineHeader("Revenue by month"), BarChart(["Oct", "Nov", "Dec"], [Series("Online", [42, 51, 68]), Series("Stores", [30, 34, 41])], "grouped")])
c2 = Card([InlineHeader("Signups per week"), LineChart(["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8"], [Series("2026", [120, 135, 128, 160, 172, 190, 205, 240]), Series("2025", [100, 98, 110, 115, 112, 125, 130, 138])], "natural")])
row2 = Stack([c3, c4], "row", "l")
c3 = Card([InlineHeader("Revenue mix"), PieChart(["Online", "Stores", "Partners", "Other"], [161, 105, 48, 12], "donut")])
c4 = Card([InlineHeader("Top products"), HorizontalBarChart(["Running shoes", "Rain jacket", "Backpack 30L", "Water bottle"], [Series("Units", [940, 610, 455, 380])])])
row3 = Stack([c5, c6], "row", "l")
c5 = Card([InlineHeader("Active users"), AreaChart(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], [Series("Users", [3.1, 3.4, 3.3, 3.9, 4.4, 5.2, 4.8])])])
c6 = Card([InlineHeader("Team scores"), RadarChart(["Speed", "Quality", "Cost", "Support", "Scale"], [Series("Us", [8, 9, 6, 7, 8]), Series("Rival", [6, 7, 8, 5, 6])])])
`;

/** A small generated PNG (sunset gradient with a sun), so image samples work offline. */
export function sunsetDataUrl(w = 96, h = 54): string {
  // Lazy import keeps samples.ts free of Node APIs for the other samples.
  const { PNG } = require("pngjs") as typeof import("pngjs");
  const png = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const t = y / h;
      const sea = y > h * 0.62;
      const sun = Math.hypot(x - w * 0.62, y - h * 0.55) < h * 0.16 && !sea;
      const [r, g, b] = sun ? [255, 214, 120] : sea ? [20 + 30 * (1 - t), 60 + 40 * (1 - t), 110 + 50 * (1 - t)] : [240 - 80 * t, 120 + 40 * t, 90 + 60 * t];
      png.data[i] = r; png.data[i + 1] = g; png.data[i + 2] = b; png.data[i + 3] = 255;
    }
  }
  return "data:image/png;base64," + PNG.sync.write(png).toString("base64");
}

export const richContent = (img: string) => `root = Stack([head, tabs, cards, acc, table, gallery])
head = ImageTextLarge("${img}", "Sunset over the bay", "Ouidah weekend guide", "Beaches, food and history, 45 min from Cotonou")
tabs = Tabs([TabItem("plan", "Plan", [steps]), TabItem("budget", "Budget", [budget]), TabItem("tips", "Tips", [tips])])
steps = Steps([StepsItem("Morning", "Route des Esclaves and the Door of No Return"), StepsItem("Lunch", "Grilled fish on the beach"), StepsItem("Afternoon", "Python temple and the basilica")])
budget = EntityList([{left: "Transport", right: "6 000 F", rightVariant: "number"}, {left: "Food", right: "9 500 F", rightVariant: "number"}], "default", {left: "Item", right: "Cost"}, {left: "Total", right: "15 500 F", rightVariant: "number"})
tips = TextContent("Leave **before 8 am** to beat the traffic on the coastal road.")
cards = SnippetCardBlock([SnippetCardItem("a", IconText(Icon("clock"), "info", "sm", "Drive"), BoldText("number", "45 min")), SnippetCardItem("b", IconText(Icon("sun"), "warning", "sm", "Weather"), BoldText("text", "31 °C")), SnippetCardItem("c", IconText(Icon("map-pin"), "success", "sm", "Distance"), BoldText("number", "42 km")), SnippetCardItem("d", IconText(Icon("star"), "neutral", "sm", "Rating"), BoldText("number", "4.7"))], "grid", true, Action([@ToAssistant("Tell me more")]))
acc = Accordion([AccordionItem("q1", "Is it safe to swim?", [TextContent("Currents are strong. Swim only where locals do, and never alone.")]), AccordionItem("q2", "Do I need cash?", [TextContent("Yes, most small places take cash only.")])])
table = EditableTable("packing", [{type: "text", key: "item", header: "Item"}, {type: "number", key: "qty", header: "Qty"}, {type: "select", key: "who", header: "Who", options: [{value: "me", label: "Me"}, {value: "ama", label: "Ama"}]}], [{id: "1", values: ["Sunscreen", 1, "me"]}, {id: "2", values: ["Water", 6, "ama"]}])
gallery = ImageGallery([{src: "${img}", alt: "The bay", details: "6 pm"}, {src: "${img}", alt: "Fishermen", details: "7 am"}])
`;

/** A coding agent's answer using the terminal-native components (toTerminal(lib, { extras: true })). */
export const agentSession = `root = Stack([head, progress, diff, cmd])
head = CardHeader("Fix: cart total ignores discount codes", "2 files changed, tests to run")
progress = TaskProgress("Working on it", [TaskStep("Read the failing test", "done", "cart.test.ts"), TaskStep("Find the cause", "done", "discount applied after rounding"), TaskStep("Patch total()", "done"), TaskStep("Run the test suite", "running"), TaskStep("Update the changelog", "pending")])
diff = Diff("src/cart.ts", "@@ -12,7 +12,8 @@ export function total(items, code) {\\n   const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0)\\n-  const rounded = Math.round(subtotal)\\n-  return applyDiscount(rounded, code)\\n+  const discounted = applyDiscount(subtotal, code)\\n+  // Round once, after the discount, so 10% off 9.99 is 8.99 and not 9.00\\n+  return Math.round(discounted * 100) / 100\\n }")
cmd = CommandBlock("bun test cart", "Run the cart tests to confirm the fix")
`;

/** Debugging session: logs, the API response and the files involved. */
export const debugSession = `root = Stack([head, logs, json, files])
head = CardHeader("Why checkout fails for some users", "3 timeouts in the last 10 minutes, all on the payments call")
logs = LogTail(["12:00:01 INFO  api started on :8080", "12:00:04 DEBUG pool size=10", "12:01:12 INFO  POST /checkout 200 182ms", "12:01:40 WARN  payments latency 2400ms", "12:01:43 ERROR POST /checkout 504 timeout after 3000ms", "12:02:05 INFO  POST /checkout 200 201ms", "12:02:31 ERROR POST /checkout 504 timeout after 3000ms", "12:03:02 WARN  retry queue length=14", "12:03:10 ERROR POST /checkout 504 timeout after 3000ms"], "api.log", "timeout")
json = JsonTree({status: 504, error: {code: "UPSTREAM_TIMEOUT", service: "payments", timeoutMs: 3000}, request: {id: "req_8f2a", user: 4211, items: 3, total: 48.5}, retry: true}, "Last failed response")
files = FileTree(["src/server.ts", "src/routes/checkout.ts", "src/services/payments.ts", "src/services/db.ts", "src/config/timeouts.ts", "test/checkout.test.ts", "package.json"], "Files involved", [{path: "src/services/payments.ts", status: "modified"}, {path: "src/config/timeouts.ts", status: "modified"}, {path: "test/checkout.test.ts", status: "added"}])
`;

/** Flowchart, a live dashboard fed by a refreshing system query, and fuzzy search over real files. */
export const powerSession = `root = Stack([head, flow, live, picker])
head = CardHeader("Checkout, explained and monitored", "Flow of a payment, this machine live, and the project files")
flow = Flowchart([{id: "req", label: "Checkout request", kind: "start"}, {id: "cart", label: "Validate cart"}, {id: "ok", label: "Cart valid?", kind: "decision"}, {id: "pay", label: "Call payments API"}, {id: "err", label: "Show error", kind: "end"}, {id: "slow", label: "Timed out?", kind: "decision"}, {id: "db", label: "Save order", kind: "data"}, {id: "done", label: "Order confirmed", kind: "end"}], [{from: "req", to: "cart"}, {from: "cart", to: "ok"}, {from: "ok", to: "pay", label: "yes"}, {from: "ok", to: "err", label: "no"}, {from: "pay", to: "slow"}, {from: "slow", to: "pay", label: "retry"}, {from: "slow", to: "db", label: "no"}, {from: "db", to: "done"}], "Checkout flow")
stats = Query("system_stats", {}, {cpu: 0, memPercent: 0, memUsedGb: 0, memTotalGb: 0, uptimeHours: 0, time: ""}, 2)
live = Live([kpis, mem], "This machine")
kpis = Stack([k1, k2, k3], "row", "l")
k1 = Card([TextContent("CPU", "small"), TextContent("" + stats.cpu + " %", "large-heavy")], "sunk")
k2 = Card([TextContent("Memory", "small"), TextContent(stats.memUsedGb + " / " + stats.memTotalGb + " GB", "large-heavy")], "sunk")
k3 = Card([TextContent("Uptime", "small"), TextContent(stats.uptimeHours + " h", "large-heavy")], "sunk")
mem = SingleStackedBarChart(["Memory used", "Free"], [stats.memPercent, 100 - stats.memPercent])
files = Query("list_files", {dir: "."}, {files: []})
picker = FuzzyPicker(files.files, "Jump to a file…")
`;

