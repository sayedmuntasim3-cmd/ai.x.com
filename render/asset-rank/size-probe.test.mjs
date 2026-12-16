import { test } from "node:test";
import assert from "node:assert/strict";
import { fillSizes, needsProbe, pictureSize } from "./size-probe.mjs";

/** A minimal JPEG head: SOI, an APP0 segment, then SOF0 with height and width. */
function jpegHead(w, h) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, ...Buffer.from("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const sof = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.alloc(32)]);
}
function pngHead(w, h) {
  const b = Buffer.alloc(32);
  b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(0x0d0a1a0a, 4); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "ascii"); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
  return b;
}

test("pictureSize reads JPEG and PNG heads; anything else is null", () => {
  assert.deepEqual(pictureSize(jpegHead(4000, 3000)), { width: 4000, height: 3000 });
  assert.deepEqual(pictureSize(pngHead(2400, 1600)), { width: 2400, height: 1600 });
  assert.equal(pictureSize(Buffer.from("<html>not a picture</html>")), null);
});

test("needsProbe: only stills with no stated size, an https file and a licence not refused", () => {
  assert.equal(needsProbe({ mediaType: "image", mediaUrl: "https://x/a.jpg", width: null }), true);
  assert.equal(needsProbe({ mediaType: "image", mediaUrl: "https://x/a.jpg", width: 2000, height: 1500 }), false);
  assert.equal(needsProbe({ mediaType: "video", mediaUrl: "https://x/a.mp4" }), false);
  assert.equal(needsProbe({ mediaType: "image", mediaUrl: "https://x/a.jpg", rights: { allowed: false } }), false);
});

test("fillSizes writes the real size on each shot's best candidates, remembers it, and never guesses", async () => {
  const files = { "https://a/big.jpg": jpegHead(3200, 2400), "https://a/small.jpg": jpegHead(800, 600), "https://a/page.html": Buffer.from("<!doctype html><html></html>   padding padding") };
  let asked = 0;
  const fake = async (/** @type {string} */ url, /** @type {any} */ init) => {
    asked += 1;
    assert.match(String(init.headers.range), /^bytes=0-/);
    if (url === "https://a/slow.jpg") throw new Error("timeout");
    return new Response(files[url], { status: 206 });
  };
  const big = { mediaType: "image", mediaUrl: "https://a/big.jpg" };
  const twin = { mediaType: "image", mediaUrl: "https://a/big.jpg" };
  const small = { mediaType: "image", mediaUrl: "https://a/small.jpg" };
  const page = { mediaType: "image", mediaUrl: "https://a/page.html" };
  const slow = { mediaType: "image", mediaUrl: "https://a/slow.jpg" };
  const cache = {};
  const st = await fillSizes([[big, small, page], [twin, slow]], { fetch: /** @type {any} */ (fake), cache });
  assert.deepEqual([big.width, big.height, twin.width], [3200, 2400, 3200], "one read serves every candidate of the same file");
  assert.deepEqual([small.width, small.height], [800, 600], "a small scan gets its true size, so the size gate still refuses it");
  assert.equal(page.width, undefined, "an unreadable file stays unknown");
  assert.equal(slow.width, undefined);
  assert.deepEqual({ asked: st.asked, read: st.read, big: st.big }, { asked: 4, read: 2, big: 1 });
  assert.deepEqual(cache["https://a/big.jpg"], [3200, 2400]);
  assert.equal(cache["https://a/page.html"], 0, "an unreadable file is remembered");
  assert.equal("https://a/slow.jpg" in cache, false, "a timeout is not remembered: the next run asks again");
  asked = 0;
  const again = { mediaType: "image", mediaUrl: "https://a/big.jpg" };
  await fillSizes([[again]], { fetch: /** @type {any} */ (fake), cache });
  assert.equal(again.width, 3200); assert.equal(asked, 0, "the size comes from memory");
});

test("fillSizes asks only the shot's best few, in the caller's order", async () => {
  const seen = [];
  const fake = async (/** @type {string} */ url) => { seen.push(url); return new Response(jpegHead(2000, 1500), { status: 206 }); };
  const list = Array.from({ length: 12 }, (_, i) => ({ mediaType: "image", mediaUrl: `https://a/${i}.jpg`, score: i }));
  await fillSizes([list], { fetch: /** @type {any} */ (fake), perShot: 3, concurrency: 1, rank: (l) => [...l].sort((a, b) => b.score - a.score) });
  assert.deepEqual(seen, ["https://a/11.jpg", "https://a/10.jpg", "https://a/9.jpg"]);
});

test("referenceFor: the best real still refused only for its shape, about the shot's subject", async () => {
  const { referenceFor } = await import("./rerank.mjs");
  const ok = { allowed: true, licenseId: "CC0-1.0" };
  const shot = { query: "South Fork Dam", queries: ["South Fork Dam"] };
  const small = { id: "a", mediaType: "image", title: "South Fork Dam, 1889", previewUrl: "https://x/a.jpg", width: 900, height: 700, rights: ok };
  const tall = { id: "b", mediaType: "image", title: "Dam spillway", previewUrl: "https://x/b.jpg", width: 1200, height: 1800, rights: ok };
  const unlicensed = { id: "c", mediaType: "image", title: "South Fork Dam ruins", previewUrl: "https://x/c.jpg", width: 900, height: 700, rights: { allowed: false } };
  assert.equal(referenceFor([tall, unlicensed, small], shot), "https://x/a.jpg");
  assert.equal(referenceFor([unlicensed], shot), null);
});

test("eyeKind: the kind of thing a search names, for the small eyes", async () => {
  const { eyeKind } = await import("./rerank.mjs");
  assert.equal(eyeKind("Fresnel lens"), "lens");
  assert.equal(eyeKind("R2 South Fork Dam"), "dam");
  assert.equal(eyeKind("lighthouse keeper logbook 1890"), "lighthouse keeper logbook");
  assert.equal(eyeKind(""), "");
});
