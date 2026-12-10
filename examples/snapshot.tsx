// Print how a sample response renders, frame by frame. Usage: bun examples/snapshot.tsx [sample] [chunks]
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { coverage, systemTools, toTerminal } from "../src";
import { renderFrames } from "../test/harness";
import * as samples from "./samples";

/** Pick a sample by name. The rich sample takes an image: a real photo by default, or IMG=offline for a generated one. */
function sampleText(name: string): string {
  if (name === "richContent") {
    const img = process.env.IMG === "offline" ? samples.sunsetDataUrl() : process.env.IMG ?? "https://picsum.photos/id/1015/960/540.jpg";
    return samples.richContent(img);
  }
  const s = (samples as Record<string, unknown>)[name];
  if (typeof s === "string") return s;
  const names = Object.entries(samples).filter(([, v]) => typeof v === "string").map(([k]) => k);
  console.error(`Unknown sample "${name}". Available: ${[...names, "richContent"].join(", ")}`);
  process.exit(1);
}

const name = process.argv[2] ?? "deployReport";
const chunks = Number(process.argv[3] ?? 1);
const library = toTerminal(openuiLibrary, { extras: true });
const { frames, actions } = await renderFrames(library, sampleText(name), { chunks, width: Number(process.env.W ?? 96), height: Number(process.env.H ?? 44), toolProvider: systemTools });
frames.forEach((f, i) => console.log(`\n── frame ${i + 1}/${frames.length} ${"─".repeat(60)}\n${f}`));
const cov = coverage(openuiLibrary);
console.log(`\ncoverage: ${cov.covered.length}/${cov.covered.length + cov.missing.length} components`);
if (actions.length) console.log("actions:", actions);
process.exit(0);
