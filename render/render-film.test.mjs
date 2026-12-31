import test from "node:test";
import assert from "node:assert/strict";

test("a plain card has a slow light moving behind its words, a different one for each card", async () => {
  const { livingCard } = await import("./render-film.mjs");
  const a = livingCard("S012", 1920, 1080, 30);
  const b = livingCard("S013", 1920, 1080, 30);
  assert.equal(a.input[3].startsWith("gradients=s=192x108:r=30:"), true, "drawn small, so it costs about what the flat card did");
  assert.notEqual(a.input[3], b.input[3], "two cards in a row do not share one pattern");
  assert.deepEqual(livingCard("S012", 1920, 1080, 30), a, "the same card draws the same way every render");
  assert.ok(a.filters.includes("scale=1920:1080:flags=bicubic"), "blown up to the film's size");
});

const hasFfmpeg = (await import("node:child_process")).spawnSync("ffmpeg", ["-version"]).status === 0;

/** A local server for one clip; `length` is the Content-Length it claims. @param {Buffer} body @param {number} [length] */
async function clipServer(body, length = body.length) {
  const { createServer } = await import("node:http");
  const server = createServer((req, res) => {
    const range = /bytes=(\d+)-(\d*)/.exec(String(req.headers.range ?? ""));
    if (range && length === body.length) {
      const a = Number(range[1]), b = range[2] ? Number(range[2]) : body.length - 1;
      res.writeHead(206, { "content-type": "video/mp4", "content-length": b - a + 1, "content-range": `bytes ${a}-${b}/${body.length}`, "accept-ranges": "bytes" });
      res.end(body.subarray(a, b + 1));
      return;
    }
    res.writeHead(200, { "content-type": "video/mp4", "content-length": length, "accept-ranges": length === body.length ? "bytes" : "none" });
    if (req.method === "HEAD") { res.end(); return; }
    res.end(body.subarray(0, Math.min(length, body.length)));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(undefined)));
  return { server, base: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}` };
}

test("a clip over the size limit is fetched only as far as the limit, and every in-point inside it still plays as planned (Key Bridge 52627899324)", { skip: !hasFfmpeg }, async () => {
  const { downloadClip, partialSeconds, partialCovers } = await import("./render-film.mjs");
  const { clipDuration } = await import("./clip-probe.mjs");
  const { mkdtempSync, readFileSync, existsSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { spawnSync } = await import("node:child_process");
  const dir = mkdtempSync(join(tmpdir(), "over-"));
  const src = join(dir, "src.mp4");
  // 20 s of a busy picture, a keyframe every second, the index at the front.
  const made = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=25:d=20", "-f", "lavfi", "-i", "sine=d=20", "-c:v", "libx264", "-g", "25", "-b:v", "400k", "-c:a", "aac", "-shortest", "-movflags", "+faststart", src]);
  assert.equal(made.status, 0, String(made.stderr));
  const body = readFileSync(src);
  const { server, base } = await clipServer(body);
  try {
    const maxBytes = Math.floor(body.length * 0.6);
    const file = await downloadClip(`${base}/key-bridge.mp4`, join(dir, "cache"), { stallMs: 5000, totalMs: 30000, maxBytes });
    assert.ok(existsSync(file));
    assert.ok(statSync(file).size <= maxBytes, "within the same size guard");
    const seconds = partialSeconds(file);
    assert.ok(seconds !== null && seconds > 3 && seconds < 20, `kept ${seconds} s of 20`);
    const real = await clipDuration({ file });
    assert.ok(Math.abs(Number(real) - Number(seconds)) < 1.5, "the marker says what is really on disk");
    // The file starts at the clip's own 0 s: a shot at 2 s plays from 2 s; one at 18 s is past the part and goes to the next picture.
    assert.equal(partialCovers(file, 2, 1), true);
    assert.equal(partialCovers(file, 18, 1), false);
    assert.equal(partialCovers(join(dir, "whole.mp4"), 500, 5), true, "a whole download has no marker and is never refused");
    // A shot past the part fetches its own seconds from the address, frame-true: the window's frame at its in-point is the clip's own
    // frame at 15.4 s (a stream copy would start on the keyframe before it and show another moment).
    const { clipWindow, partialSource } = await import("./render-film.mjs");
    assert.equal(partialSource(file), `${base}/key-bridge.mp4`);
    const w = await clipWindow(partialSource(file), join(dir, "win", "key-bridge"), 15.4, 2);
    assert.equal(w.at, 2);
    assert.ok(Number(await clipDuration({ file: w.file })) >= 4, "the shot's seconds and the room before them");
    const gray = (/** @type {string} */ f, /** @type {number} */ at) => spawnSync("ffmpeg", ["-v", "error", "-ss", String(at), "-i", f, "-frames:v", "1", "-vf", "scale=64:36,format=gray", "-f", "rawvideo", "-"]).stdout;
    const diff = (/** @type {Buffer} */ a, /** @type {Buffer} */ b) => a.reduce((n, x, k) => n + Math.abs(x - b[k]), 0) / a.length;
    const same = diff(gray(src, 15.4), gray(w.file, w.at));
    const other = diff(gray(src, 14.4), gray(w.file, w.at));
    assert.ok(same < 6 && same < other / 2, `the window shows the asked moment (difference ${same.toFixed(1)} against ${other.toFixed(1)} a second off)`);
    assert.deepEqual(await clipWindow(partialSource(file), join(dir, "win", "key-bridge"), 15.4, 2), w, "cached");
    await assert.rejects(clipWindow(partialSource(file), join(dir, "win", "key-bridge"), 19, 5), /the clip ends/);
    // Cached: asked again, nothing is fetched again.
    assert.equal(await downloadClip(`${base}/key-bridge.mp4`, join(dir, "cache"), { stallMs: 5000, totalMs: 30000, maxBytes }), file);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("an over-limit clip whose first part cannot be read fails the download (the next picture takes the shot), never a broken file", async () => {
  const { downloadClip, partialSeconds } = await import("./render-film.mjs");
  const { mkdtempSync, existsSync, readdirSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const dir = mkdtempSync(join(tmpdir(), "over-bad-"));
  const { server, base } = await clipServer(Buffer.alloc(4096, 7), 900e6);
  try {
    // A fake ffmpeg that is not there: the partial fetch fails, the download says why, and nothing is left in the cache.
    await assert.rejects(downloadClip(`${base}/huge.mp4`, join(dir, "cache"), { stallMs: 2000, totalMs: 10000, ffmpeg: join(dir, "no-ffmpeg") }), /over the 400 MB limit; its first part could not be fetched either/);
    const cache = join(dir, "cache");
    assert.deepEqual(existsSync(cache) ? readdirSync(cache) : [], []);
    assert.equal(partialSeconds(join(cache, "x.mp4")), null);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("the plan hands on a partly fetched clip with its marker", async () => {
  const { savePlanDownloads, usePlanDownloads } = await import("./plan-clips.mjs");
  const { clipFileName } = await import("./render-film.mjs");
  const { mkdtempSync, mkdirSync, writeFileSync, readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const dir = mkdtempSync(join(tmpdir(), "plan-partial-"));
  const cache = join(dir, "cache");
  mkdirSync(cache);
  const url = "https://archive.org/download/x/huge.mp4";
  writeFileSync(join(cache, clipFileName(url)), "clip");
  writeFileSync(join(cache, `${clipFileName(url)}.partial`), JSON.stringify({ seconds: 240 }));
  const out = join(dir, "plan");
  assert.equal(savePlanDownloads({ video: [{ url }] }, cache, out, clipFileName).files, 1);
  const other = join(dir, "part");
  usePlanDownloads(out, other);
  assert.equal(JSON.parse(readFileSync(join(other, `${clipFileName(url)}.partial`), "utf8")).seconds, 240);
});
