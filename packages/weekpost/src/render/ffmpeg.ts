// Where the ffmpeg binary that renders Reels is, and what to do when it is not there. ffmpeg-static only says where
// the binary should be; the binary itself is downloaded by its install script, which npm skips unless the project's
// package.json approves it (npm 12 skips dependency install scripts by default; `--ignore-scripts` always does).
import { accessSync, constants, statSync } from "node:fs";
import { createRequire } from "node:module";

/** Approves the download script in package.json, then runs it. Works with any npm from 7.20 on (where `npm pkg` appeared), and overrides a denial. */
export const FFMPEG_FIX = "npm pkg set allowScripts.ffmpeg-static=true --json && npm rebuild ffmpeg-static";

export type FfmpegStatus = { ok: true; path: string } | { ok: false; detail: string; fix: string };

/** What `require("ffmpeg-static")` returns: the binary's path, or null on a platform it has no build for. */
const resolveFfmpegStatic = (): string | null => createRequire(import.meta.url)("ffmpeg-static") as string | null;

/** Read-only: is the ffmpeg binary there and executable? */
export function ffmpegStatus(resolvePath: () => string | null = resolveFfmpegStatic): FfmpegStatus {
  let path: string | null;
  try {
    path = resolvePath();
  } catch {
    return { ok: false, detail: "the ffmpeg-static package is not installed", fix: "npm install" };
  }
  if (!path) {
    return { ok: false, detail: `ffmpeg-static has no ffmpeg build for ${process.platform}-${process.arch}`, fix: "install ffmpeg yourself and set FFMPEG_BIN to its path" };
  }
  try {
    if (!statSync(path).isFile()) throw new Error("not a file");
    accessSync(path, constants.X_OK);
  } catch {
    return {
      ok: false,
      detail: "npm did not run the ffmpeg-static install script, which downloads ffmpeg (npm 12 skips dependency install scripts unless package.json approves them)",
      fix: FFMPEG_FIX,
    };
  }
  return { ok: true, path };
}

/** The one message for a missing ffmpeg, at render time and in `doctor`. */
export const ffmpegMissing = (s: Extract<FfmpegStatus, { ok: false }>) => `ffmpeg is missing, and Reels need it: ${s.detail}. Fix: ${s.fix}`;

/** Once package.json approves the script, running it again is all that is left. */
export const afterApproval = (s: Extract<FfmpegStatus, { ok: false }>) => (s.fix === FFMPEG_FIX ? { ...s, fix: "npm rebuild ffmpeg-static" } : s);

/** The binary's path, or an error that says how to get it. */
export function ffmpegBin(status: FfmpegStatus = ffmpegStatus()): string {
  if (!status.ok) throw new Error(ffmpegMissing(status));
  return status.path;
}
