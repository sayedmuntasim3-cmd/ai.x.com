import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  archiveSmallFor, commonsThumbUrl, europeanaLicence, fitImage, http, locIiifUrl, net, parseDvids, parseDvidsAsset, parseEuropeana,
  parseIaFiles, parseIaSearch, parseLocResults, parseNara, parseSmithsonian, retryAfterMs, topicQueries, UA,
} from "./bank-sources.mjs";
import { fetchAsset } from "./build-bank.mjs";

const topic = { id: "t", title: "Hyatt Regency walkway collapse", aliases: ["hyatt regency"], year: "1981", place: "Kansas City", things: ["walkway", "atrium"], locQueries: ["Hyatt Regency Kansas City"] };
const freshStats = () => ({ refusedLicence: 0, refusedSmall: 0, refusedLogo: 0, refusedSize: 0, refusedNotPicture: 0, errors: [] });

/** A minimal JPEG whose SOF0 header says width x height. */
function jpeg(width, height, pad = 0) {
  const sof = Buffer.from([0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), sof, Buffer.alloc(pad, 1)]);
}
const res = (status, body, headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: new Headers(headers), json: async () => body, arrayBuffer: async () => (Buffer.isBuffer(body) ? body.buffer.slice(body.byteOffset, body.byteOffset + body.length) : new ArrayBuffer(0)) });

/** Swap the network for the length of one test. */
async function withNet(patch, fn) {
  const saved = { ...net };
  Object.assign(net, { sleep: async () => {}, ...patch });
  try { return await fn(); } finally { Object.assign(net, saved); }
}

test("429 is retried with backoff, honours Retry-After, and sends a descriptive User-Agent", async () => {
  const waits = [];
  const seen = [];
  let n = 0;
  await withNet({ sleep: async (ms) => { waits.push(ms); }, fetch: async (url, init) => { seen.push(init.headers["user-agent"]); n += 1; return n < 3 ? res(429, {}, { "retry-after": "7" }) : res(200, { ok: 1 }); } }, async () => {
    const r = await http("https://example.test/x");
    assert.equal(r.status, 200);
  });
  assert.equal(n, 3);
  assert.ok(seen.every((u) => u === UA) && /ZuponaBankBuilder/.test(UA));
  assert.ok(waits.filter((w) => w >= 7000).length >= 2, `Retry-After 7 s honoured: ${waits}`);
});

test("a host that keeps answering 429 returns the last response after the attempts", async () => {
  let n = 0;
  await withNet({ fetch: async () => { n += 1; return res(429, {}); } }, async () => {
    const r = await http("https://example.test/y", {}, { attempts: 3 });
    assert.equal(r.status, 429);
  });
  assert.equal(n, 3);
});

test("Commons requests are throttled to about one a second", async () => {
  const waits = [];
  let t = 1_000_000;
  await withNet({ now: () => t, sleep: async (ms) => { waits.push(ms); t += ms; }, fetch: async () => res(200, {}) }, async () => {
    await http("https://commons.wikimedia.org/w/api.php?a=1");
    await http("https://commons.wikimedia.org/w/api.php?a=2");
  });
  assert.ok(waits.some((w) => w >= 700), `second call waited: ${waits}`);
});

test("retryAfterMs reads seconds and dates and caps at a minute", () => {
  assert.equal(retryAfterMs(res(429, {}, { "retry-after": "3" })), 3000);
  assert.equal(retryAfterMs(res(429, {}, { "retry-after": "999" })), 60_000);
  assert.equal(retryAfterMs(res(429, {})), 0);
});

test("thumb and IIIF URLs", () => {
  assert.equal(commonsThumbUrl("https://upload.wikimedia.org/wikipedia/commons/a/ab/Foo_bar.jpg"), "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Foo_bar.jpg/1920px-Foo_bar.jpg");
  assert.equal(commonsThumbUrl("https://example.com/a.jpg"), null);
  assert.equal(locIiifUrl("https://tile.loc.gov/image-services/iiif/service:pnp:habshaer:mo:mo0600:mo0675:photos:123/full/pct:6.25/0/default.jpg"), "https://tile.loc.gov/image-services/iiif/service:pnp:habshaer:mo:mo0600:mo0675:photos:123/full/!1920,1920/0/default.jpg");
});

