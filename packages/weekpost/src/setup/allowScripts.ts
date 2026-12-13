// The project's package.json must approve the ffmpeg-static install script (`"allowScripts": {"ffmpeg-static": true}`):
// npm 12 runs no dependency install script that package.json does not approve, and that script is what downloads
// ffmpeg. The entry is name-only, so it keeps working when a weekpost update moves ffmpeg-static to a new version
// (`npm install-scripts approve` writes a pinned `ffmpeg-static@5.3.0` by default, which stops matching then).
// esbuild (through tsx) and fsevents also have install scripts, but work without them, so they need no entry.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const FFMPEG_PKG = "ffmpeg-static";

/** approved: the name-only entry is true. denied: it is false (your choice; weekpost never changes it). missing: anything else. */
export type Approval = "approved" | "denied" | "missing";

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

export function ffmpegApproval(pkg: unknown): Approval {
  const allow = isObject(pkg) ? pkg.allowScripts : undefined;
  if (!isObject(allow)) return "missing";
  if (allow[FFMPEG_PKG] === true) return "approved";
  if (allow[FFMPEG_PKG] === false) return "denied";
  return "missing";
}

/** package.json with the approval added, keeping its indentation and final newline. Throws when the text is not a JSON object. */
export function withFfmpegApproved(text: string): string {
  const pkg = JSON.parse(text) as unknown;
  if (!isObject(pkg)) throw new Error("package.json is not a JSON object");
  const allow = isObject(pkg.allowScripts) ? pkg.allowScripts : {};
  pkg.allowScripts = { ...allow, [FFMPEG_PKG]: true };
  const indent = /^[ \t]+(?=")/m.exec(text)?.[0] ?? "  ";
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const out = JSON.stringify(pkg, null, indent).replace(/\n/g, eol);
  return /\r?\n$/.test(text) ? out + eol : out;
}

export type PackageJsonState = { state: "approved" | "denied" | "missing"; text: string } | { state: "absent" } | { state: "invalid" };

/** Reads `<projectRoot>/package.json` and says whether it approves the ffmpeg-static install script. */
export function readPackageJson(projectRoot: string): PackageJsonState {
  let text: string;
  try {
    text = readFileSync(join(projectRoot, "package.json"), "utf8");
  } catch {
    return { state: "absent" };
  }
  try {
    const pkg = JSON.parse(text) as unknown;
    if (!isObject(pkg)) return { state: "invalid" };
    return { state: ffmpegApproval(pkg), text };
  } catch {
    return { state: "invalid" };
  }
}

/** The line that says what was added to package.json (init and upgrade). */
export const APPROVAL_NOTE = `"allowScripts": {"${FFMPEG_PKG}": true} to package.json, so npm runs the script that downloads ffmpeg for Reels (npm 12 skips dependency install scripts that package.json does not approve). Commit it`;
