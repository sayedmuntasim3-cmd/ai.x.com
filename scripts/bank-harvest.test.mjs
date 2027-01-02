import { printedPage } from "./bank-card.mjs";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  archiveSmallFor, commonsThumbUrl, europeanaLicence, fitImage, http, locIiifUrl, net, parseDvids, parseDvidsAsset, parseEuropeana,
  parseIaFiles, parseIaSearch, parseLocResults, parseNara, parseSmithsonian, retryAfterMs, topicQueries, UA,
  chroniclingOcrUrl, indexDateOf, newspaperNameOf, parseChroniclingAmerica,
  flickrLicence, parseCleveland, parseDigitalCommonwealth, parseDigitalNz, parseFlickr, parseNasaSvs, parseNypl, parseRijksRecord, parseWellcome, topicRelevant,
} from "./bank-sources.mjs";
import { fetchAsset, figureCaption, harvestFlickr, harvestNewspapers, harvestNypl, resolveReportPdf, oldestFirst, keepStored, usableCount, onceOnly, notStored, storedStillUsable, growMost, GROW_MOST } from "./build-bank.mjs";

const topic = { id: "t", title: "Hyatt Regency walkway collapse", aliases: ["hyatt regency"], year: "1981", place: "Kansas City", things: ["walkway", "atrium"], locQueries: ["Hyatt Regency Kansas City"] };
const freshStats = () => ({ refusedLicence: 0, refusedSmall: 0, refusedLogo: 0, refusedSize: 0, refusedNotPicture: 0, errors: [] });

/** A minimal JPEG whose SOF0 header says width x height. */
function jpeg(width, height, pad = 0) {
  const sof = Buffer.from([0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), sof, Buffer.alloc(pad, 1)]);
}
const res = (status, body, headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: new Headers(headers), json: async () => body, text: async () => (typeof body === "string" ? body : JSON.stringify(body)), arrayBuffer: async () => (Buffer.isBuffer(body) ? body.buffer.slice(body.byteOffset, body.byteOffset + body.length) : new ArrayBuffer(0)) });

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

// ---- More archives: NYPL, Digital Commonwealth, Flickr, NASA SVS, Cleveland, Rijksmuseum, Wellcome, DigitalNZ ----
const molasses = { id: "m", title: "Great Boston Molasses Flood", aliases: ["molasses flood", "boston molasses"], year: "1919", place: "Boston North End", things: ["molasses", "tank"] };

test("topicRelevant: a title or alias phrase, or two distinct topic words; one stray word is not enough", () => {
  assert.equal(topicRelevant(molasses, "Molasses flood, destruction"), true);
  assert.equal(topicRelevant(molasses, "Pitcher for molasses"), false);
  assert.equal(topicRelevant(molasses, "Spectacles with a bridge"), false);
  assert.equal(topicRelevant(molasses, "Pitcher for molasses", 1), true);
});

test("NYPL: public-domain items become IIIF 1920 files; a rights statement that is not public domain is refused", () => {
  const stats = freshStats();
  const out = parseNypl({ nyplAPI: { response: { result: [
    { uuid: "u-1", imageID: "img1", title: "Molasses flood, Boston, 1919", itemLink: "https://digitalcollections.nypl.org/items/u-1", date: "1919" },
    { uuid: "u-2", imageID: "img2", title: "Molasses tank Boston", rightsStatement: "In copyright. Contact NYPL." },
    { uuid: "u-3", imageID: "img3", title: "Molasses flood map", publicDomain: false },
    { uuid: "u-4", imageID: "img4", title: "A cat" },
  ] } } }, molasses, stats);
  assert.equal(out.length, 1);
  assert.equal(out[0].source, "nypl");
  assert.equal(out[0].licence, "PUBLIC-DOMAIN");
  assert.equal(out[0].fileUrl, "https://iiif.nypl.org/iiif/2/img1/full/!1920,1920/0/default.jpg");
  assert.equal(out[0].year, "1919");
  assert.equal(stats.refusedLicence, 2);
  assert.equal(stats.refusedUnrelated, 1);
  assert.deepEqual(parseNypl({}, molasses, freshStats()), []);
});

test("Digital Commonwealth: open or plain CC BY / CC0 only; contact host, unevaluated, NC and all rights reserved are refused", () => {
  const rec = (id, a) => ({ id, attributes: { title_info_primary_tsi: "Molasses flood, destruction", exemplary_image_ssi: `commonwealth:${id}`, type_of_resource_ssim: ["Still image"], institution_name_ssi: "Boston Public Library", identifier_uri_ss: `https://ark.digitalcommonwealth.org/ark:/50959/${id}`, date_tsim: ["1919"], ...a } });
  const stats = freshStats();
  const out = parseDigitalCommonwealth({ data: [
    rec("a1", { reuse_allowed_ssi: "no restrictions", license_ss: "No known restrictions on use.", rights_ss: "No known copyright restrictions." }),
    rec("a2", { reuse_allowed_ssi: "contact host", license_ss: "Contact host institution for more information.", rights_ss: "Copyright not evaluated" }),
    rec("a3", { reuse_allowed_ssi: "creative commons", license_ss: "licensed under CC BY-NC-ND", license_uri_ss: "https://creativecommons.org/licenses/by-nc-nd/4.0/" }),
    rec("a4", { reuse_allowed_ssi: "creative commons", license_ss: "licensed under CC BY 4.0", license_uri_ss: "https://creativecommons.org/licenses/by/4.0/" }),
    rec("a5", { reuse_allowed_ssi: "all rights reserved", license_ss: "All rights reserved.", rights_ss: "Copyright (c) Someone." }),
    rec("a6", { reuse_allowed_ssi: "no restrictions", license_ss: "No known restrictions on use.", rights_ss: "Copyright (c) Someone." }),
    rec("a7", { reuse_allowed_ssi: "no restrictions", license_ss: "No known restrictions on use.", type_of_resource_ssim: ["Text"] }),
  ] }, molasses, stats);
  assert.deepEqual(out.map((x) => x.id), ["dcommonwealth-a1", "dcommonwealth-a4"]);
  assert.equal(out[0].licence, "PUBLIC-DOMAIN");
  assert.equal(out[1].licence, "CC-BY");
  assert.equal(out[1].licenceVersion, "4.0");
  assert.equal(out[0].fileUrl, "https://iiif.digitalcommonwealth.org/iiif/2/commonwealth%3Aa1/full/!1920,1920/0/default.jpg");
  assert.equal(stats.refusedLicence, 4);
});

