import { test } from "node:test";
import assert from "node:assert/strict";
import { archiveFilmFile, filmParts, FILM_PARTS, nasaVideoSize, toPick, internetArchiveProvider, orderArchiveFilms } from "../src/film-media.mjs";
import { minWidthFor, MIN_ARCHIVE_VIDEO_WIDTH, MIN_VIDEO_WIDTH, fetchShotMedia, createRateLimiter } from "../src/documentary-media-fetch.mjs";

test("stage 4: a real archive's clip needs 640 px, stock keeps 1080p (Teton probe: the 1976 film of the event is 640x480)", () => {
  assert.equal(minWidthFor({ source: "internet-archive" }, "video"), MIN_ARCHIVE_VIDEO_WIDTH);
  assert.equal(minWidthFor({ source: "nasa" }, "video"), 640);
  assert.equal(minWidthFor({ source: "pixabay" }, "video"), MIN_VIDEO_WIDTH);
  assert.equal(minWidthFor({ source: "internet-archive" }, "image"), 1600);
});

test("stage 4: fetchShotMedia keeps a 640x480 public-domain film and still drops a 1280 px stock clip", async () => {
  const mk = (id, items) => ({ id, layer: 1, kinds: ["video"], rate: { capacity: 99, windowSeconds: 1 }, async search() { return items; } });
  const ia = mk("internet-archive", [{ id: "internet-archive:a", source: "internet-archive", mediaType: "video", title: "Teton Dam", mediaUrl: "https://archive.org/download/a/a.mp4", previewUrl: "x", width: 640, height: 480, license: "Public Domain (Internet Archive collection: prelinger)", licenseUrl: "https://archive.org/details/a" }]);
  const px = mk("pixabay", [{ id: "pixabay:video:1", source: "pixabay", mediaType: "video", title: "dam", mediaUrl: "https://x/1.mp4", previewUrl: "x", width: 1280, height: 720 }]);
  const r = await fetchShotMedia({ shotId: "s", query: "Teton Dam", kind: "video" }, { providers: [ia, px], limiter: createRateLimiter(), minCandidates: 9, verifyItem: async () => true });
  assert.deepEqual(r.candidates.map((c) => c.id), ["internet-archive:a"]);
});

test("stage 4: an archive film becomes parts along its own frames, titles and credits left out", () => {
  const files = [1, 57, 114, 174, 234, 294, 354, 414, 474, 534, 594, 654, 714, 774, 834, 894, 954, 1014, 1074, 1134, 1194, 1254].map((s) => ({ name: `x.thumbs/One Saturday Morning_${String(s).padStart(6, "0")}.jpg`, format: "Thumbnail" }));
  const parts = filmParts(files, 1268.65);
  assert.equal(parts.length, FILM_PARTS);
  assert.ok(parts[0].at >= 50 && parts.at(-1).at <= 1268.65 * 0.95);
  assert.deepEqual(filmParts(files, 60), [], "a one-minute clip is one shot");
  assert.deepEqual(filmParts([], 1268), []);
});

test("stage 4: the archive file under the render's size limit is used, not the 1385 MB master", () => {
  const f = archiveFilmFile([{ name: "a.HD.mp4", width: 1920, height: 1080, size: "1385000000" }, { name: "a.HD.ia.mp4", width: 854, height: 480, size: "71000000" }]);
  assert.equal(f.name, "a.HD.ia.mp4");
  assert.equal(archiveFilmFile([{ name: "b.mp4", width: 640, height: 480 }]).name, "b.mp4");
});

