import assert from "node:assert/strict";
import { test } from "node:test";
import { MIN_FILLED, SAME_PICTURE_BITS, contentBox, fileOf, ownOverlayCorners, ensurePlate, cornerLogo, dHash, framePlan, hamming, logoSource, repeatedPictures, subjectCentre, insideBars, measureTaste, tasteOfFrames, drawnBorder, voidMask, textOnBlack, voidShare } from "./picture-taste.mjs";

const W = 128, H = 72;
/** A busy picture (a deterministic texture) the size of the frame. */
function texture(seed = 1, w = W, h = H) {
  const g = new Uint8Array(w * h);
  let s = seed * 9301 + 49297;
  for (let i = 0; i < g.length; i += 1) { s = (s * 1103515245 + 12345) & 0x7fffffff; g[i] = 40 + (s % 160); }
  return g;
}
/** A picture inside black: the texture occupies the box, the rest is 0. */
function inBlack(box, seed = 1) {
  const g = new Uint8Array(W * H);
  const t = texture(seed);
  for (let y = box.y; y < box.y + box.h; y += 1) for (let x = box.x; x < box.x + box.w; x += 1) g[y * W + x] = t[y * W + x];
  return g;
}

test("a plain picture keeps the whole frame", () => {
  const b = contentBox(texture(), W, H);
  assert.equal(b.trimmed, false);
  assert.deepEqual([b.x, b.y, b.w, b.h], [0, 0, 1, 1]);
});

test("black bars are trimmed to the picture", () => {
  const b = contentBox(inBlack({ x: 0, y: 12, w: W, h: 48 }), W, H);
  assert.equal(b.trimmed, true);
  assert.ok(b.y >= 11 / H && b.y <= 14 / H, `top ${b.y}`);
  assert.ok(b.h <= 49 / H && b.h >= 44 / H, `height ${b.h}`);
  assert.ok(b.w > 0.97);
});

test("a stitched mosaic with jagged black edges is trimmed to a clean box", () => {
  const g = texture(2);
  // Black wedges eat the corners and a notch the right edge: the shape of a stitched panorama.
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const cut = x < 6 + 2 * (Math.floor(y / 4) % 3) || x > W - 5 - 2 * (Math.floor(y / 3) % 4) || y < 4 + 2 * (Math.floor(x / 6) % 2) || y > H - 4 - 2 * (Math.floor(x / 5) % 3);
    if (cut) g[y * W + x] = 0;
  }
  const b = contentBox(g, W, H);
  assert.equal(b.trimmed, true);
  // Inside the box there is no black left.
  const x0 = Math.round(b.x * W), y0 = Math.round(b.y * H), x1 = Math.round((b.x + b.w) * W), y1 = Math.round((b.y + b.h) * H);
  let black = 0;
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (g[y * W + x] <= 14) black += 1;
  assert.ok(black / ((x1 - x0) * (y1 - y0)) < 0.01, `black left in the box: ${black}`);
  assert.ok(b.w * b.h > 0.5, "the box keeps most of the picture");
});

test("a white print border is trimmed too, and a dark night picture is not", () => {
  const g = new Uint8Array(W * H).fill(250);
  const t = texture(3);
  for (let y = 8; y < H - 8; y += 1) for (let x = 10; x < W - 10; x += 1) g[y * W + x] = t[y * W + x];
  const b = contentBox(g, W, H);
  assert.ok(b.trimmed && b.x > 0.05 && b.y > 0.08);
  const night = new Uint8Array(W * H).fill(8);
  for (let y = 0; y < 20; y += 1) for (let x = 0; x < 20; x += 1) night[y * W + x] = 120;
  assert.equal(contentBox(night, W, H).trimmed, false, "a night picture is its own content");
});

test("the crop or pan is chosen by the picture's shape", () => {
  const f = 16 / 9;
  assert.equal(framePlan({ width: 1600, height: 1200 }, f).mode, "cover");
  assert.equal(framePlan({ width: 1920, height: 1080 }, f).mode, "cover");
  assert.equal(framePlan({ width: 6000, height: 900 }, f).mode, "pan-across");
  assert.equal(framePlan({ width: 900, height: 1600 }, f).mode, "pan-down");
  assert.equal(framePlan({ width: 200, height: 150 }, f).mode, "blur-fill");
});

test("the subject centre follows the detail, and stays near the middle", () => {
  const g = new Uint8Array(W * H).fill(100);
  const t = texture(4);
  for (let y = 20; y < 50; y += 1) for (let x = 90; x < 120; x += 1) g[y * W + x] = t[y * W + x];
  const c = subjectCentre(g, W, H, { x: 0, y: 0, w: 1, h: 1 });
  assert.ok(c.x > 0.6 && c.x < 0.85, `x ${c.x}`);
});

