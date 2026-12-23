import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { WHITE, measureCast, whiteFilter } from "../../render/white-balance.mjs";

const away = (/** @type {any} */ c) => Math.hypot(c.rg - WHITE.rg, c.bg - WHITE.bg);
let ffmpeg = true;
try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); } catch { ffmpeg = false; }

test("a picture near the house white, or one nobody measured, is left alone", () => {
  assert.equal(whiteFilter(null), "");
  assert.equal(whiteFilter({ rg: 0.1, bg: -0.15 }), "");
});

test("a strong cast comes back within the critic's limit and natural warmth is kept", { skip: !ffmpeg }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "white-"));
  for (const [name, colour] of [["orange", "0xb07850"], ["blue", "0x507090"], ["steel", "0xc05028"]]) {
    const file = join(dir, `${name}.png`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=${colour}:s=320x180,noise=alls=10`, "-frames:v", "1", file]);
    const before = /** @type {any} */ (await measureCast({ file, still: true }));
    const after = /** @type {any} */ (await measureCast({ file, still: true, before: whiteFilter(before) }));
    assert.ok(away(before) > 0.35, `${name} starts with a cast`);
    assert.ok(away(after) < 0.35, `${name}: ${away(before).toFixed(2)} -> ${away(after).toFixed(2)}`);
    assert.ok(away(after) > 0.05, "not washed to grey");
  }
});
