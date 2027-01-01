// A stand-in for the network of one harvest (engine/test/bank-save.test.mjs): Wikimedia answers a search with files,
// the first FAKE_QUICK of them download at once and the rest never end; the studio's bank routes keep what is put.
import { appendFileSync } from "node:fs";

const quick = Number(process.env.FAKE_QUICK ?? 3);
const puts = process.env.FAKE_PUTS;
/** A JPEG header of 1600 x 1200, made different by its number. @param {number} n */
const jpeg = (n) => Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x04, 0xb0, 0x06, 0x40, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9, n]);
const json = (/** @type {any} */ x) => new Response(JSON.stringify(x), { headers: { "content-type": "application/json" } });
const page = (/** @type {number} */ n) => ({
  pageid: n, ns: 6, title: `File:Sample Bridge view ${n}.jpg`,
  imageinfo: [{ url: `https://upload.example/${n}.jpg`, thumburl: `https://upload.example/${n}.jpg`, descriptionurl: `https://commons.wikimedia.org/wiki/File:${n}.jpg`, width: 1600, height: 1200, thumbwidth: 1600, thumbheight: 1200, mime: "image/jpeg", size: 30_000, mediatype: "BITMAP",
    extmetadata: { LicenseShortName: { value: "Public domain" }, ImageDescription: { value: `Sample Bridge, view ${n}` }, Artist: { value: "A photographer" } } }],
});

globalThis.fetch = /** @type {typeof fetch} */ (async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  if (String(init?.method ?? "GET").toUpperCase() === "PUT") { appendFileSync(puts, `${url}\n`); return json({ ok: true }); }
  if (url.startsWith("https://upload.example/")) {
    const n = Number(/(\d+)\.jpg/.exec(url)?.[1]);
    if (n > quick) return new Promise(() => setInterval(() => {}, 1000));
    return new Response(jpeg(n), { headers: { "content-type": "image/jpeg" } });
  }
  if (url.includes("commons.wikimedia.org/w/api.php")) return json({ query: { pages: Array.from({ length: 8 }, (_, i) => page(i + 1)) } });
  return new Response("", { status: 404 });
});
