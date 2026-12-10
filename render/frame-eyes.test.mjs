import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eyeFrames } from "./frame-eyes.mjs";

const timeline = { captions: [{ start: 0, end: 100, text: "The walkway collapsed onto the crowded lobby floor." }] };
const frames = Array.from({ length: 10 }, (_, i) => ({ t: i * 2 + 0.5, diff: 0.05 }));

test("the eyes' answers become match scores and captions, are cached, and are not asked twice", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eyes-"));
  const cacheFile = join(dir, "eyes.json");
  let calls = 0;
  const look = async () => { calls += 1; return calls % 2 ? '{"fits":"yes","saw":"a steel walkway"}' : '{"fits":"no","saw":"a beach"}'; };
  const run = () => eyeFrames({ frames, timeline, key: "film-1", cacheFile, max: 10, frame: async () => "data:image/jpeg;base64,AA", look });
  const a = await run();
  assert.equal(a.asked, 10);
  assert.deepEqual(a.frames.map((f) => f.match).slice(0, 2), [1, 0]);
  assert.equal(a.frames[0].saw, "a steel walkway");
  const b = await run();
  assert.equal(b.asked, 0);
  assert.equal(b.cached, 10);
  assert.equal(calls, 10, "the second round asked nobody");
  assert.ok(existsSync(cacheFile));
});

test("an unreadable frame carries no match and never throws", async () => {
  const a = await eyeFrames({ frames, timeline, key: "k", frame: async () => null, look: async () => "" });
  assert.equal(a.unread, 10);
  assert.ok(a.frames.every((f) => f.match === undefined));
  const b = await eyeFrames({ frames, timeline, key: "k", frame: async () => "x", look: async () => "not json" });
  assert.equal(b.unread, 10);
});
