import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { indexSet, measureFile, reportText } from "./commissioned-index.mjs";

const dir = mkdtempSync(join(tmpdir(), "ordered-"));
const ff = (name, ...a) => { const out = join(dir, name); execFileSync("ffmpeg", ["-v", "error", "-y", ...a, out]); return out; };
const clip = (name, src) => ff(name, "-f", "lavfi", "-i", src, "-t", "10", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p");

test("a moving clip passes; a frozen and a black one are measured as such", async () => {
  const moving = await measureFile(clip("m.mp4", "testsrc2=s=1280x720:r=15:d=10"), true);
  assert.ok(Math.abs(moving.seconds - 10) < 0.2 && moving.frozen === 0 && moving.black === 0, JSON.stringify(moving));
  assert.ok((await measureFile(clip("f.mp4", "color=c=gray:s=1280x720:r=15:d=10"), true)).frozen >= 9);
  assert.ok((await measureFile(clip("b.mp4", "color=c=black:s=1280x720:r=15:d=10"), true)).black >= 9);
});

test("files are matched to their set's scenes, bad ones left out and listed", async () => {
  const good = ff("g.jpg", "-f", "lavfi", "-i", "testsrc2=s=1920x1080", "-frames:v", "1");
  const small = ff("s.jpg", "-f", "lavfi", "-i", "testsrc2=s=640x360", "-frames:v", "1");
  const empty = join(dir, "e.jpg"); writeFileSync(empty, "");
  const scenes = { films: [{ id: "TOWN", images: [{ id: "I1", line: "the old canal", scene: "1840s. a canal" }, { id: "I2", line: "a mule pulled", scene: "a mule" }], clips: [] }] };
  const files = [["good", good], ["twin", good], ["small", small], ["empty", empty], ["gone", null]].map(([id, file]) => ({ id, name: `${id}.jpg`, file, video: false }));
  const looks = async (items) => ({ sim: Object.fromEntries(items.map((i) => [i.id, [0.3, 0.1]])), images: Object.fromEntries(items.map((i) => [i.id, { phash: "00ff00ff00ff00ff" }])) });
  const r = await indexSet("1A-IMAGES-TOWN", files, scenes, { work: join(dir, "work"), looks, look: async (q) => (q.startsWith("Is there") ? "No, map" : "Yes, canal") });
  assert.deepEqual(r.scenes.I1.map((f) => f.id), ["good"]);
  assert.deepEqual(r.missing, ["I2"]);
  assert.deepEqual(r.left.map((x) => [x.name, x.why]).sort(), [["empty.jpg", "empty"], ["gone.jpg", "empty"], ["small.jpg", "small"], ["twin.jpg", "twin"]]);
  const text = reportText({ "1A-IMAGES-TOWN": r, "1B-CLIPS-TOWN": { private: true } });
  assert.match(text, /1 of 5 files can be used/);
  assert.match(text, /৫টা|5টা/);
  assert.ok(!text.includes("ordered."));
});
