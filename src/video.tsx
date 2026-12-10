import { useEffect, useRef, useState } from "react";
import { NativeImage } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { useFocusable } from "./focus";
import { imageMode } from "./image";
import { useTheme } from "./theme";

/**
 * A video player inside the terminal. ffmpeg decodes the stream in real time
 * (-re) into raw RGBA frames on a pipe; each frame is shown with OpenTUI's
 * native image, so it is sharp in Kitty / Sixel terminals and drawn with
 * colored blocks elsewhere. ffplay plays the sound in the background.
 * Needs ffmpeg (and ffplay for sound) on the PATH; local files and http(s) URLs.
 */

export interface VideoInfo {
  width: number;
  height: number;
  duration: number;
}

type Proc = ReturnType<typeof Bun.spawn>;

async function run(cmd: string[]): Promise<string> {
  const p = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const out = await new Response(p.stdout).text();
  await p.exited;
  return out;
}

export async function hasBinary(name: string): Promise<boolean> {
  try {
    const p = Bun.spawn([name, "-version"], { stdout: "ignore", stderr: "ignore" });
    return (await p.exited) === 0;
  } catch {
    return false;
  }
}

export async function probeVideo(src: string): Promise<VideoInfo> {
  const json = await run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", src]);
  const data = JSON.parse(json || "{}");
  const s = data.streams?.[0];
  if (!s?.width) throw new Error("no video stream");
  return { width: s.width, height: s.height, duration: Number(data.format?.duration) || 0 };
}

export const formatTime = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

export interface VideoOptions {
  autoplay?: boolean;
  loop?: boolean;
  /** Play the sound with ffplay. Default true. */
  audio?: boolean;
  /** Frames per second to decode. Default: 15 in sharp mode, 20 with blocks. */
  fps?: number;
  /** Widest frame to decode in sharp mode, in pixels. Default 960. */
  maxPixels?: number;
  /** Tallest picture, in rows. Default: 60% of the terminal, so a portrait video still fits. */
  maxRows?: number;
}

/**
 * Picture size in cells, fitted in the width AND the height: a portrait video
 * narrows instead of running off the bottom of the screen. A cell is about
 * twice as tall as it is wide.
 */
export function fitVideo(video: { width: number; height: number }, maxCols: number, maxRows: number): { cols: number; rows: number } {
  const cols = Math.max(4, Math.min(maxCols, Math.round((maxRows * 2 * video.width) / video.height)));
  const rows = Math.max(3, Math.min(maxRows, Math.round((cols * video.height) / video.width / 2)));
  return { cols, rows };
}

export type VideoState = "loading" | "playing" | "paused" | "ended" | "error";

