import { useMemo, useState } from "react";
import type { NativeImage } from "@opentui/core";
import { useTheme } from "./theme";
import { str } from "./util";

/**
 * Real images in the terminal. OpenTUI's native <image> picks the best
 * protocol the terminal supports: Kitty graphics (Kitty, WezTerm, Ghostty)
 * or Sixel (Windows Terminal, VS Code with images enabled, foot, mlterm...)
 * for full-resolution pictures, and colored blocks everywhere else.
 * It loads URLs, files and bytes (PNG, JPEG, WebP, GIF).
 */

export type ImageMode = "auto" | "kitty" | "sixel" | "blocks";

/**
 * Which image protocol to ask for. Some terminals announce Sixel but never
 * draw it: VS Code on Windows goes through ConPTY, which drops the image data.
 * There we use colored blocks, which always show. OPENUI_IMAGES=auto|kitty|sixel|blocks
 * overrides the choice.
 */
export function imageMode(env: Record<string, string | undefined> = process.env, platform: string = process.platform): ImageMode {
  const forced = env.OPENUI_IMAGES as ImageMode | undefined;
  if (forced && ["auto", "kitty", "sixel", "blocks"].includes(forced)) return forced;
  if (platform === "win32" && env.TERM_PROGRAM === "vscode") return "blocks";
  return "auto";
}

/** Terminal cells are about twice as tall as wide. */
const CELL_ASPECT = 2;

/** data: URLs are decoded here; http(s) URLs and paths go straight to the native loader. */
function toSource(src: string): string | Uint8Array {
  if (!src.startsWith("data:")) return src;
  const comma = src.indexOf(",");
  const meta = src.slice(5, comma);
  const body = src.slice(comma + 1);
  return meta.endsWith(";base64") ? new Uint8Array(Buffer.from(body, "base64")) : new TextEncoder().encode(decodeURIComponent(body));
}

export interface TerminalImageProps {
  src?: string;
  alt?: string;
  /** Width in cells. */
  width: number;
  /** Height in cells; default keeps the image's aspect ratio once it has loaded. */
  height?: number;
  /** "cover" fills the box and crops (default); "fit" shows the whole image. */
  fit?: "cover" | "fit";
}

/** An image drawn in the terminal; shows its alt text while loading or if it cannot be drawn. */
export function TerminalImage({ src, alt, width, height, fit = "cover" }: TerminalImageProps) {
  const t = useTheme();
  const [ratio, setRatio] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const source = useMemo(() => (src ? toSource(src) : undefined), [src]);
  const rows = height ?? Math.max(2, Math.round(ratio ? (width * ratio) / CELL_ASPECT : width / 3));

  if (!source || failed) {
    return (
      <box width={width} height={rows} backgroundColor={t.sunk} justifyContent="center" alignItems="center" flexShrink={0}>
        <text fg={t.faint}>{`▣ ${str(alt) || "image"}`.slice(0, Math.max(1, width - 2))}</text>
      </box>
    );
  }
  return (
    <box width={width} height={rows} backgroundColor={t.sunk} flexShrink={0}>
      <image
        source={source}
        fit={fit}
        protocol={imageMode()}
        width={width}
        height={rows}
        onLoad={(img: NativeImage) => setRatio(img.height / img.width)}
        onError={() => setFailed(true)}
      />
    </box>
  );
}