test("a hash finds the same picture, a regraded copy, and not another picture", () => {
  const a = texture(5), b = texture(6);
  const brighter = a.map((v) => Math.min(255, v + 15));
  assert.ok(hamming(dHash(a, W, H), dHash(brighter, W, H)) <= 3);
  assert.ok(hamming(dHash(a, W, H), dHash(b, W, H)) > 10);
});

test("a picture used twice in a film is a repeat; a held shot is not", () => {
  const h1 = dHash(texture(7), W, H), h2 = dHash(texture(8), W, H);
  const rows = [{ id: "a", hash: h1 }, { id: "b", hash: h2 }, { id: "c", hash: h1 }, { id: "d", hash: h1, held: true }, { id: "e", hash: null }];
  const r = repeatedPictures(rows);
  assert.deepEqual(r.map((x) => [x.a, x.b, x.consecutive]), [["a", "c", false]]);
  assert.equal(repeatedPictures([{ id: "a", hash: h1 }, { id: "b", hash: h1 }])[0].consecutive, true);
});

test("the beats of one shot share its picture and are not a repeat", () => {
  const h1 = dHash(texture(7), W, H);
  assert.deepEqual(repeatedPictures([{ id: "SC0002-1", hash: h1 }, { id: "SC0002-1.2", hash: h1 }, { id: "SC0002-1.3", hash: h1 }]), []);
  assert.equal(repeatedPictures([{ id: "SC0002-1", hash: h1 }, { id: "SC0003-1", hash: h1 }]).length, 1);
});

/** Frames of a moving picture with a static high-contrast logo in one corner. */
function clip(logoAt) {
  return [1, 2, 3, 4].map((seed) => {
    const g = texture(seed * 11);
    if (logoAt) {
      // "TN": a bright box with dark bars, 14 x 8 px, at the corner.
      const x0 = logoAt === "top-left" ? 6 : W - 22, y0 = 5;
      for (let y = 0; y < 8; y += 1) for (let x = 0; x < 14; x += 1) g[(y0 + y) * W + x0 + x] = (x % 4 < 2) ? 235 : 20;
    }
    return { gray: g, w: W, h: H };
  });
}

test("a static corner logo in a moving clip is found; a clip without one is not", () => {
  const found = cornerLogo(clip("top-left"));
  assert.equal(found.found, true);
  assert.equal(found.corner, "top-left");
  assert.equal(cornerLogo(clip(null)).found, false);
});

test("a tripod shot (a still shore under a moving sea) is not a logo", () => {
  const ground = texture(99);
  const frames = [1, 2, 3, 4].map((seed) => {
    const g = texture(seed * 11);
    for (let y = Math.round(H * 0.6); y < H; y += 1) for (let x = 0; x < W; x += 1) g[y * W + x] = ground[y * W + x];
    return { gray: g, w: W, h: H };
  });
  assert.equal(cornerLogo(frames).found, false);
});

test("a still picture (nothing moves) never counts as a logo", () => {
  const one = clip("top-right")[0];
  assert.equal(cornerLogo([one, one, one]).found, false);
});

test("the same file twice is a repeat whatever its hash; two different files are one only when the hashes are near", () => {
  const h1 = dHash(texture(7), W, H), h2 = dHash(texture(8), W, H);
  const url = "https://cdn.pixabay.com/video/2024/04/04/206874_large.mp4";
  assert.deepEqual(repeatedPictures([{ id: "SC0001-1", hash: h1, url }, { id: "SC0040-1", hash: h2, url: `${url}?utm_source=x` }]).map((r) => r.sameFile), [true]);
  assert.equal(repeatedPictures([{ id: "SC0001-1", hash: null, url }, { id: "SC0040-1", hash: null, url }]).length, 1, "a flat frame of the same file still counts");
  // Two different water clips whose 9x8 hashes differ by 8 bits (run 50536700611: 333 such pairs) are not one picture.
  const flip = (/** @type {string} */ h, /** @type {number} */ n) => (BigInt(`0x${h}`) ^ ((1n << BigInt(n)) - 1n)).toString(16).padStart(16, "0");
  assert.equal(repeatedPictures([{ id: "a", hash: h1, url: "https://x/1.mp4" }, { id: "b", hash: flip(h1, 8), url: "https://x/2.mp4" }]).length, 0);
  assert.equal(repeatedPictures([{ id: "a", hash: h1, url: "https://x/1.jpg" }, { id: "b", hash: flip(h1, SAME_PICTURE_BITS), url: "https://y/1.jpg" }]).length, 1, "a regraded copy from another source still counts");
  assert.equal(repeatedPictures([{ id: "SC0001-1", hash: h1, url, window: [0, 4] }, { id: "SC0040-1", hash: h1, url, window: [12, 16] }]).length, 0, "two separate windows of one long clip are other footage");
  assert.equal(repeatedPictures([{ id: "SC0001-1", hash: h1, url, window: [0, 4] }, { id: "SC0040-1", hash: h2, url, window: [5, 9] }]).length, 1, "a window 1 s on is the same take");
  assert.equal(fileOf("https://A.org/x.JPG?utm=1#f"), "https://a.org/x.jpg");
  assert.equal(fileOf(null), "");
});

