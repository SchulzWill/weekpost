import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { afterApproval, FFMPEG_FIX, ffmpegBin, ffmpegStatus } from "./ffmpeg.ts";

const dir = () => mkdtempSync(join(tmpdir(), "weekpost-ffmpeg-"));

describe("ffmpegStatus", () => {
  it("finds the installed binary", () => {
    const s = ffmpegStatus();
    expect(s.ok).toBe(true);
    expect(ffmpegBin(s)).toMatch(/ffmpeg(\.exe)?$/);
  });

  it("explains a binary that was never downloaded and how to get it", () => {
    const s = ffmpegStatus(() => join(dir(), "ffmpeg"));
    expect(s).toMatchObject({ ok: false, fix: FFMPEG_FIX });
    expect(() => ffmpegBin(s)).toThrow(`ffmpeg is missing, and Reels need it: npm did not run the ffmpeg-static install script, which downloads ffmpeg (npm 12 skips dependency install scripts unless package.json approves them). Fix: ${FFMPEG_FIX}`);
  });

  it.skipIf(process.platform === "win32")("treats a file that is not executable as missing", () => {
    const f = join(dir(), "ffmpeg");
    writeFileSync(f, "");
    chmodSync(f, 0o644);
    expect(ffmpegStatus(() => f).ok).toBe(false);
    chmodSync(f, 0o755);
    expect(ffmpegStatus(() => f)).toEqual({ ok: true, path: f });
  });

  it("names the other causes with their own fix", () => {
    expect(ffmpegStatus(() => null)).toMatchObject({ ok: false, fix: "install ffmpeg yourself and set FFMPEG_BIN to its path" });
    expect(ffmpegStatus(() => { throw new Error("Cannot find module"); })).toMatchObject({ ok: false, detail: "the ffmpeg-static package is not installed", fix: "npm install" });
  });

  it("after the approval, only the rebuild is left", () => {
    const s = ffmpegStatus(() => join(dir(), "ffmpeg"));
    if (s.ok) throw new Error("expected missing");
    expect(afterApproval(s).fix).toBe("npm rebuild ffmpeg-static");
    expect(afterApproval({ ok: false, detail: "x", fix: "npm install" }).fix).toBe("npm install");
  });
});
