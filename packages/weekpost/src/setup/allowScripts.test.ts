import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ffmpegApproval, readPackageJson, withFfmpegApproved } from "./allowScripts.ts";

describe("ffmpegApproval", () => {
  it("counts only a name-only entry", () => {
    expect(ffmpegApproval({ allowScripts: { "ffmpeg-static": true } })).toBe("approved");
    expect(ffmpegApproval({ allowScripts: { "ffmpeg-static": false } })).toBe("denied");
    // A pinned entry stops matching when a weekpost update moves ffmpeg-static.
    expect(ffmpegApproval({ allowScripts: { "ffmpeg-static@5.3.0": true } })).toBe("missing");
    expect(ffmpegApproval({})).toBe("missing");
    expect(ffmpegApproval({ allowScripts: [] })).toBe("missing");
    expect(ffmpegApproval(null)).toBe("missing");
  });
});

describe("withFfmpegApproved", () => {
  it("adds the entry and keeps the others, the indentation and the final newline", () => {
    expect(withFfmpegApproved('{\n\t"name": "x"\n}\n')).toBe('{\n\t"name": "x",\n\t"allowScripts": {\n\t\t"ffmpeg-static": true\n\t}\n}\n');
    expect(withFfmpegApproved('{"allowScripts":{"esbuild":false}}')).toBe('{\n  "allowScripts": {\n    "esbuild": false,\n    "ffmpeg-static": true\n  }\n}');
    expect(withFfmpegApproved('{\r\n  "name": "x"\r\n}\r\n')).toBe('{\r\n  "name": "x",\r\n  "allowScripts": {\r\n    "ffmpeg-static": true\r\n  }\r\n}\r\n');
  });

  it("refuses what is not a JSON object", () => {
    expect(() => withFfmpegApproved("[]")).toThrow();
    expect(() => withFfmpegApproved("{")).toThrow();
  });
});

describe("readPackageJson", () => {
  it("reads the state of the project's package.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "weekpost-pkg-"));
    expect(readPackageJson(dir)).toEqual({ state: "absent" });
    writeFileSync(join(dir, "package.json"), "{ nope");
    expect(readPackageJson(dir)).toEqual({ state: "invalid" });
    writeFileSync(join(dir, "package.json"), '{"allowScripts":{"ffmpeg-static":true}}');
    expect(readPackageJson(dir)).toMatchObject({ state: "approved" });
  });
});
