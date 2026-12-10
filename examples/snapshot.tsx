// Print how a sample response renders, frame by frame. Usage: bun examples/snapshot.tsx [sample] [chunks]
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";
import { coverage, toTerminal } from "../src";
import { renderFrames } from "../test/harness";
import * as samples from "./samples";

const name = (process.argv[2] ?? "deployReport") as keyof typeof samples;
const chunks = Number(process.argv[3] ?? 1);
const library = toTerminal(openuiLibrary);
const { frames, actions } = await renderFrames(library, samples[name], { chunks, width: 96, height: 44 });
frames.forEach((f, i) => console.log(`\n── frame ${i + 1}/${frames.length} ${"─".repeat(60)}\n${f}`));
const cov = coverage(openuiLibrary);
console.log(`\ncoverage: ${cov.covered.length}/${cov.covered.length + cov.missing.length} components`);
if (actions.length) console.log("actions:", actions);
process.exit(0);
