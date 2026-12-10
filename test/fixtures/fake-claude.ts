// Stands in for `claude -p ... --output-format stream-json` in tests: logs its
// arguments and stdin, then replays a short answer the way the real CLI streams it.
import { appendFileSync, readFileSync } from "node:fs";

const log = process.env.FAKE_CLAUDE_LOG!;
const args = process.argv.slice(2);
appendFileSync(log, `ARGS ${args.join(" ")}\nSTDIN ${await Bun.stdin.text()}\n`);
const sid = `sess-${readFileSync(log, "utf8").split("\n").filter((l) => l.startsWith("ARGS")).length}`;
const out = (o: unknown) => console.log(JSON.stringify(o));

const delta = (text: string) => out({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }, session_id: sid });

out({ type: "system", subtype: "init", session_id: sid, tools: [] });
// First model message: a note, then a tool call (the note must not end up in the answer).
out({ type: "stream_event", event: { type: "message_start" }, session_id: sid });
delta("Let me look at the file first.");
out({ type: "assistant", message: { content: [{ type: "text", text: "Let me look at the file first." }, { type: "tool_use", name: "Read", input: { file_path: `${process.cwd()}/src/app.ts` } }] }, session_id: sid });
out({ type: "user", message: { content: [{ type: "tool_result", content: "export const app = 1;" }] }, session_id: sid });
// Second model message: the answer.
out({ type: "stream_event", event: { type: "message_start" }, session_id: sid });
for (const text of ["root = Card([t", "itle])\ntitle = ", 'TextContent("Hi")']) delta(text);
out({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "hmm" } } });
out({ type: "result", subtype: "success", is_error: false, result: "done", session_id: sid });