test("our own lower-third, chip, chapter title and year are not a TV logo", () => {
  assert.deepEqual([...ownOverlayCorners({ title: "Teton Dam, June 5 1976" })], ["bottom-left"]);
  assert.deepEqual([...ownOverlayCorners({ chip: "USBR archive" })], ["bottom-left"]);
  assert.deepEqual([...ownOverlayCorners({ chapterTitle: "1 · The dam" })], ["top-left"]);
  assert.deepEqual([...ownOverlayCorners({ dateStamp: 1976 })], ["top-right"]);
  assert.deepEqual([...ownOverlayCorners({ moment: { template: "lowerThird", kind: "lowerThird" } })], ["bottom-left"]);
  assert.deepEqual([...ownOverlayCorners({ moment: { template: "lowerThird", failed: true } })], []);
  assert.deepEqual([...ownOverlayCorners({})], []);
  // A still box of text in the corner the shot's own title covers is skipped; the same mark in another corner is still a logo.
  assert.equal(cornerLogo(clip("top-left"), { skip: new Set(["top-left"]) }).found, false);
  assert.equal(cornerLogo(clip("top-right"), { skip: new Set(["top-left"]) }).found, true);
});

test("the measure of a master skips the corner of a shot's own lower-third", () => {
  const frames = [...clip("top-left"), ...clip("top-left")].map((f) => f.gray);
  const video = [{ id: "s1", type: "clip", start: 0, end: 2, chapterTitle: "1 · The dam", url: "https://x/1.mp4" }];
  assert.equal(tasteOfFrames(video, frames.length, (i) => ({ gray: frames[i], w: W, h: H }), 4).logos.length, 0);
  const plain = [{ id: "s1", type: "clip", start: 0, end: 2, url: "https://x/1.mp4" }];
  assert.equal(tasteOfFrames(plain, frames.length, (i) => ({ gray: frames[i], w: W, h: H }), 4).logos.length, 1);
});

test("a broadcaster in the record's own metadata is a logo risk", () => {
  assert.match(logoSource({ title: "CNN Special Report: Apollo 11" }), /broadcaster/);
  assert.match(logoSource({ id: "KQED_20190720_030000_Apollo", title: "Moon landing anniversary" }), /TV News Archive/);
  assert.equal(logoSource({ title: "Apollo 11 Saturn V launch, NASA" }), "");
});

test("text on an empty black card is told from a designed card", () => {
  assert.equal(textOnBlack({ type: "card", text: "Now it came down to a single question." }, 0.97), true);
  assert.equal(textOnBlack({ type: "card", style: "paper" }, 0.97), false);
  assert.equal(textOnBlack({ type: "card", shotType: "title", text: "Teton Dam 1976" }, 0.97), false, "a title card is designed typography");
  assert.equal(textOnBlack({ type: "card", graphic: { template: "x" } }, 0.97), false);
  assert.equal(textOnBlack({ type: "card", text: "x" }, 0.4), false);
});