test("archiveSmall only for pre-1990 pictures of at least 800 px", () => {
  assert.equal(archiveSmallFor("1981", 900), true);
  assert.equal(archiveSmallFor("1981", 700), false);
  assert.equal(archiveSmallFor("2005", 900), false);
  assert.equal(archiveSmallFor("", 900), false);
});

test("fitImage downscales through ffmpeg and returns the smaller picture", async () => {
  const calls = [];
  await withNet({ run: async (cmd, args) => { calls.push(args); await writeFile(args[args.length - 1], jpeg(1920, 1080, 100)); return {}; } }, async () => {
    const fit = await fitImage(jpeg(6000, 4000, 50), { maxBytes: 1000 });
    assert.equal(fit?.width, 1920);
    assert.equal(fit?.ext, "jpg");
    assert.ok(calls[0].some((a) => /min\(1920,iw\)/.test(a)));
  });
});

test("fitImage lowers the quality until it fits, and gives up (null) when nothing fits or ffmpeg is missing", async () => {
  let n = 0;
  await withNet({ run: async (_c, args) => { n += 1; await writeFile(args[args.length - 1], jpeg(1920, 1080, n < 3 ? 5000 : 10)); return {}; } }, async () => {
    const fit = await fitImage(jpeg(4000, 3000), { maxBytes: 1000 });
    assert.ok(fit && fit.buf.length <= 1000);
    assert.equal(n, 3);
  });
  await withNet({ run: async () => { throw new Error("spawn ffmpeg ENOENT"); } }, async () => {
    assert.equal(await fitImage(jpeg(4000, 3000)), null);
  });
});

test("fetchAsset: an oversized picture is shrunk instead of refused", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bank-test-"));
  const big = jpeg(5000, 3000, 13 * 1024 * 1024);
  const stats = freshStats();
  await withNet({
    fetch: async () => res(200, big, { "content-type": "image/jpeg", "content-length": String(big.length) }),
    run: async (_c, args) => { await writeFile(args[args.length - 1], jpeg(1920, 1152, 2000)); return {}; },
  }, async () => {
    const row = await fetchAsset({ id: "a", kind: "photo", fileUrl: "https://example.test/big.jpg" }, dir, {}, stats);
    assert.ok(row, "kept");
    assert.equal(row.width, 1920);
    assert.ok(row.bytes < 12 * 1024 * 1024);
    assert.equal(stats.refusedSize, 0);
    assert.equal(stats.resized, 1);
  });
});

test("fetchAsset: the next candidate (a thumb) is tried when the first answers 404; small stays small unless archiveSmall", async () => {
  const dir = await mkdtemp(join(tmpdir(), "bank-test-"));
  const urls = [];
  const stats = freshStats();
  await withNet({ fetch: async (url) => { urls.push(url); return /thumb/.test(url) ? res(200, jpeg(1600, 900), { "content-type": "image/jpeg" }) : res(404, {}); } }, async () => {
    const row = await fetchAsset({ id: "b", kind: "photo", fileUrl: "https://example.test/o.jpg", fileCandidates: ["https://example.test/thumb/o.jpg"] }, dir, {}, stats);
    assert.equal(row?.width, 1600);
    assert.deepEqual(urls.length, 2);
  });
  await withNet({ fetch: async () => res(200, jpeg(900, 700), { "content-type": "image/jpeg" }) }, async () => {
    assert.equal(await fetchAsset({ id: "c", kind: "photo", fileUrl: "https://example.test/s.jpg" }, dir, {}, stats), null);
    const row = await fetchAsset({ id: "d", kind: "photo", archiveSmall: true, fileUrl: "https://example.test/s.jpg" }, dir, {}, stats);
    assert.equal(row?.archiveSmall, true);
  });
});

test("topicQueries comes from the seed only", () => {
  const q = topicQueries(topic);
  assert.ok(q.includes("Hyatt Regency walkway collapse") && q.includes("Hyatt Regency walkway collapse walkway") && q.includes("Kansas City 1981"));
});