test("stage 4: the Internet Archive provider gives a film's parts with their in-points; the pick keeps the window", async () => {
  const thumbs = [1, 114, 234, 354, 474, 594].map((s) => ({ name: `one.thumbs/One Saturday Morning (1976 Teton Dam disaster)_${String(s).padStart(6, "0")}.jpg`, format: "Thumbnail" }));
  const meta = { files: [{ name: "One Saturday Morning (1976 Teton Dam disaster).mp4", format: "h.264", width: "640", height: "480", length: "1268.65", size: "126000000" }, ...thumbs] };
  const fetch = async (url) => ({ ok: true, json: async () => (String(url).includes("advancedsearch") ? { response: { docs: [{ identifier: "one", title: "One Saturday Morning (1976 Teton Dam disaster)", collection: ["prelinger"] }] } } : meta) });
  const got = await internetArchiveProvider({ fetch }).search("Teton Dam", "video");
  assert.equal(got.length, 5);
  assert.equal(got[0].id, "internet-archive:one@114");
  assert.equal(got[0].window.sourceIn, 114);
  assert.match(got[0].previewUrl, /\/download\/one\/one\.thumbs\/One%20Saturday%20Morning%20\(1976%20Teton%20Dam%20disaster\)_000114\.jpg$/);
  assert.equal(got[0].width, 640);
  const pick = toPick({ ...got[0], rights: { licenseId: "PUBLIC-DOMAIN", reason: "pd" } });
  assert.deepEqual(pick.window, { sourceIn: 114 });
});

test("stage 4: a NASA clip's size and length come from its metadata.json", () => {
  assert.deepEqual(nasaVideoSize({ "QuickTime:ImageWidth": 1920, "QuickTime:ImageHeight": 1080, "QuickTime:Duration": "0:03:21" }), { width: 1920, height: 1080, durationSeconds: 201 });
  assert.equal(nasaVideoSize({}), null);
});

test("the archive's films of the event are opened before hearings, dramas, second copies and a modern uploader's claim", () => {
  const docs = [
    { identifier: "hearing", title: "Local Impact of Deepwater Horizon Oil Spill", creator: "Committee on Energy and Commerce" },
    { identifier: "cam", title: "deepwater horizon oil catastrophe cam", creator: "british petroleum", year: "2010", collection: ["opensource_movies"] },
    { identifier: "drama", title: "The Deepwater Horizon (2016)", collection: ["opensource_movies"] },
    { identifier: "nasa", title: "NASA Looks Back at Gulf Oil Spill", collection: ["nasa"], year: "2011" },
    { identifier: "fire", title: "Deepwater Horizon Fire", creator: "United States Coast Guard", collection: ["opensource_movies"] },
    { identifier: "copy", title: "Deepwater Horizon fire", creator: "United States Coast Guard" },
  ];
  assert.deepEqual(orderArchiveFilms(docs, "Deepwater Horizon").map((d) => d.identifier), ["fire", "nasa", "cam", "copy", "hearing", "drama"]);
  assert.equal(orderArchiveFilms(docs, "").length, docs.length, "nothing is ever dropped");
  assert.deepEqual(orderArchiveFilms([{ title: "A" }, { title: "B" }], "zzz").map((d) => d.title), ["A", "B"], "equal hits keep the archive's order");
});

test("a film far down the archive's list is the one opened, with no more films opened than before", async () => {
  const docs = [...Array.from({ length: 29 }, (_, i) => ({ identifier: `h${i}`, title: `Teton Dam Hearing Part ${i}`, licenseurl: "https://creativecommons.org/publicdomain/zero/1.0/" })), { identifier: "real", title: "Teton Dam failure", creator: "Bureau of Reclamation", licenseurl: "https://creativecommons.org/publicdomain/mark/1.0/" }];
  const opened = []; let rows = 0;
  const fetch = async (/** @type {string} */ url) => {
    if (url.includes("advancedsearch")) { rows = Number(new URL(url).searchParams.get("rows")); return Response.json({ response: { docs: docs.slice(0, rows) } }); }
    if (url.includes("/metadata/")) { opened.push(decodeURIComponent(url.split("/metadata/")[1])); return Response.json({ files: [{ name: "a.mp4", format: "h.264", width: "1280", height: "720", length: "60" }] }); }
    return Response.json({});
  };
  await internetArchiveProvider({ fetch }).search("Teton Dam", "video");
  assert.ok(rows >= 30);
  assert.equal(opened[0], "real");
  assert.equal(opened.length, 4);
});