test("Flickr: Commons 'no known copyright restrictions' (7) only from a Commons search; CC0 (9) and PDM (10) anywhere; every CC BY-* / NC / SA is refused", () => {
  assert.equal(flickrLicence(7, true)?.licence, "PUBLIC-DOMAIN");
  assert.equal(flickrLicence(7, false), null);
  assert.equal(flickrLicence(9, false)?.licence, "CC0-1.0");
  assert.equal(flickrLicence(10, false)?.licence, "PDM-1.0");
  assert.equal(flickrLicence(8, false)?.licence, "US-GOV-PD");
  for (const id of [0, 1, 2, 3, 4, 5, 6]) assert.equal(flickrLicence(id, true), null, `licence ${id}`);
  const photo = (id, license, extra = {}) => ({ id, owner: "o@N01", ownername: "Boston Public Library", license: String(license), title: "Molasses flood aftermath, Boston North End", description: { _content: "1919 tank" }, datetaken: "1919-01-16 00:00:00", url_k: `https://live.staticflickr.com/${id}_k.jpg`, width_k: 2048, height_k: 1365, ...extra });
  const stats = freshStats();
  const out = parseFlickr({ photos: { photo: [photo("1", 7), photo("2", 4), photo("3", 9), photo("4", 0), photo("5", 7, { title: "Molasses flood (c) Someone" }), photo("6", 7, { title: "Cat", description: { _content: "" } })] } }, molasses, stats, { commons: true });
  assert.deepEqual(out.map((x) => [x.id, x.licence]), [["flickr-1", "PUBLIC-DOMAIN"], ["flickr-3", "CC0-1.0"]]);
  assert.equal(out[0].rightsStatement, "No known copyright restrictions");
  assert.equal(out[0].width, 2048);
  assert.equal(stats.refusedLicence, 3);
  assert.equal(stats.refusedUnrelated, 1);
  // The same licence-7 photo from a search that was not limited to Commons is refused.
  const s2 = freshStats();
  assert.equal(parseFlickr({ photos: { photo: [photo("1", 7)] } }, molasses, s2, { commons: false }).length, 0);
  assert.equal(s2.refusedLicence, 1);
});

test("NASA SVS: public images of a relevant page; a third-party credit or a page without a picture is dropped", () => {
  const page = (id, extra = {}) => ({ id, title: "Great Boston Molasses Flood visualisation", description: "A flood of molasses in the North End", url: `http://svs.gsfc.nasa.gov/${id}/`, release_date: "2019-01-15T00:00:00Z",
    main_image: { url: "https://svs.gsfc.nasa.gov/vis/a/1/small.png", media_type: "Image", width: 320, height: 180, pixels: 57600 },
    media_groups: [{ items: [{ instance: { url: "https://svs.gsfc.nasa.gov/vis/a/1/big.jpg", media_type: "Image", width: 3840, height: 2160, pixels: 8294400 } }, { instance: { url: "https://svs.gsfc.nasa.gov/vis/a/1/m.mp4", media_type: "Video" } }] }], ...extra });
  const stats = freshStats();
  const out = parseNasaSvs(page(1), molasses, stats);
  assert.equal(out.length, 1);
  assert.equal(out[0].licence, "US-GOV-PD");
  assert.equal(out[0].fileUrl, "https://svs.gsfc.nasa.gov/vis/a/1/big.jpg");
  assert.equal(out[0].sourceUrl, "https://svs.gsfc.nasa.gov/1/");
  assert.equal(parseNasaSvs(page(2, { credit: "Photo courtesy of Getty Images" }), molasses, stats).length, 0);
  assert.equal(parseNasaSvs(page(3, { main_image: null, media_groups: [] }), molasses, stats).length, 0);
  assert.equal(parseNasaSvs(page(4, { title: "Hurricane", description: "ocean" }), molasses, stats).length, 0);
  assert.equal(stats.refusedLicence, 1);
  assert.equal(stats.refusedUnrelated, 1);
});

test("Cleveland: CC0 records only, the print rendition first", () => {
  const stats = freshStats();
  const art = (id, share, extra = {}) => ({ id, title: "Boston molasses flood print", share_license_status: share, images: { web: { url: `https://openaccess-cdn.clevelandart.org/${id}/web.jpg`, width: "581", height: "893" }, print: { url: `https://openaccess-cdn.clevelandart.org/${id}/print.jpg`, width: "1711", height: "2630" } }, url: `https://www.clevelandart.org/art/${id}`, creation_date: "1919", creators: [{ description: "Anon (American)" }], ...extra });
  const out = parseCleveland({ data: [art(1, "CC0"), art(2, "Copyrighted"), art(3, "CC0", { title: "Vase", technique: "clay" })] }, molasses, stats);
  assert.equal(out.length, 1);
  assert.equal(out[0].licence, "CC0-1.0");
  assert.equal(out[0].fileUrl, "https://openaccess-cdn.clevelandart.org/1/print.jpg");
  assert.equal(out[0].width, 1711);
  assert.equal(stats.refusedLicence, 1);
  assert.equal(stats.refusedUnrelated, 1);
});