test("LoC JSON: public domain items only, IIIF first, pre-1990 marked archiveSmall", () => {
  const stats = freshStats();
  const out = parseLocResults({ results: [
    { id: "https://www.loc.gov/item/1/", title: "Hyatt Regency atrium", date: "1980", rights_advisory: "No known restrictions on publication.", image_url: ["http://tile.loc.gov/storage-services/a/small.jpg", "http://tile.loc.gov/image-services/iiif/service:pnp:x:1/full/pct:6/0/default.jpg"] },
    { id: "https://www.loc.gov/item/2/", title: "Other", rights: "Copyright by the photographer. All rights reserved.", image_url: ["https://tile.loc.gov/a.jpg"] },
  ] }, topic, stats);
  assert.equal(out.length, 1);
  assert.equal(stats.refusedLicence, 1);
  assert.match(out[0].fileUrl, /iiif.*!1920,1920/);
  assert.equal(out[0].archiveSmall, true);
  assert.equal(out[0].licence, "PUBLIC-DOMAIN");
});

test("NARA: unrestricted records with an image object only", () => {
  const stats = freshStats();
  const out = parseNara({ body: { hits: { hits: [
    { _source: { record: { naId: 123, title: "Collapse photo", useRestriction: { status: { termName: "Unrestricted" } }, digitalObjects: [{ objectType: "Image (JPG)", objectUrl: "http://s3.amazonaws.com/NARAprodstorage/x.jpg", objectId: "9" }] } } },
    { _source: { record: { naId: 124, title: "Restricted", useRestriction: { status: { termName: "Possibly Restricted" } }, digitalObjects: [{ objectType: "Image (JPG)", objectUrl: "https://x/y.jpg" }] } } },
  ] } } }, topic, stats);
  assert.equal(out.length, 1);
  assert.equal(out[0].licence, "US-GOV-PD");
  assert.equal(out[0].sourceUrl, "https://catalog.archives.gov/id/123");
  assert.match(out[0].fileUrl, /^https:/);
  assert.equal(stats.refusedLicence, 1);
});

test("DVIDS: photos and videos, copyright marks refused, asset files parsed", () => {
  const stats = freshStats();
  const out = parseDvids({ results: [
    { id: "image:100", type: "image", title: "Coast Guard cutter", image: "https://cdn.dvidshub.net/media/100.jpg", url: "https://www.dvidshub.net/image/100", unit_name: "US Coast Guard", date: "2010-04-25" },
    { id: "video:200", type: "video", title: "Rescue", url: "https://www.dvidshub.net/video/200" },
    { id: "image:300", type: "image", title: "Photo (c) Getty", image: "https://x/300.jpg" },
  ] }, topic, stats);
  assert.deepEqual(out.map((a) => a.kind), ["photo", "footage"]);
  assert.equal(out[1].dvidsAssetId, "video:200");
  assert.equal(stats.refusedLicence, 1);
  assert.deepEqual(parseDvidsAsset({ results: { files: [{ src: "http://cdn/x.mp4" }, { src: "http://cdn/x.jpg" }] } }), ["https://cdn/x.mp4"]);
});

test("Smithsonian: CC0 media only, IDS links asked at 1920 px", () => {
  const stats = freshStats();
  const out = parseSmithsonian({ response: { rows: [
    { id: "edanmdm:1", title: "Bridge model", content: { descriptiveNonRepeating: { record_link: "https://s.si.edu/1", data_source: "National Museum of American History", online_media: { media: [{ type: "Images", content: "https://ids.si.edu/ids/deliveryService?id=NMAH-1", usage: { access: "CC0" } }] } } } },
    { id: "edanmdm:2", title: "Restricted", content: { descriptiveNonRepeating: { online_media: { media: [{ type: "Images", content: "https://ids.si.edu/ids/deliveryService?id=X", usage: { access: "Usage conditions apply" } }] } } } },
  ] } }, topic, stats);
  assert.equal(out.length, 1);
  assert.equal(out[0].licence, "CC0-1.0");
  assert.match(out[0].fileUrl, /max=1920$/);
  assert.equal(stats.refusedLicence, 1);
});

