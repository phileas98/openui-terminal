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

export const unknownComponent = `root = Stack([note, chart])
note = TextContent("A component with no terminal renderer yet still shows its content:")
chart = RadarChart(["Speed", "Cost", "Quality"], [Series("Plan A", [3, 4, 5])])
`;