test("Rijksmuseum: the picture's own rights URL decides; In Copyright or no statement is refused", () => {
  const rec = (id, rights, title = "Molasses flood in Boston") => ({ id: `https://id.rijksmuseum.nl/${id}`,
    identified_by: [{ type: "Name", content: title, language: [{ id: "http://vocab.getty.edu/aat/300388277" }] }, { type: "Identifier", content: `RP-P-${id}` }],
    subject_of: [{ digitally_carried_by: [{ access_point: [{ id: "https://iiif.micr.io/abcde/full/max/0/default.jpg" }], ...(rights ? { referred_to_by: [{ content: rights }] } : {}) }] }] });
  const stats = freshStats();
  assert.equal(parseRijksRecord(rec(1, "https://creativecommons.org/publicdomain/mark/1.0/"), molasses, stats)[0].licence, "PUBLIC-DOMAIN");
  const cc0 = parseRijksRecord(rec(2, "https://creativecommons.org/publicdomain/zero/1.0/"), molasses, stats);
  assert.equal(cc0[0].licence, "CC0-1.0");
  assert.equal(cc0[0].fileUrl, "https://iiif.micr.io/abcde/full/!1920,1920/0/default.jpg");
  assert.equal(parseRijksRecord(rec(3, "https://rightsstatements.org/vocab/InC/1.0/"), molasses, stats).length, 0);
  assert.equal(parseRijksRecord(rec(4, ""), molasses, stats).length, 0);
  assert.equal(parseRijksRecord(rec(5, "https://creativecommons.org/publicdomain/mark/1.0/", "A teapot"), molasses, stats).length, 0);
  assert.equal(stats.refusedLicence, 2);
  assert.equal(stats.refusedUnrelated, 1);
});

test("Wellcome: public domain mark, CC0 and CC BY from the image's own licence id; others refused", () => {
  const img = (id, lic, title = "Molasses flood tank, Boston") => ({ id, source: { id: `w${id}`, title }, locations: [{ url: `https://iiif.wellcomecollection.org/image/${id}/info.json`, credit: "Wellcome Collection", license: { id: lic } }] });
  const stats = freshStats();
  const out = parseWellcome({ results: [img("A", "pdm"), img("B", "cc-0"), img("C", "cc-by"), img("D", "cc-by-nc"), img("E", "cc-by-sa"), img("F", "pdm", "Eye-glasses")] }, molasses, stats);
  assert.deepEqual(out.map((x) => x.licence), ["PDM-1.0", "CC0-1.0", "CC-BY"]);
  assert.equal(out[0].fileUrl, "https://iiif.wellcomecollection.org/image/A/full/!1920,1920/0/default.jpg");
  assert.equal(out[2].licenceVersion, "4.0");
  assert.equal(stats.refusedLicence, 2);
  assert.equal(stats.refusedUnrelated, 1);
});

test("DigitalNZ: public domain / CC0 / no-known-restrictions with commercial use and modify; bare 'By Attribution Alone' is refused", () => {
  const rec = (id, rights, extra = {}) => ({ id, title: "Molasses flood tank photograph", description: "Boston 1919", rights, usage: ["Share", "Modify", "Use commercially"], landing_url: `http://example.nz/${id}`, large_thumbnail_url: `https://s3.amazonaws.com/pastperfectonline/images/${id}.jpg`, display_content_partner: "A Museum", display_date: "1919", ...extra });
  const stats = freshStats();
  const out = parseDigitalNz({ search: { results: [
    rec(1, "No known copyright restrictions"), rec(2, "By Attribution Alone"), rec(3, "By Attribution Alone", { rights_url: ["https://creativecommons.org/licenses/by/3.0/nz/"] }),
    rec(4, "No known copyright restrictions", { usage: ["Share"] }), rec(5, "Public Domain"), rec(6, "Public Domain", { copyright: ["All rights reserved"] }),
    rec(7, "Public Domain", { title: "Tea", description: "" }),
  ] } }, molasses, stats);
  assert.deepEqual(out.map((x) => x.id), ["digitalnz-1", "digitalnz-3", "digitalnz-5"]);
  assert.equal(out[1].licence, "CC-BY");
  assert.equal(out[0].licence, "PUBLIC-DOMAIN");
  assert.equal(out[0].rightsStatement, "No known copyright restrictions");
  assert.equal(out[0].fileUrl, "https://s3.amazonaws.com/pastperfectonline/images/1.jpg");
  assert.equal(stats.refusedLicence, 3);
  assert.equal(stats.refusedUnrelated, 1);
});