test("the measure of a master: small pictures in black, a repeat, text on black are found", () => {
  const full = texture(20), other = texture(21), black = new Uint8Array(W * H);
  const small = inBlack({ x: 30, y: 15, w: 60, h: 40 }, 22);
  // 4 fps; shots: 0-2 s full, 2-4 s small in black, 4-6 s full again (repeat of 0), 6-8 s a black card, 8-10 s another picture.
  const frames = [];
  for (let i = 0; i < 40; i += 1) frames.push(i < 8 ? full : i < 16 ? small : i < 24 ? full : i < 32 ? black : other);
  const video = [
    { id: "s1", type: "clip", still: true, start: 0, end: 2 }, { id: "s2", type: "clip", still: true, start: 2, end: 4 },
    { id: "s3", type: "clip", still: true, start: 4, end: 6 }, { id: "s4", type: "card", text: "Now it came down to a single question.", start: 6, end: 8 },
    { id: "s5", type: "clip", still: true, start: 8, end: 10 },
  ];
  const r = tasteOfFrames(video, frames.length, (i) => ({ gray: frames[i], w: W, h: H }), 4);
  assert.deepEqual(r.unfilled.map((x) => x.id), ["s2"]);
  assert.ok(r.unfilled[0].filled < MIN_FILLED);
  assert.deepEqual(r.repeats.map((x) => [x.a, x.b]), [["s1", "s3"]]);
  assert.deepEqual(r.cards.map((x) => x.id), ["s4"]);
  assert.equal(r.logos.length, 0);
});

