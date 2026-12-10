import os from "node:os";
import { readdir, stat } from "node:fs/promises";
import { extname, isAbsolute, join, relative, resolve } from "node:path";

/**
 * Read-only tools a terminal agent can query with Query() and keep live with a
 * refresh interval: machine stats, files and git history. None of them writes,
 * deletes or runs arbitrary commands.
 */

let lastCpu = os.cpus().map((c) => c.times);

function cpuPercent(): number[] {
  const now = os.cpus().map((c) => c.times);
  const pct = now.map((t, i) => {
    const p = lastCpu[i] ?? t;
    const busy = t.user + t.nice + t.sys + t.irq - (p.user + p.nice + p.sys + p.irq);
    const total = busy + (t.idle - p.idle);
    return total > 0 ? Math.round((busy / total) * 100) : 0;
  });
  lastCpu = now;
  return pct;
}

async function walk(dir: string, root: string, out: string[], limit: number, depth: number) {
  if (out.length >= limit || depth > 6) return;
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (out.length >= limit) return;
    if (e.name === "node_modules" || e.name.startsWith(".git") || e.name === "dist") continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) await walk(full, root, out, limit, depth + 1);
    else out.push(relative(root, full).replace(/\\/g, "/"));
  }
}

const MAX_FILE_BYTES = 200_000;

/** A path inside the current folder, or null for anything that escapes it. */
export function insideCwd(path: string, cwd = process.cwd()): string | null {
  const full = resolve(cwd, path);
  const rel = relative(cwd, full);
  if (rel.startsWith("..") || isAbsolute(rel)) return null;
  // Secrets stay out even inside the project.
  if (/(^|[\\/])(\.env(\..*)?|\.git|id_rsa.*|.*\.pem|.*\.key)$/i.test(rel)) return null;
  return full;
}

async function git(args: string[], cwd: string): Promise<string> {
  const proc = Bun.spawn(["git", ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  const text = await new Response(proc.stdout).text();
  await proc.exited;
  return text;
}

export const systemTools: Record<string, (args: any) => Promise<unknown>> = {
  system_stats: async () => {
    const cores = cpuPercent();
    const total = os.totalmem();
    const free = os.freemem();
    return {
      cpu: Math.round(cores.reduce((a, b) => a + b, 0) / Math.max(1, cores.length)),
      cores,
      memUsedGb: +((total - free) / 1e9).toFixed(1),
      memTotalGb: +(total / 1e9).toFixed(1),
      memPercent: Math.round(((total - free) / total) * 100),
      load: os.loadavg().map((l) => +l.toFixed(2)),
      uptimeHours: +(os.uptime() / 3600).toFixed(1),
      host: os.hostname(),
      platform: `${os.platform()} ${os.arch()}`,
      time: new Date().toLocaleTimeString(),
    };
  },
  list_files: async ({ dir = ".", limit = 300 }: { dir?: string; limit?: number }) => {
    const root = join(process.cwd(), dir);
    const files: string[] = [];
    await walk(root, root, files, Math.min(2000, limit), 0);
    return { dir, files, count: files.length };
  },
  git_log: async ({ limit = 30 }: { limit?: number }) => {
    const out = await git(["log", `-n${Math.min(200, limit)}`, "--pretty=format:%h\t%an\t%ar\t%s"], process.cwd());
    const commits = out
      .split("\n")
      .filter(Boolean)
      .map((l) => {
        const [hash, author, when, ...msg] = l.split("\t");
        return { hash, author, when, message: msg.join("\t") };
      });
    return { commits, count: commits.length };
  },
  read_file: async ({ path, maxLines = 400 }: { path: string; maxLines?: number }) => {
    const full = insideCwd(String(path ?? ""));
    if (!full) return { path, error: "Only files inside the current folder can be read (no .env, keys or .git)." };
    const info = await stat(full).catch(() => null);
    if (!info?.isFile()) return { path, error: "No such file." };
    if (info.size > MAX_FILE_BYTES) return { path, error: `File too large (${Math.round(info.size / 1000)} kB, limit 200 kB).` };
    const all = (await Bun.file(full).text()).split(/\r?\n/);
    const lines = all.slice(0, Math.min(2000, maxLines));
    return { path, language: extname(full).slice(1) || "text", content: lines.join("\n"), lines: all.length, truncated: all.length > lines.length };
  },
  time_now: async () => {
    const d = new Date();
    return { iso: d.toISOString(), time: d.toLocaleTimeString(), date: d.toLocaleDateString() };
  },
};

const obj = (properties: Record<string, unknown>) => ({ type: "object", properties });

/** Descriptions of systemTools for the prompt: library.prompt({ tools: systemToolSpecs }). */
export const systemToolSpecs = [
  {
    name: "system_stats",
    description: "This machine right now: average cpu %, per-core cpu %, memory, load, uptime. Refresh every 1-5 s for a live view.",
    inputSchema: obj({}),
    outputSchema: obj({ cpu: { type: "number" }, cores: { type: "array", items: { type: "number" } }, memUsedGb: { type: "number" }, memTotalGb: { type: "number" }, memPercent: { type: "number" }, load: { type: "array" }, uptimeHours: { type: "number" }, host: { type: "string" }, time: { type: "string" } }),
    annotations: { readOnlyHint: true },
  },
  {
    name: "list_files",
    description: "Files under a folder of the current project (relative paths, skips node_modules and .git).",
    inputSchema: obj({ dir: { type: "string" }, limit: { type: "number" } }),
    outputSchema: obj({ files: { type: "array", items: { type: "string" } }, count: { type: "number" } }),
    annotations: { readOnlyHint: true },
  },
  {
    name: "git_log",
    description: "Recent commits of the current repository.",
    inputSchema: obj({ limit: { type: "number" } }),
    outputSchema: obj({ commits: { type: "array", items: obj({ hash: { type: "string" }, author: { type: "string" }, when: { type: "string" }, message: { type: "string" } }) }, count: { type: "number" } }),
    annotations: { readOnlyHint: true },
  },
  {
    name: "read_file",
    description: "Text of one file of the current project, for display (e.g. in a CodeBlock). Paths are relative to the project; .env files and keys are refused.",
    inputSchema: obj({ path: { type: "string" }, maxLines: { type: "number" } }),
    outputSchema: obj({ path: { type: "string" }, language: { type: "string" }, content: { type: "string" }, lines: { type: "number" }, truncated: { type: "boolean" }, error: { type: "string" } }),
    annotations: { readOnlyHint: true },
  },
  {
    name: "time_now",
    description: "Current date and time.",
    inputSchema: obj({}),
    outputSchema: obj({ iso: { type: "string" }, time: { type: "string" }, date: { type: "string" } }),
    annotations: { readOnlyHint: true },
  },
];