test("Europeana: public domain mark, CC0 and CC BY kept; SA, NC and in-copyright refused", () => {
  assert.equal(europeanaLicence("http://creativecommons.org/publicdomain/mark/1.0/")?.licence, "PUBLIC-DOMAIN");
  assert.equal(europeanaLicence("http://creativecommons.org/publicdomain/zero/1.0/")?.licence, "CC0-1.0");
  assert.equal(europeanaLicence("http://creativecommons.org/licenses/by/4.0/")?.licence, "CC-BY");
  assert.equal(europeanaLicence("http://creativecommons.org/licenses/by-sa/4.0/"), null);
  assert.equal(europeanaLicence("http://creativecommons.org/licenses/by-nc/4.0/"), null);
  assert.equal(europeanaLicence("http://rightsstatements.org/vocab/InC/1.0/"), null);
  const stats = freshStats();
  const out = parseEuropeana({ items: [
    { id: "/1/a", type: "IMAGE", rights: ["http://creativecommons.org/licenses/by/4.0/"], edmIsShownBy: ["http://x/a.jpg"], dcTitleLangAware: { en: ["Dam"] }, dataProvider: ["Museum"], guid: "https://europeana.eu/1", year: ["1930"] },
    { id: "/1/b", type: "IMAGE", rights: ["http://creativecommons.org/licenses/by-nc/4.0/"], edmIsShownBy: ["http://x/b.jpg"] },
  ] }, topic, stats);
  assert.equal(out.length, 1);
  assert.equal(out[0].licence, "CC-BY");
  assert.equal(out[0].licenceVersion, "4.0");
  assert.equal(stats.refusedLicence, 1);
});

test("Internet Archive: only a public-domain mark or CC0 on the item; mp4 for films, large JPEG for pictures", () => {
  const stats = freshStats();
  const out = parseIaSearch({ response: { docs: [
    { identifier: "film-1", title: "Kansas City 1981", mediatype: "movies", licenseurl: "https://creativecommons.org/publicdomain/mark/1.0/", year: "1981" },
    { identifier: "film-2", title: "No licence", mediatype: "movies", licenseurl: "https://creativecommons.org/licenses/by-nc/4.0/" },
  ] } }, topic, stats);
  assert.equal(out.length, 1);
  assert.equal(out[0].kind, "footage");
  assert.equal(stats.refusedLicence, 1);
  const meta = { metadata: { identifier: "film-1" }, files: [
    { name: "film-1.mp4", format: "h.264", size: "5000000" }, { name: "film-1.ogv", format: "Ogg Video", size: "9" }, { name: "film-1_thumb.jpg", size: "9000" }, { name: "scan.jpg", size: "900000" } ] };
  assert.deepEqual(parseIaFiles(meta, true), ["https://archive.org/download/film-1/film-1.mp4"]);
  assert.deepEqual(parseIaFiles(meta, false), ["https://archive.org/download/film-1/scan.jpg"]);
});

test("putFile retries a reset connection and a busy server, but not a refusal", async () => {
  const { putFile } = await import("./build-bank.mjs");
  let calls = 0;
  const flaky = async () => {
    calls += 1;
    if (calls === 1) throw new TypeError("fetch failed");
    if (calls === 2) return new Response("busy", { status: 503 });
    return new Response("ok", { status: 200 });
  };
  await putFile("https://x.test/a", "t", "{}", { fetchImpl: /** @type {any} */ (flaky), pauseMs: 1 });
  assert.equal(calls, 3);
  let refused = 0;
  const forbidden = async () => { refused += 1; return new Response("no", { status: 403 }); };
  await assert.rejects(putFile("https://x.test/a", "t", "{}", { fetchImpl: /** @type {any} */ (forbidden), pauseMs: 1 }), /403/);
  assert.equal(refused, 1);
  const dead = async () => { throw new TypeError("fetch failed"); };
  await assert.rejects(putFile("https://x.test/a", "t", "{}", { fetchImpl: /** @type {any} */ (dead), tries: 2, pauseMs: 1 }), /fetch failed/);
});