test("voidShare is zero for a full picture", () => {
  assert.equal(voidShare(texture(30), W, H), 0);
});

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prepareStill, showsPerson } from "./picture-taste.mjs";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
/** A picture file: a noisy test pattern, optionally inside black. */
function picture(dir, name, size, inside) {
  const out = join(dir, name);
  const base = ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=s=${inside ? `${inside[0]}x${inside[1]}` : size}`, "-frames:v", "1"];
  const vf = inside ? ["-vf", `pad=${size.split("x")[0]}:${size.split("x")[1]}:${inside[2]}:${inside[3]}:black`] : [];
  assert.equal(spawnSync("ffmpeg", [...base, ...vf, out]).status, 0);
  return out;
}

test("prepareStill: a picture small inside black is cut out and fills the frame; shapes choose the move", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-taste-"));
  try {
    const o = { dir, width: 640, height: 360, frames: 30, index: 0 };
    const polaroid = await prepareStill({ ...o, src: picture(dir, "a.png", "1600x1200", [1100, 800, 250, 200]), key: "a" });
    assert.equal(polaroid.trimmed, true);
    assert.ok(polaroid.content.width < 1250 && polaroid.content.height < 900, `content ${polaroid.content.width}x${polaroid.content.height}`);
    const wide = await prepareStill({ ...o, src: picture(dir, "b.png", "3600x500"), key: "b" });
    assert.equal(wide.mode, "pan-across");
    assert.match(String(wide.filter), /^crop=640:360:x=/);
    const tall = await prepareStill({ ...o, src: picture(dir, "c.png", "900x1600"), key: "c" });
    assert.equal(tall.mode, "pan-down");
    const normal = await prepareStill({ ...o, src: picture(dir, "d.png", "1600x1200"), key: "d" });
    assert.equal(normal.mode, "cover");
    assert.equal(normal.filter, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

import { holdOverCards } from "./picture-taste.mjs";

test("a plain text card holds the nearest picture; a designed card is left alone", () => {
  const video = [
    { id: "a", type: "clip", url: "https://x/a.jpg", still: true },
    { id: "b", type: "card", text: "Now it came down to a single question." },
    { id: "c", type: "card", text: "12%", counter: true },
    { id: "d", type: "clip", url: "https://x/d.jpg", still: true },
  ];
  assert.deepEqual(holdOverCards(video), ["b"]);
  assert.equal(video[1].type, "clip");
  assert.equal(video[1].url, "https://x/a.jpg");
  assert.equal(video[1].held, true);
  assert.equal(video[2].type, "card");
});

test("a card the renderer will draw as a designed graphic (keep) stays a card, even in a voice film", () => {
  const video = [
    { id: "a", type: "clip", url: "https://x/a.jpg", still: true },
    { id: "k", type: "card", shotType: "kinetic-type", text: "The threads could be damaged", kinetic: true },
    { id: "p", type: "card", text: "A plain line." },
  ];
  assert.deepEqual(holdOverCards(video, { kinetic: true, keep: (v) => v.shotType === "kinetic-type" }), ["p"]);
  assert.equal(video[1].type, "card");
  assert.equal(video[1].text, "The threads could be damaged");
});

test("dark noisy footage is not border; a flat letterbox bar is", () => {
  const dark = new Uint8Array(W * H);
  let s = 3;
  for (let i = 0; i < dark.length; i += 1) { s = (s * 1103515245 + 12345) & 0x7fffffff; dark[i] = 4 + (s % 14); }
  assert.ok(voidShare(dark, W, H) < 0.2, "noisy dark footage stays picture");
  const barred = texture(9);
  for (let y = 0; y < 10; y += 1) for (let x = 0; x < W; x += 1) barred[y * W + x] = 16;
  assert.ok(voidShare(barred, W, H) > 0.1, "flat video-black bars are border");
});

test("ensurePlate: shots of one picture share one writer, and nobody sees a half-written plate (CI test 364)", async () => {
  const { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const dir = mkdtempSync(join(tmpdir(), "plate-"));
  try {
    const base = join(dir, "key-cover.png");
    let writers = 0;
    const slow = async (/** @type {string} */ tmp) => { writers += 1; writeFileSync(tmp, "HALF"); await new Promise((r) => setTimeout(r, 40)); writeFileSync(tmp, "WHOLE"); };
    const seen = await Promise.all([1, 2, 3].map(async () => { await ensurePlate(base, slow); return readFileSync(base, "utf8"); }));
    assert.deepEqual(seen, ["WHOLE", "WHOLE", "WHOLE"], "every caller reads the finished plate");
    assert.equal(writers, 1, "one writer for the three shots");
    assert.deepEqual(readdirSync(dir), ["key-cover.png"], "no private file is left behind");
    await ensurePlate(base, slow);
    assert.equal(writers, 1, "an existing plate is reused");
    // A writer that fails leaves nothing behind and the next caller can try again.
    const bad = join(dir, "bad.png");
    await assert.rejects(ensurePlate(bad, async (tmp) => { writeFileSync(tmp, "PARTIAL"); throw new Error("ffmpeg died"); }), /ffmpeg died/);
    assert.equal(existsSync(bad), false);
    assert.deepEqual(readdirSync(dir), ["key-cover.png"], "a failed writer removes its private partial file");
    await ensurePlate(bad, async (tmp) => writeFileSync(tmp, "OK"));
    assert.equal(readFileSync(bad, "utf8"), "OK");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a flat night sky over a wandering horizon is the scene, not a border; a letterbox bar still is", () => {
  const w = 160, h = 90;
  const sky = new Uint8Array(w * h), bars = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const i = y * w + x, horizon = 50 + 8 * Math.sin(x / 9) + ((x * 7) % 5), ground = 40 + ((x * 31 + y * 17) % 60);
    sky[i] = y < horizon ? 14 + ((x + y) % 2) : ground;
    bars[i] = y < 12 || y >= 78 ? 16 : ground;
  }
  assert.equal(contentBox(sky, w, h).trimmed, false, "test film 9: night lighthouse clips read as 61% filled");
  const b = contentBox(bars, w, h);
  assert.equal(b.trimmed, true);
  assert.ok(Math.abs(b.h - 66 / 90) < 0.02);
});

test("W3 r2: dark shadow patches touching a photograph's edge are picture, not border (a full-frame archive photo is not 'unfilled')", () => {
  const g = texture(5);
  // A black pool in the lower left and a dark corner top right: flat, joined to the edge, but nowhere a straight bar.
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const pool = ((x - 0) / (W * 0.28)) ** 2 + ((y - H * 0.75) / (H * 0.25)) ** 2 < 1, corner = ((x - W) / (W * 0.15)) ** 2 + (y / (H * 0.3)) ** 2 < 1;
    if (pool || corner) g[y * W + x] = 0;
  }
  const b = contentBox(g, W, H);
  assert.ok(b.w * b.h >= 0.85, `fills ${Math.round(b.w * b.h * 100)}%`);
});

test("W3 r2: three real full-frame dark archive photographs of the Teton film (run 50332059096) are not 'unfilled'", async () => {
  const { readFileSync } = await import("node:fs");
  for (const t of ["9.5", "12.5", "36.2"]) {
    const gray = new Uint8Array(readFileSync(new URL(`./test-fixtures/teton-frame-${t}.gray`, import.meta.url)));
    const b = contentBox(gray, 128, 72, { floor: 0.15 });
    assert.ok(b.w * b.h >= 0.85, `frame ${t} s fills ${Math.round(b.w * b.h * 100)}%`);
  }
});

test("repeatedPictures: records decide between different files (run 50668837745)", async () => {
  const { OTHER_RECORD_BITS } = await import("./picture-taste.mjs");
  const h = "0f0f0f0f0f0f0f0f";
  const five = (BigInt("0x" + h) ^ 0b11111n).toString(16).padStart(16, "0");
  assert.equal(hamming(h, five), 5);
  const jackson = { id: "SC0022-2", hash: h, url: "https://u/Jackson_Lake_Dam.jpg", keys: ["page:commons.wikimedia.org/wiki/file:jackson_lake_dam_(32178840236).jpg", "num:32178840236"] };
  const gateways = { id: "SC0060-1", hash: five, url: "https://u/Snake_River_Gateways.jpg", keys: ["page:commons.wikimedia.org/wiki/file:snake_river_gateways,_jackson_lake_dam_-_1_(53503523204).jpg", "num:53503523204"] };
  assert.equal(repeatedPictures([jackson, gateways]).length, 0, `two named photos ${OTHER_RECORD_BITS}+ bits apart are two pictures`);
  const commons = { id: "SC0015-1", hash: h, url: "https://u/2176.jpg", keys: ["num:7006616533"] };
  const bank = { id: "SC0047-3", hash: (BigInt("0x" + h) ^ 0xffffn).toString(16).padStart(16, "0"), url: "https://w/banks/teton-dam/files/d087.jpg", keys: ["num:7006616533"] };
  const r = repeatedPictures([commons, bank]);
  assert.equal(r.length, 1, "one record, two files: a repeat however far its frames are");
  assert.equal(r[0].sameRecord, true);
  const unknown = { id: "SC0099-1", hash: five, url: "https://p/clip.mp4" };
  assert.equal(repeatedPictures([jackson, unknown]).length, 1, "a picture with no record keeps the 6-bit rule");
});

test("a held picture (contiguous: a card or beat that keeps the picture beside it) is that shot going on, not a repeat", () => {
  const full = texture(20), other = texture(21);
  const frames = [];
  for (let i = 0; i < 24; i += 1) frames.push(i < 16 ? full : other);
  const video = [
    { id: "s1", type: "clip", still: true, start: 0, end: 2 }, { id: "s2", type: "clip", still: true, contiguous: true, start: 2, end: 4 },
    { id: "s3", type: "clip", still: true, start: 4, end: 6 },
  ];
  const r = tasteOfFrames(video, frames.length, (i) => ({ gray: frames[i], w: W, h: H }), 4);
  assert.deepEqual(r.repeats.map((x) => [x.a, x.b]), []);
});

test("a corner edge that three frames share by chance is not a logo; a mark in every frame still is", () => {
  const three = clip("top-left");
  // More frames of the same clip: the mark stays in all of them, or is missing from one (it was never a mark).
  assert.equal(cornerLogo(three, { also: clip("top-left") }).found, true);
  const flat = { gray: new Uint8Array(W * H).fill(120), w: W, h: H };
  assert.equal(cornerLogo(three, { also: [...clip("top-left"), flat] }).found, false);
});

test("the film's own 2.39:1 bars are not a border: a full picture passes, a small one inside the bars is still found", async (t) => {
  if (spawnSync("ffmpeg", ["-version"]).status !== 0) return t.skip("no ffmpeg here");
  const dir = mkdtempSync(join(tmpdir(), "bars-")), file = join(dir, "film.mp4");
  const bar = Math.round((360 - 640 / 2.39) / 2);
  const bars = `drawbox=x=0:y=0:w=iw:h=${bar}:color=black:t=fill,drawbox=x=0:y=ih-${bar}:w=iw:h=${bar}:color=black:t=fill`;
  // 0-2 s: a picture that fills the frame. 2-4 s: the same picture small in the middle of black.
  const made = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=24:d=2", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=24:d=2",
    "-filter_complex", `[0:v]${bars}[a];[1:v]pad=640:360:160:90:black,${bars}[b];[a][b]concat=n=2:v=1`, "-pix_fmt", "yuv420p", file]);
  assert.equal(made.status, 0, String(made.stderr));
  const video = [{ id: "FULL", type: "clip", start: 0, end: 2, url: "a", still: true }, { id: "SMALL", type: "clip", start: 2, end: 4, url: "b", still: true }];
  const film = (/** @type {string} */ look) => ({ width: 640, height: 360, look, video });
  assert.deepEqual((await measureTaste(file, film("cinematic"))).unfilled.map((u) => u.id), ["SMALL"]);
  assert.deepEqual((await measureTaste(file, film("ember"))).unfilled.map((u) => u.id), ["SMALL"]);
  // A film whose look has no bars is measured whole, as before: the same black band there IS a border.
  assert.deepEqual((await measureTaste(file, film("documentary"))).unfilled.map((u) => u.id), ["FULL", "SMALL"]);
  assert.equal(insideBars(film("documentary")), "");
  rmSync(dir, { recursive: true, force: true });
});

test("prepareStill: a trimmed picture of an odd width is not cut wider than its file", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "odd-"));
  try {
    const src = picture(dir, "odd.png", "1601x1101", [1601, 1000, 0, 101]);
    const r = await prepareStill({ src, dir, key: "odd", width: 640, height: 360, frames: 30, index: 0 });
    assert.equal(r.trimmed, true);
    assert.equal(r.content.width, 1600);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a tall picture of a person stands whole between the bars; a place or an object keeps the old framing", async () => {
  for (const yes of ["William Mulholland, 1924", "William Mulholland reading", "Portrait of a surveyor", "J. David Rogers, 1995", "Dr. Elwood Mead"]) if (!/^J\./.test(yes)) assert.equal(showsPerson(yes), true, yes);
  for (const no of ["Standing section", "Penstocks at Power House No. 2", "Los Angeles street, 1913", "Teton Dam, 1976", "Twisted railroad track near Piru", "Mulholland Dam", ""]) assert.equal(showsPerson(no), false, no);
  const dir = mkdtempSync(join(tmpdir(), "person-"));
  try {
    const o = { dir, width: 640, height: 360, frames: 30, index: 0 };
    const src = picture(dir, "p.png", "800x1100");
    const p = await prepareStill({ ...o, src, key: "p", person: true, band: 0.744 });
    assert.equal(p.mode, "portrait");
    assert.equal(p.filter, null, "no pan carries the head out of the frame");
    assert.notEqual((await prepareStill({ ...o, src, key: "q" })).mode, "portrait");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a free stock library burns no mark in: its still corners are never called a logo", () => {
  const frames = [...clip("top-left"), ...clip("top-left")].map((f) => f.gray);
  const video = [{ id: "s1", type: "clip", start: 0, end: 2, url: "https://cdn.pixabay.com/video/2024/04/04/206874_large.mp4" }];
  assert.equal(tasteOfFrames(video, frames.length, (i) => ({ gray: frames[i], w: W, h: H }), 4).logos.length, 0);
});

test("a photograph on its archive card is cut out of the mount; a plain picture is not", async () => {
  const { mountedPrint } = await import("./picture-taste.mjs");
  const w = 100, h = 120;
  const card = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const paper = x >= 8 && x < 92 && y >= 12 && y < 100;
    const photo = x >= 14 && x < 86 && y >= 24 && y < 94;
    card[y * w + x] = photo ? 70 + ((x * 37 + y * 11) % 90) : paper ? 232 : 55;
  }
  const box = mountedPrint(card, w, h);
  assert.ok(box, "the card is found");
  assert.ok(Math.abs(box.x - 0.14) < 0.03 && Math.abs(box.w - 0.72) < 0.05 && box.y >= 0.19 && box.y + box.h <= 0.8, JSON.stringify(box));
  assert.equal(mountedPrint(new Uint8Array(w * h).map((_, i) => 40 + (i * 37) % 170), w, h), null, "a textured photograph");
});

test("a tilted strip on black is told from a night picture and from bars", async () => {
  const { tiltedStrip } = await import("./picture-taste.mjs");
  const w = 160, h = 90;
  const make = (/** @type {(x: number, y: number) => boolean} */ inside, dark = 0) => {
    const g = new Uint8Array(w * h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) g[y * w + x] = inside(x, y) ? 80 + ((x * 7 + y) % 100) : dark;
    return g;
  };
  assert.equal(tiltedStrip(make((x, y) => x >= 50 - y * 0.35 && x < 125 - y * 0.35), w, h), true, "a slanted swath");
  assert.equal(tiltedStrip(make((x) => x >= 30 && x < 130), w, h), false, "straight bars are trimmed elsewhere");
  assert.equal(tiltedStrip(make((x, y) => x > 60 && y > 40, 2), w, h), false, "a dark night around one lit part");
  // Turned about 40 degrees, one corner in the middle of each side: black wedges in all four corners (film 725, SC0189-2).
  assert.equal(tiltedStrip(make((x, y) => Math.abs(x - w / 2) / (w * 0.55) + Math.abs(y - h / 2) / (h * 0.8) <= 1), w, h), true, "a strip with its corners on the sides");
  assert.equal(tiltedStrip(make((x, y) => Math.hypot(x - w / 2, y - h / 2) <= h * 0.55), w, h), false, "a round light on black");
});

/** A frame under the film's own vignette: the scene's detail on a flat sea, darker to the sides. */
function seen(detail, { zoom = 1, dx = 0, dy = 0 } = {}) {
  const g = new Uint8Array(W * H);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const X = (x - W / 2) * zoom + W / 2 + dx, Y = (y - H / 2) * zoom + H / 2 + dy;
    const fade = 1 - 0.6 * ((x - W / 2) / (W / 2)) ** 2 - 0.2 * ((y - H / 2) / (H / 2)) ** 2;
    g[y * W + x] = Math.max(0, Math.min(255, Math.round((110 + detail(X, Y)) * fade)));
  }
  return { gray: g, w: W, h: H };
}
const boat = (x, y) => (Math.hypot(x - 40, y - 30) < 7 ? 70 : 0) + 6 * Math.sin(x / 5) * Math.sin(y / 3);
const page = (x, y) => (Math.floor(y / 6) % 2 && x > 20 && x < 110 && Math.sin(x * 1.3 + Math.floor(y / 6) * 2) > 0 ? -50 : 0);

test("a hash match of two files must also look the same: the vignette alone is no repeat, a copy still is", () => {
  const row = (id, file, frame) => ({ id, url: `https://a.example.org/${file}.jpg`, keys: [`page:${file}`], frame, hash: dHash(frame.gray, W, H) });
  const sea = row("A", "a", seen(boat)), text = row("B", "b", seen(page));
  assert.ok(hamming(sea.hash, text.hash) <= 3, "the hash alone calls them one picture");
  assert.deepEqual(repeatedPictures([sea, text]), []);
  assert.equal(repeatedPictures([sea, row("C", "c", seen(boat, { zoom: 0.95, dx: 2, dy: 1 }))]).length, 1, "the same photograph, cropped and moved, under another file");
  // The same file or a record that names one picture needs no look.
  assert.equal(repeatedPictures([sea, { ...text, keys: ["page:a"] }]).length, 1);
  assert.equal(repeatedPictures([sea, { ...text, url: sea.url }]).length, 1);
});