test("keyed archives (NYPL, Flickr) are skipped cleanly and logged when their key is absent, with no network call", async () => {
  const saved = { n: process.env.NYPL_API_TOKEN, f: process.env.FLICKR_API_KEY };
  delete process.env.NYPL_API_TOKEN;
  delete process.env.FLICKR_API_KEY;
  try {
    await withNet({ fetch: async () => { throw new Error("no network call expected"); } }, async () => {
      const stats = freshStats();
      assert.deepEqual(await harvestNypl(molasses, { delayMs: 0 }, stats), []);
      assert.deepEqual(await harvestFlickr(molasses, { delayMs: 0 }, stats), []);
      assert.deepEqual(stats.errors, ["nypl: NYPL_API_TOKEN not set, skipped", "flickr: FLICKR_API_KEY not set, skipped"]);
    });
  } finally {
    if (saved.n !== undefined) process.env.NYPL_API_TOKEN = saved.n;
    if (saved.f !== undefined) process.env.FLICKR_API_KEY = saved.f;
  }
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

// ---------------------------------------------------------------------------------------------------
// BIG-10 Part 1: the papers of the day and the report of record.
// ---------------------------------------------------------------------------------------------------

const hyatt = { id: "hyatt", title: "Hyatt Regency walkway collapse", aliases: ["hyatt regency"], year: "1981", place: "Kansas City", things: ["walkway"], mustSay: ["walkway", "hyatt"] };

/** One loc.gov Chronicling America result, as the collection JSON carries it. */
const paper = (o = {}) => ({
  id: "https://www.loc.gov/resource/sn83030214/1912-04-16/ed-1/?sp=1",
  title: "The sun. [volume] (New York [N.Y.]) 1833-1916, April 16, 1912, Page 1",
  date: "1912-04-16",
  image_url: ["https://tile.loc.gov/storage-services/service/ndnp/nyu/batch_x/0001.jp2#h=8000&w=6000"],
  ...o,
});

test("Chronicling America: a page up to 1963 is public domain, with the ALTO OCR URL kept for the headline", () => {
  const stats = freshStats();
  const out = parseChroniclingAmerica({ results: [paper()] }, hyatt, stats);
  assert.equal(out.length, 1);
  assert.equal(out[0].kind, "newspaper");
  assert.equal(out[0].source, "chronicling-america");
  assert.equal(out[0].licence, "PUBLIC-DOMAIN");
  assert.equal(out[0].newspaperName, "The sun. [volume] (New York [N.Y.]) 1833-1916");
  assert.equal(out[0].newspaperDate, "April 16, 1912");
  assert.equal(out[0].pageNumber, 1);
  assert.equal(out[0].ocrUrl, "https://chroniclingamerica.loc.gov/lccn/sn83030214/1912-04-16/ed-1/seq-1/ocr.xml");
  assert.match(String(out[0].fileUrl), /^https:\/\/tile\.loc\.gov\/image-services\/iiif\/service:ndnp:nyu:batch_x:0001\/full\/!1920,1920\/0\/default\.jpg$/);
  assert.equal(stats.refusedLicence, 0);
});

test("a page after 1963, a restricted page and one claiming a copyright are all refused", () => {
  const stats = freshStats();
  const out = parseChroniclingAmerica({ results: [
    paper({ id: "https://www.loc.gov/resource/sn1/1970-05-02/ed-1/?sp=1", date: "1970-05-02" }),
    paper({ access_restricted: true }),
    paper({ rights_advisory: ["Copyright by the Sun Publishing Company"] }),
    paper({ rights_advisory: ["No known restrictions on publication"] }),
  ] }, hyatt, stats);
  assert.equal(out.length, 1, "only the unrestricted page is kept");
  assert.equal(stats.refusedLicence, 3);
});

test("the OCR URL and the date line come from the page's own URL and title", () => {
  assert.equal(chroniclingOcrUrl("https://www.loc.gov/resource/sn83030214/1912-04-16/ed-2/?sp=7"), "https://chroniclingamerica.loc.gov/lccn/sn83030214/1912-04-16/ed-2/seq-7/ocr.xml");
  assert.equal(chroniclingOcrUrl("https://example.com/x"), null);
  assert.equal(newspaperNameOf("The evening record, June 1, 1889, Page 3"), "The evening record");
  assert.equal(indexDateOf("1889-06-01", "The evening record, June 1, 1889, Page 3"), "June 1, 1889");
  assert.equal(indexDateOf("", "The evening record, June 1, 1889, Page 3"), "June 1, 1889");
});

test("newspapers: the page's own OCR gives the headline, its box, and the trust the eyes must not re-earn", async () => {
  const boston = { id: "molasses", title: "Boston molasses flood", aliases: ["molasses flood"], year: "1919", place: "Boston", things: ["molasses", "tank"], mustSay: ["molasses"] };
  const alto = `<alto><Layout><Page WIDTH="6000" HEIGHT="8000"><PrintSpace>
<TextBlock><TextLine HPOS="400" VPOS="300" WIDTH="5000" HEIGHT="380"><String CONTENT="THE KANSAS CITY" HPOS="400" VPOS="300" WIDTH="2600" HEIGHT="340"/><String CONTENT="SUN" HPOS="3100" VPOS="300" WIDTH="700" HEIGHT="340"/></TextLine>
<TextLine HPOS="400" VPOS="900" WIDTH="5200" HEIGHT="260"><String CONTENT="HOTEL WALKWAYS COLLAPSE, KILLING MANY" HPOS="400" VPOS="900" WIDTH="5000" HEIGHT="230"/></TextLine>
</TextBlock></PrintSpace></Page></Layout></alto>`;
  const calls = [];
  await withNet({
    fetch: async (url) => {
      calls.push(String(url));
      if (String(url).endsWith("/ocr.xml")) return res(200, alto);
      if (String(url).includes("chronicling-america")) return res(200, { results: [paper({ title: "The Boston Daily Globe, January 16, 1919, Page 1", id: "https://www.loc.gov/resource/sn1/1919-01-16/ed-1/?sp=1", date: "1919-01-16" })] });
      return res(404, {});
    },
  }, async () => {
    const stats = freshStats();
    const out = await harvestNewspapers(boston, { delayMs: 0 }, stats);
    assert.equal(out.length, 1);
    assert.equal(out[0].headline, "HOTEL WALKWAYS COLLAPSE, KILLING MANY");
    assert.ok(out[0].headlineBox && out[0].headlineBox.h > 0);
    assert.equal(out[0].bankTrusted, false, "a Kansas City headline does not name the Boston flood");
    assert.match(out[0].title, /The Boston Daily Globe, January 16, 1919: “HOTEL WALKWAYS COLLAPSE, KILLING MANY”/);
    assert.ok(calls.some((u) => u.includes("dates=1919/1919")));
  });
});

test("a report's figure keeps its own caption and number, so the figure names the event", () => {
  const text = "NBSIR 82-2465\n\nFigure 5.30 a\nThe second-floor walkway that fell into the atrium at the Hyatt Regency.\n\nTable 4. Loads";
  const fig = figureCaption(text);
  assert.equal(fig.number, "5.30");
  assert.match(fig.caption, /second-floor walkway/);
  assert.deepEqual(figureCaption("no figure here"), { number: "", caption: "" });
});

test("the report's PDF is the one its agency page links, never an invented path", async () => {
  await withNet({
    fetch: async (url) => {
      if (String(url).endsWith("/report.pdf")) return new Response("pdf", { status: 200 });
      return res(200, {}, {});
    },
  }, async () => {
    assert.equal(await resolveReportPdf("https://example.gov/dir/report.pdf"), "https://example.gov/dir/report.pdf");
  });
  const html = `<a href="/about">about</a><a href="/files/nbsir82-2465.pdf">the report</a><a href="/other.pdf">other</a>`;
  await withNet({
    fetch: async () => ({ status: 200, ok: true, headers: new Headers(), text: async () => html, json: async () => ({}) }),
  }, async () => {
    assert.equal(await resolveReportPdf("https://www.nist.gov/publications/hyatt"), "https://www.nist.gov/files/nbsir82-2465.pdf");
  });
  await withNet({ fetch: async () => ({ status: 200, ok: true, headers: new Headers(), text: async () => "<a href=\"/about\">about</a>", json: async () => ({}) }) }, async () => {
    assert.equal(await resolveReportPdf("https://www.nist.gov/none"), null, "a page with no PDF link is reported, not guessed");
  });
});

test("box 3: a file whose own category or archive series names the event is bankTrusted, a namesake hotel is not", async () => {
  const { categoriesNameEvent } = await import("./bank-sources.mjs");
  const { BANK_TOPICS } = await import("../engine/src/topic-banks.mjs");
  const hyatt = BANK_TOPICS.find((t) => t.id === "hyatt-regency-walkway");
  assert.equal(categoriesNameEvent(hyatt, ["Hyatt Regency walkway collapse", "PD US NIST"]), true);
  assert.equal(categoriesNameEvent(hyatt, ["US National Archives series: Records Relating to the Kansas City Hyatt Regency Walkway Collapse"]), true);
  assert.equal(categoriesNameEvent(hyatt, ["Hyatt Regency Casablanca", "Hotels in Morocco"]), false);
  assert.equal(categoriesNameEvent(hyatt, []), false);
});

// W10d: the NIST landing page links the NBSIR only by DOI; the DOI is followed and accepted only when it is a PDF.
import { doiPdf } from "./build-bank.mjs";
import { assetOnTopic } from "../engine/src/topic-banks.mjs";
test("doiPdf follows a DOI to the PDF, and refuses one that is not a PDF", async () => {
  const html = '<a href="https://doi.org/10.6028/NBS.IR.82-2465A">DOI</a><a href="http://dx.doi.org/https://doi.org/10.6028/NBS.IR.82-2465A">x</a>';
  const pdf = async () => ({ ok: true, url: "https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nbsir82-2465A.pdf", headers: new Headers({ "content-type": "application/pdf" }), body: null });
  const page = async () => ({ ok: true, url: "https://example.org/landing", headers: new Headers({ "content-type": "text/html" }), body: null });
  assert.equal(await doiPdf(html, "https://www.nist.gov/x", /** @type {any} */ (pdf)), "https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nbsir82-2465A.pdf");
  assert.equal(await doiPdf(html, "https://www.nist.gov/x", /** @type {any} */ (page)), null);
  assert.equal(await doiPdf("<p>no links</p>", "https://www.nist.gov/x", /** @type {any} */ (pdf)), null);
});

test("a seed's hand-picked pictures: unique, cropped, naming their place, past the topic's own wall", async () => {
  const { pickAssets } = await import("./build-bank.mjs");
  const { BANK_TOPICS, assetOnTopic } = await import("../engine/src/topic-banks.mjs");
  const seed = BANK_TOPICS.find((t) => t.id === "old-river-control");
  const picks = pickAssets(seed);
  assert.equal(picks.length, seed.picks.length);
  for (const key of ["id", "title", "sourceUrl"]) assert.equal(new Set(picks.map((p) => p[key])).size, picks.length, key);
  for (const p of picks) {
    assert.ok(assetOnTopic(p, seed), p.id);
    assert.equal(p.licence, "PUBLIC-DOMAIN");
    const [x0, y0, x1, y1] = p.crop;
    assert.ok(x0 >= 0 && y0 >= 0 && x1 <= 1 && y1 <= 1 && x0 < x1 && y0 < y1, p.id);
  }
});

test("the held pictures (DTIC report copies) are never a build's picks", async () => {
  const { readdir, readFile } = await import("node:fs/promises");
  const { pickAssets } = await import("./build-bank.mjs");
  const { BANK_TOPICS, HELD_PICKS } = await import("../engine/src/topic-banks.mjs");
  assert.equal(HELD_PICKS.length, 10);
  const held = new Set(HELD_PICKS.flatMap(([id, fileUrl, sourceUrl]) => [id, fileUrl, sourceUrl]));
  for (const a of BANK_TOPICS.flatMap((t) => pickAssets(t))) {
    assert.ok(![a.id, a.fileUrl, a.sourceUrl].some((v) => held.has(v)), a.id);
    assert.doesNotMatch(`${a.fileUrl} ${a.sourceUrl}`, /DTIC/i, a.id);
  }
  // No script of the build so much as names the list.
  const dir = new URL("./", import.meta.url);
  for (const f of (await readdir(dir)).filter((n) => n.endsWith(".mjs") && !n.endsWith(".test.mjs"))) {
    assert.doesNotMatch(await readFile(new URL(f, dir), "utf8"), /HELD_PICKS/, f);
  }
});

test("every seed's picks are unique, pass its own wall and carry a free licence and a credit", async () => {
  const { pickAssets } = await import("./build-bank.mjs");
  const { BANK_TOPICS, assetOnTopic } = await import("../engine/src/topic-banks.mjs");
  const seeds = BANK_TOPICS.filter((t) => t.picks);
  assert.ok(seeds.some((t) => t.id === "st-francis-dam"));
  for (const seed of seeds) {
    const picks = pickAssets(seed);
    for (const key of ["id", "title", "sourceUrl"]) assert.equal(new Set(picks.map((p) => p[key])).size, picks.length, `${seed.id} ${key}`);
    for (const p of picks) {
      assert.ok(assetOnTopic(p, seed) && p.credit && p.caption && p.licence === "PUBLIC-DOMAIN", p.id);
      if (p.crop) { const [x0, y0, x1, y1] = p.crop; assert.ok(x0 >= 0 && y0 >= 0 && x1 <= 1 && y1 <= 1 && x0 < x1 && y0 < y1, p.id); }
    }
  }
});

test("a file whose title says what happened to the topic comes before its clean-up", async () => {
  const { pickAssets, showsEvent } = await import("./build-bank.mjs");
  const { BANK_TOPICS } = await import("../engine/src/topic-banks.mjs");
  const rig = BANK_TOPICS.find((t) => t.id === "deepwater-horizon");
  assert.equal(showsEvent({ title: "Deepwater_Horizon_offshore_drilling_unit_on_fire_2010" }, rig), true);
  assert.equal(showsEvent({ title: "Deepwater Horizon Boom Decon (8743618599)" }, rig), false);
  assert.equal(showsEvent({ title: "House on fire" }, rig), false);
  const all = pickAssets(rig), picks = all.filter((p) => p.source === "wikimedia");
  assert.ok(picks.length >= 9 && picks.every((p) => /Wikimedia Commons$/.test(p.credit)));
  assert.ok(all.every((p) => p.source === "wikimedia" || (p.source === "dvids" && /, via DVIDS$/.test(p.credit))));
  assert.ok(picks.every((p) => /\/thumb\/.*\/1920px-/.test(p.fileUrl) && p.fileCandidates.length === 2), "the light copy first, the original last");
});

test("a seed's hand-picked moments of footage: their own page and second, a credit, and past the topic's wall", async () => {
  const { clipAssets } = await import("./build-bank.mjs");
  const { BANK_TOPICS, HAND_CLIP_SECONDS, assetOnTopic, bankMediaResult, isHandClip, qualityOk } = await import("../engine/src/topic-banks.mjs");
  const { samePictureRecord } = await import("../engine/src/picture-identity.mjs");
  const seeds = BANK_TOPICS.filter((t) => t.clips);
  assert.ok(seeds.some((t) => t.id === "deepwater-horizon"));
  for (const seed of seeds) {
    const clips = clipAssets(seed);
    for (const key of ["id", "title", "sourceUrl"]) assert.equal(new Set(clips.map((c) => c[key])).size, clips.length, `${seed.id} ${key}`);
    const shown = clips.map((c) => bankMediaResult({ ...c, file: `${c.id}.mp4`, width: 640, height: 480, durationSeconds: 8 }, { topic: seed.id, baseUrl: "https://bank.test" }));
    clips.forEach((c, i) => {
      assert.ok(assetOnTopic(c, seed) && c.credit && c.caption && c.licence === "PUBLIC-DOMAIN" && c.kind === "footage", c.id);
      assert.ok(c.excerptAt > 0 && c.excerptSeconds >= 4 && c.excerptSeconds <= HAND_CLIP_SECONDS, c.id);
      assert.equal(shown[i].mediaType, "video");
      for (let j = 0; j < i; j++) assert.equal(samePictureRecord(shown[i], shown[j]), false, `${c.id} and ${clips[j].id} are two moments`);
    });
    assert.equal(qualityOk({ ...clips[0], width: 640, height: 480 }), true);
    assert.equal(qualityOk({ ...clips[0], width: 640, height: 480, id: "found-by-search", eventFootage: true }), false, "a clip a search found still needs 720 lines, whatever it says of itself");
    assert.ok(shown.every((c) => isHandClip(c.id)) && !isHandClip("topic-bank:deepwater-horizon:found-by-search"));
    assert.equal(qualityOk({ ...clips[0], width: 320, height: 240 }), false);
  }
});

test("a clip of another dam never carries the topic's name: it is offered only where that dam is named", async () => {
  const { clipAssets } = await import("./build-bank.mjs");
  const { BANK_TOPICS, assetOnTopic, placeElsewhere } = await import("../engine/src/topic-banks.mjs");
  const seed = BANK_TOPICS.find((t) => t.id === "st-francis-dam");
  const clips = clipAssets(seed);
  const other = clips.filter((c) => c.id.startsWith("hvd-"));
  assert.ok(other.length >= 6);
  for (const c of other) assert.ok(assetOnTopic(c, seed) && placeElsewhere(c, seed) === "Hoover Dam" && !JSON.stringify([c.categories, c.place, c.title, c.caption]).includes("Francis"), c.id);
  for (const c of clips.filter((x) => x.id.startsWith("stf-"))) assert.equal(placeElsewhere(c, seed), "", c.id);
  // The city and the concrete work of the time: let in, and never filed as the dam or its canyon.
  const time = clips.filter((c) => /National Archives|Department of Agriculture/.test(c.credit));
  assert.ok(time.length >= 14);
  for (const c of time) assert.ok(assetOnTopic(c, seed) && !/francis/i.test(JSON.stringify([c.categories, c.place, c.title, c.caption])) && !/\bdam\b/i.test(c.title), c.id);
});

test("one server that goes silent does not hold the bank: the work is given up and said", async () => {
  const { within } = await import("./build-bank.mjs");
  await assert.rejects(within(new Promise(() => {}), 20, "download"), /download: given up after 0 s/);
  await assert.rejects(within(new Promise(() => {}), -5, "pick"), /given up/);
  assert.equal(await within(Promise.resolve(7), 1000, "download"), 7);
  await assert.rejects(within(Promise.reject(new Error("HTTP 500")), 1000, "download"), /HTTP 500/);
});

test("the oldest bank is built first, one never built before all", () => {
  const got = oldestFirst([{ id: "a" }, { id: "b" }, { id: "c" }], [{ id: "a", updatedAt: "2026-12-20T00:00:00Z" }, { id: "b", updatedAt: "2026-12-10T00:00:00Z" }]);
  assert.deepEqual(got.map((t) => t.id), ["c", "b", "a"]);
});

test("a build the deadline cut never replaces a bigger bank", () => {
  assert.equal(keepStored({ assets: 385 }, 267, true), true);
  assert.equal(keepStored({ assets: 385 }, 267, false), false);
  assert.equal(keepStored({ assets: 100 }, 267, true), false);
  assert.equal(keepStored(undefined, 0, true), false);
  // Deepwater run 52038492097: an uncut build that kept nothing wiped a bank of 354.
  assert.equal(keepStored({ assets: 354 }, 0, false), true);
  assert.equal(keepStored({ assets: 0 }, 0, false), false);
});

test("a cut build is weighed by usable pictures, not by files", () => {
  const topic = { id: "johnstown-flood", title: "Johnstown Flood", mustSay: ["johnstown"], others: ["Oil City"] };
  const stored = [{ title: "Johnstown ruins 1889" }, { title: "Some other town" }, { title: "Johnstown street", kindOnly: true }, { title: "A card of nothing" }];
  assert.equal(usableCount(stored, topic), 1);
  const fresh = usableCount([{ title: "Johnstown stone bridge" }, { title: "Johnstown depot" }], topic);
  assert.equal(keepStored({ assets: 385 }, fresh, true), true, "the stored manifest unread: the file count decides");
  assert.equal(keepStored({ assets: 385, usable: usableCount(stored, topic) }, fresh, true), false, "two real beat four files");
  assert.equal(keepStored({ assets: 4, usable: 3 }, fresh, true), true);
});

test("another story of the same place, a ceremony and a montage are not the event", () => {
  const on = (title, year = "", topic = "oroville-dam") => assetOnTopic({ title, year }, topic);
  assert.equal(on("A gold dredge at work, Oroville", "1905"), false);
  assert.equal(on("Oroville cemetery", "1933"), false);
  assert.equal(on("Oroville Dam spillway damage", "2017"), true);
  assert.equal(on("Oroville Dam spillway damage"), true);
  assert.equal(on("Vajont Dam 60th Anniversary (8062016)", "2023", { mustSay: [] }), false);
  assert.equal(on("1963 Events montage 16-grid version", "", { mustSay: [] }), false);
  assert.equal(on("HAER CA-298 (sheet 1 of 18) - Los Angeles Aqueduct", "", "st-francis-dam"), false);
  assert.equal(on("HAER CA-298 (sheet 14 of 18) - Los Angeles Aqueduct", "", "st-francis-dam"), true);
});

// Down 3 (25 Dec): pictures cut out of public-domain reports, listed as data (engine/data/report-pictures.json).
import { pickAssets, reportPicks } from "./build-bank.mjs";
import { BANK_TOPICS } from "../engine/src/topic-banks.mjs";
test("a listed report picture names its page and its report, passes the topic's wall, and is nobody else's", async () => {
  const topic = BANK_TOPICS.find((t) => t.id === "silver-bridge");
  const rows = await reportPicks("silver-bridge");
  const assets = pickAssets({ ...topic, picks: rows });
  assert.ok(assets.length >= 30);
  assert.equal(new Set(assets.map((a) => a.id)).size, assets.length);
  assert.equal(new Set(assets.map((a) => a.sourceUrl)).size, assets.length);
  for (const a of assets) {
    assert.match(a.fileUrl, /#page=\d+(&turn=90)?$/); // a page printed sideways is marked to turn
    assert.equal(a.source, "report");
    assert.ok(a.crop.length === 4 && a.crop[0] < a.crop[2] && a.crop[1] < a.crop[3], a.title);
    assert.ok(assetOnTopic(a, topic), a.title);
  }
  assert.equal(assetOnTopic({ title: "Gallipolis, Ohio, main street 1943" }, topic), false, "another town");
  assert.equal(assetOnTopic({ title: "Eyebar bridge over another river" }, topic), false, "another bridge");
  assert.deepEqual(await reportPicks("no-such-topic"), []);
});

import { capElsewhere } from "./build-bank.mjs";
test("another structure of the story cannot drown a subject that has pictures of its own", () => {
  const own = Array.from({ length: 40 }, (_, i) => ({ id: `own${i}` }));
  const other = Array.from({ length: 50 }, (_, i) => ({ id: `m${i}`, elsewhere: "Morganza Spillway" }));
  const list = [...own, ...other];
  assert.equal(capElsewhere(list, new Set(["m49"])), 37);
  assert.equal(list.length, 53);
  assert.ok(list.some((a) => a.id === "m49"), "a hand-picked one stays");
  const poor = [...own.slice(0, 5), ...other];
  assert.equal(capElsewhere(poor), 0, "a subject with little of its own keeps them");
  // The event's own year always stays; the places go first to the flood, then to views of the place.
  const views = Array.from({ length: 20 }, (_, i) => ({ id: `v${i}`, elsewhere: "Morgan City", title: "Floodway opening, a restaurant", year: "2019" }));
  const mixed = [...own, ...views, { id: "wet", elsewhere: "Morgan City", title: "Theatre, a flooded street", year: "1927" }, { id: "own-year", elsewhere: "Morgan City", title: "Mud wall", year: "1973" }];
  assert.equal(capElsewhere(mixed, new Set(), { year: "1973" }), 9);
  assert.ok(["wet", "own-year"].every((id) => mixed.some((a) => a.id === id)));
});

test("Teton's report pictures: their own wall, a sideways page marked for turning", async () => {
  const topic = BANK_TOPICS.find((t) => t.id === "teton-dam");
  const assets = pickAssets({ ...topic, picks: await reportPicks("teton-dam") });
  assert.ok(assets.length >= 50);
  assert.equal(new Set(assets.map((a) => a.id)).size, assets.length);
  for (const a of assets) assert.ok(assetOnTopic(a, topic), a.title);
  assert.ok(assets.some((a) => /#page=413&turn=90$/.test(a.fileUrl)));
  assert.ok(assets.some((a) => /#page=412$/.test(a.fileUrl)), "an upright page is not turned");
});

test("teton dam refuses the 1872 survey views and the old paintings of another Teton River", () => {
  assert.equal(assetOnTopic({ title: "1872 View on the Teton River. Teton County, Wyoming. 1872.", year: "1872" }, "teton-dam"), false);
  assert.equal(assetOnTopic({ title: "Beggar's Dance, Mouth of Teton River" }, "teton-dam"), false);
  assert.equal(assetOnTopic({ title: "Teton Dam embankment under construction, April 1975", year: "1975" }, "teton-dam"), true);
});

/** A 360x480 page: paper, then what `draw` puts on it. @param {(set: (x: number, y: number, v: number) => void) => void} draw */
const page = (draw) => { const g = Buffer.alloc(360 * 480, 230); draw((x, y, v) => { g[y * 360 + x] = v; }); return g; };

test("a page of print is told from a drawing and from a photograph on a page", () => {
  const text = page((set) => { for (let line = 0; line < 30; line += 1) for (let x = 40; x < 320; x += 8) for (let dy = 0; dy < 5; dy += 1) for (let dx = 0; dx < 4; dx += 1) set(x + dx, 40 + line * 13 + dy, 20); });
  const drawing = page((set) => { for (let x = 20; x < 340; x += 1) { set(x, 60, 20); set(x, 400, 20); } for (let y = 60; y < 400; y += 1) { set(20, y, 20); set(339, y, 20); } });
  const photo = page((set) => { for (let y = 100; y < 300; y += 1) for (let x = 60; x < 300; x += 1) set(x, y, 90); });
  assert.equal(printedPage(text), true);
  assert.equal(printedPage(drawing), false);
  assert.equal(printedPage(photo), false);
  assert.equal(printedPage(page(() => {})), true);
  assert.equal(printedPage(Buffer.alloc(360 * 480, 15)), false, "a night view is not paper");
});

test("the owner's library files are not counted as usable pictures", () => {
  const real = { title: "Teton Dam breaking, June 1976", year: "1976" };
  assert.equal(usableCount([real, { ...real, library: "owner" }], "teton-dam"), 1);
});

test("the same bytes under two names are kept once, the hand-picked row winning", () => {
  const rows = [{ id: "a", sha1: "1" }, { id: "b", sha1: "1" }, { id: "c", sha1: "2" }, { id: "d" }, { id: "e" }];
  assert.deepEqual(onceOnly(rows).map((r) => r.id), ["a", "c", "d", "e"]);
  assert.deepEqual(onceOnly(rows, new Set(["b"])).map((r) => r.id), ["b", "c", "d", "e"]);
});

test("no page or plate of a report is listed twice for a topic", async () => {
  const { readFile } = await import("node:fs/promises");
  const data = JSON.parse(await readFile(new URL("../engine/data/report-pictures.json", import.meta.url), "utf8"));
  for (const topic of Object.keys(data.topics)) {
    const rows = await reportPicks(topic, data);
    const areas = rows.map((r) => ({ page: r[1], crop: r[4] }));
    for (const [i, a] of areas.entries()) for (const b of areas.slice(i + 1)) {
      if (a.page !== b.page) continue;
      const w = Math.min(a.crop[2], b.crop[2]) - Math.max(a.crop[0], b.crop[0]), h = Math.min(a.crop[3], b.crop[3]) - Math.max(a.crop[1], b.crop[1]);
      const small = Math.min(...[a, b].map((x) => (x.crop[2] - x.crop[0]) * (x.crop[3] - x.crop[1])));
      assert.ok(w <= 0 || h <= 0 || w * h < small / 2, `${topic}: ${a.page} is listed twice (${a.crop} and ${b.crop})`);
    }
  }
});

test("a grown bank downloads only what it does not hold: by id, by hash, by a photograph's page", () => {
  const stored = [
    { id: "a1", sha1: "h1", file: "a1.jpg", sourceUrl: "https://c/p1", kind: "photo" },
    { id: "clip1", file: "c1.mp4", sourceUrl: "https://ia/film", kind: "footage" },
  ];
  const candidates = [
    { id: "a1", kind: "photo" },
    { id: "b2", sha1: "h1", kind: "photo" },
    { id: "b3", sourceUrl: "https://c/p1", kind: "photo" },
    { id: "clip2", sourceUrl: "https://ia/film", kind: "footage" },
    { id: "new", sourceUrl: "https://c/p9", kind: "photo" },
  ];
  assert.deepEqual(notStored(candidates, stored).map((a) => a.id), ["clip2", "new"]);
});

test("a grown bank keeps stored assets once, with a file, of the event", () => {
  const topic = { id: "deepwater-horizon", title: "Deepwater Horizon", aliases: ["deepwater horizon"], mustSay: ["deepwater horizon"] };
  const ok = { id: "x", file: "x.jpg", title: "Deepwater Horizon on fire", caption: "", topic: topic.id };
  const kept = storedStillUsable([ok, { ...ok }, { id: "y", title: "no file" }, { id: "o", file: "o.jpg", library: "owner", title: "anything" }], topic);
  assert.deepEqual(kept.map((a) => a.id), ["x", "o"]);
});

test("film topics grow to GROW_MOST; the rest keep the limit; --most wins", () => {
  assert.equal(growMost({ limit: 400 }, { id: "deepwater-horizon" }), GROW_MOST);
  assert.equal(growMost({ limit: 400 }, { id: "hoover-dam" }), 400);
  assert.equal(growMost({ limit: 400, most: 600 }, { id: "hoover-dam" }), 600);
});