/** Decode and play a video; returns the current frame and the controls. */
export function useVideo(src: string, size: { cols: number }, opts: VideoOptions = {}) {
  const renderer: any = useRenderer();
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [frame, setFrame] = useState<NativeImage | null>(null);
  const [state, setState] = useState<VideoState>("loading");
  const [position, setPosition] = useState(0);
  const [muted, setMuted] = useState(opts.audio === false);
  const procs = useRef<{ video?: Proc; audio?: Proc; gen: number }>({ gen: 0 });
  const shown = useRef<NativeImage[]>([]);
  const pos = useRef(0);

  const maxRows = opts.maxRows ?? Math.max(8, Math.floor((renderer?.height ?? 40) * 0.6));
  const { cols, rows } = info ? fitVideo(info, size.cols, maxRows) : { cols: size.cols, rows: Math.max(3, Math.round(size.cols / 3.5)) };

  /**
   * Decode size, read when playback starts (not at first render): the terminal
   * answers its capability queries a moment after startup, and a size computed
   * before that would be the low "blocks" one, upscaled and pixelated.
   */
  const geometry = () => {
    const caps = renderer?.capabilities;
    const sharp = imageMode() !== "blocks" && !!(caps?.sixel || caps?.kitty_graphics);
    const cellW = sharp && renderer?.resolution ? renderer.resolution.width / Math.max(1, renderer.width) : 1;
    const w = Math.max(2, Math.min(sharp ? (opts.maxPixels ?? 960) : cols, Math.round(cols * cellW)) & ~1);
    const h = Math.max(2, Math.round((w * info!.height) / info!.width) & ~1);
    return { w, h, fps: opts.fps ?? (sharp ? 15 : 20) };
  };

  const stop = () => {
    procs.current.gen++;
    procs.current.video?.kill();
    procs.current.audio?.kill();
    procs.current.video = procs.current.audio = undefined;
  };

  const start = (at: number, withSound = !muted) => {
    if (!info) return;
    stop();
    const gen = procs.current.gen;
    const from = Math.max(0, Math.min(at, Math.max(0, info.duration - 0.1)));
    pos.current = from;
    setPosition(from);
    setState("playing");
    const { w: pxW, h: pxH, fps } = geometry();
    const video = Bun.spawn(
      ["ffmpeg", "-loglevel", "error", "-ss", String(from), "-re", "-i", src, "-an", "-vf", `fps=${fps},scale=${pxW}:${pxH}:flags=lanczos`, "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1"],
      { stdout: "pipe", stderr: "ignore", stdin: "ignore" },
    );
    procs.current.video = video;
    if (withSound) {
      procs.current.audio = Bun.spawn(["ffplay", "-nodisp", "-autoexit", "-loglevel", "quiet", "-ss", String(from), src], {
        stdout: "ignore",
        stderr: "ignore",
        stdin: "ignore",
      });
    }
    const frameBytes = pxW * pxH * 4;
    (async () => {
      const reader = (video.stdout as ReadableStream<Uint8Array>).getReader();
      let buf = new Uint8Array(frameBytes);
      let filled = 0;
      let count = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done || gen !== procs.current.gen) break;
        let off = 0;
        while (off < value.length) {
          const n = Math.min(frameBytes - filled, value.length - off);
          buf.set(value.subarray(off, off + n), filled);
          filled += n;
          off += n;
          if (filled === frameBytes) {
            const img = NativeImage.fromRgba(buf, pxW, pxH);
            buf = new Uint8Array(frameBytes);
            filled = 0;
            count++;
            pos.current = from + count / fps;
            // Keep a few recent frames alive: the screen may lag behind the decoder (slow Sixel
            // encoding), and a frame must not be freed before it has been drawn.
            shown.current.push(img);
            while (shown.current.length > 12) shown.current.shift()!.dispose();
            setFrame(img);
            setPosition(pos.current);
          }
        }
      }
      if (gen === procs.current.gen) {
        if (opts.loop) start(0);
        else setState("ended");
      }
    })().catch(() => gen === procs.current.gen && setState("error"));
  };

  useEffect(() => {
    let alive = true;
    setState("loading");
    probeVideo(src).then(
      (i) => alive && setInfo(i),
      (e) => alive && (setError(String(e?.message ?? e)), setState("error")),
    );
    return () => {
      alive = false;
      stop();
      shown.current.forEach((i) => i.dispose());
      shown.current = [];
    };
  }, [src]);

  useEffect(() => {
    if (!info) return;
    if (opts.autoplay === false) return setState("paused");
    // Start now if the terminal has already said what it can draw; otherwise give it up to a second.
    if (renderer?.capabilities) return void start(pos.current);
    let tries = 0;
    const id = setInterval(() => {
      if (renderer?.capabilities || ++tries > 20) {
        clearInterval(id);
        start(pos.current);
      }
    }, 50);
    return () => clearInterval(id);
  }, [info, cols]);

  return {
    info,
    error,
    frame,
    state,
    position,
    rows,
    cols,
    muted,
    play: () => (state === "ended" ? start(0) : start(pos.current)),
    pause: () => {
      stop();
      setState("paused");
    },
    seek: (delta: number) => start(pos.current + delta, !muted),
    toggleMute: () => {
      const next = !muted;
      setMuted(next);
      if (state === "playing") start(pos.current, !next);
    },
  };
}

export interface VideoPlayerProps extends VideoOptions {
  src: string;
  title?: string;
  /** Width in cells. */
  width: number;
}

/** Plays video files and direct video URLs. */
export function VideoPlayer(props: VideoPlayerProps) {
  return <FilePlayer {...props} />;
}

function FilePlayer({ src, title, width, ...opts }: VideoPlayerProps) {
  const t = useTheme();
  const v = useVideo(src, { cols: width }, opts);
  const playing = v.state === "playing";
  const { ref, focused, focus } = useFocusable({
    kind: "group",
    disabled: v.state === "error" || v.state === "loading",
    onActivate: () => (playing ? v.pause() : v.play()),
    onKey: (k) => {
      if (k.name === "left") return v.seek(-5), true;
      if (k.name === "right") return v.seek(5), true;
      if (k.name === "m") return v.toggleMute(), true;
      return false;
    },
  });
  const duration = v.info?.duration ?? 0;
  const barW = Math.max(10, width - 24);
  const done = duration ? Math.min(barW, Math.round((v.position / duration) * barW)) : 0;

  return (
    <box ref={ref} flexDirection="column" width={width} flexShrink={0} onMouseDown={() => (focus(), playing ? v.pause() : v.play())}>
      {title ? (
        <text fg={t.text}>
          <b>{title}</b>
        </text>
      ) : null}
      <box width={width} height={v.rows} backgroundColor="#000000" justifyContent="center" alignItems="center">
        {v.frame ? (
          <image source={v.frame} fit="fit" protocol={imageMode()} width={v.cols} height={v.rows} />
        ) : (
          <text fg={t.faint}>{v.state === "error" ? `▣ cannot play: ${v.error ?? "unknown error"}` : "◌ loading video…"}</text>
        )}
      </box>
      <text>
        <span fg={focused ? t.accent : t.text}>{playing ? " ❚❚ " : " ▶  "}</span>
        <span fg={t.accent}>{"━".repeat(done)}</span>
        <span fg={focused ? t.accent : t.text}>{"●"}</span>
        <span fg={t.border}>{"─".repeat(Math.max(0, barW - done))}</span>
        <span fg={t.muted}>{`  ${formatTime(v.position)} / ${formatTime(duration)}`}</span>
        <span fg={t.faint}>{v.muted ? "  🔇" : "  🔊"}</span>
      </text>
      {focused ? <text fg={t.faint}>{"  space play/pause · ←→ 5 s · m sound"}</text> : null}
    </box>
  );
}