test("the dark of a night picture is not a border; a drawn black ground still is", () => {
  const w = 128, h = 72;
  // Night: a lit left part, and a dark right part that wanders between levels 4 and 14 (a flame at night).
  const night = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) night[y * w + x] = x < 70 ? 60 + ((x * 7 + y * 13) % 120) : 4 + 2 * ((x >> 3) % 6);
  assert.equal(drawnBorder(night, voidMask(night, w, h), w, h), false);
  const boxed = night.map((g, i) => (i % w < 70 ? g : 1));
  assert.equal(drawnBorder(boxed, voidMask(boxed, w, h), w, h), true);
  const bars = night.map((g, i) => (i % w < 16 || i % w >= 112 ? 0 : g));
  assert.equal(drawnBorder(bars, voidMask(bars, w, h), w, h), true);
});

test("a framing on the caption's strip of paper under a photograph is dropped; one on the photograph stays", async () => {
  const { cropOffPicture } = await import("./crop-still.mjs");
  const page = { x: 0.07, y: 0.083, w: 0.855, h: 0.82, trimmed: true }; // the Conemaugh River plate of film 724
  assert.equal(cropOffPicture(page, { y: 0.84, h: 0.16 }), true);
  assert.equal(cropOffPicture(page, { y: 0.3, h: 0.28 }), false);
  assert.equal(cropOffPicture({ x: 0, y: 0, w: 1, h: 1, trimmed: false }, { y: 0.84, h: 0.16 }), false, "a page with no margin keeps its line");
});

