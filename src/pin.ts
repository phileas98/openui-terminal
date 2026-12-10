import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

/**
 * Pin a generated interface: save the OpenUI Lang answer to a .oui file, then
 * relaunch it any time with `openui-terminal run <file>` as a standalone
 * terminal tool. Live queries keep refreshing, buttons keep working.
 */

export const PIN_DIR = "pins";

function slug(text: string): string {
  return (
    text
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "pinned-ui"
  );
}

/** A readable name from the answer itself: its first header or text. */
export function pinName(response: string): string {
  const m = /(?:CardHeader|InlineHeader|TextContent)\(\s*"([^"]{3,80})"/.exec(response);
  return slug(m?.[1] ?? "pinned-ui");
}

export async function savePin(response: string, opts: { name?: string; dir?: string } = {}): Promise<string> {
  const dir = opts.dir ?? PIN_DIR;
  await mkdir(dir, { recursive: true });
  let file = join(dir, `${slug(opts.name ?? pinName(response))}.oui`);
  for (let i = 2; await exists(file); i++) file = join(dir, `${slug(opts.name ?? pinName(response))}-${i}.oui`);
  await writeFile(file, response.trimEnd() + "\n", "utf8");
  return file;
}

export async function loadPin(file: string): Promise<string> {
  return readFile(file, "utf8");
}

export async function listPins(dir = PIN_DIR): Promise<{ name: string; file: string; modified: Date }[]> {
  try {
    const names = (await readdir(dir)).filter((n) => n.endsWith(".oui"));
    const out = await Promise.all(
      names.map(async (n) => ({ name: basename(n, ".oui"), file: join(dir, n), modified: (await stat(join(dir, n))).mtime })),
    );
    return out.sort((a, b) => b.modified.getTime() - a.modified.getTime());
  } catch {
    return [];
  }
}

async function exists(p: string) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}