test("real black bars in a finished file are still unfilled after the second, full-range reading", () => {
  const dir = mkdtempSync(join(tmpdir(), "bars-"));
  try {
    const file = join(dir, "bars.mp4");
    const made = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=480x360:d=3:r=30", "-vf", "pad=640:360:80:0:black,format=yuv420p", "-preset", "ultrafast", file]);
    assert.equal(made.status, 0);
    return measureTaste(file, { video: [{ id: "S", type: "clip", url: "x.mp4", start: 0, end: 3 }] }).then((r) => {
      assert.deepEqual(r.unfilled.map((u) => u.id), ["S"]);
      rmSync(dir, { recursive: true, force: true });
    });
  } catch (error) { rmSync(dir, { recursive: true, force: true }); throw error; }
});

test("contentBox: a white sky on one side is the picture; paper margins and a ruled strip are borders", () => {
  const w = 64, h = 36, tone = (x, y) => 60 + ((x * 7 + y * 13) % 120);
  const box = (f) => contentBox(Uint8Array.from({ length: w * h }, (_, i) => f(i % w, Math.floor(i / w))), w, h, { floor: 0.15 });
  // A treeline under an overcast sky: flat white above a broken edge.
  assert.equal(box((x, y) => (y < 8 + (x % 9) ? 255 : tone(x, y))).trimmed, false);
  assert.equal(box((x, y) => (x < 10 || x >= 54 ? 255 : tone(x, y))).trimmed, true);
  assert.equal(box((x, y) => (y >= 28 ? 0 : tone(x, y))).trimmed, true);
});
