import { test } from "node:test";
import assert from "node:assert/strict";
import { archiveFilmFile, filmParts, FILM_PARTS, nasaVideoSize, toPick, internetArchiveProvider, orderArchiveFilms, archiveDrama } from "../src/film-media.mjs";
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

/** The archive's real answer to "Johnstown Flood" and its Deepwater fire film (read 24 Dec 2026; personal lists and long texts cut). */
const JOHNSTOWN = [
  {"collection": ["living_new_deal_project", "ephemera"], "creator": "Federal Works Agency. Work Projects Administration", "description": "On flood relief operations of the Works Progress Administration (WPA) in Pennsylvania. Flood-damaged goods are shoveled out of stores in Sharpsburg. Debris and mud are cleaned from streets and dumped in the Allegheny River. Safety instructions are posted on telephone poles in McKees Rocks. Water is ", "identifier": "FloodSpecialPennsylvania1936", "licenseurl": "http://creativecommons.org/publicdomain/mark/1.0/", "subject": ["Floods", "Motion pictures", "Pennsylvania", "Salvation Army", "Living New Deal"], "title": "Flood Special Pennsylvania 1936", "year": 1936},
  {"collection": ["silent_films", "short_films", "feature_films", "moviesandfilms"], "creator": "Paul Schumann", "description": "At the first news of the disaster by cyclone and tidal wave that devastated Galveston on Saturday, Sept. 8th, 1900, we (Thomas Edison Films) equipped a party of photographers and sent them by special train to the scene of the ruins. Arriving at the scene of desolation shortly after the storm had swe", "identifier": "GalvestonHurricaneAndTidalWaveOf1900", "licenseurl": "http://creativecommons.org/licenses/by-nc-nd/3.0/", "subject": ["Galveston", "1900", "storm", "hurricane", "damage", "Edison"], "title": "Galveston Hurricane and Tidal Wave of 1900"},
  {"collection": ["opensource_movies", "community"], "creator": "Charles Guggenheim", "description": "The Johnstown Flood is a 1989 American short documentary film directed by Charles Guggenheim about the Johnstown Flood. David McCullough, author of the 1968 book, The Johnstown Flood, hosted the film. The film won the Oscar at the 62nd Academy Awards for Documentary Short Subject.", "identifier": "johnstown-flood-1989-charles-guggenheim", "licenseurl": "https://creativecommons.org/publicdomain/zero/1.0/", "subject": ["johnstown", "flood", "documentary", "charles guggenheim", "johnstown flood"], "title": "Johnstown Flood, The (1989, Charles Guggenheim)", "year": 1989},
  {"collection": ["FedFlix", "usgovfilms", "newsandpublicaffairs"], "creator": "Department of Defense", "description": "Department of Defense PIN 30128 THE BIG PICTURE - THEY WERE THERE ARMY ROLE IN CIVIL DISASTER SINCE BEGINNING OF THE 2OTH CENTURY - JOHNSTOWN FLOOD, SAN FRANCISCO EARTHQUAKE AND MORE RECENT HOLOCAUSTS.", "identifier": "gov.dod.dimoc.30128", "licenseurl": "http://creativecommons.org/publicdomain/zero/1.0/", "subject": ["dod.gov", "public.resource.org"], "title": "THE BIG PICTURE - THEY WERE THERE", "year": 1960},
  {"collection": ["opensource_movies"], "creator": "Irving Cummings", "description": "The Johnstown Flood (1926) by Irving Cummings", "identifier": "the-johnstown-flood-1926-by-irving-cummings", "licenseurl": "https://creativecommons.org/publicdomain/mark/1.0/", "subject": "films", "title": "The Johnstown Flood (1926)", "year": 1926},
  {"collection": ["feature_films_unsorted", "feature_films", "moviesandfilms"], "creator": "Connie Rasinski", "description": "Re-enactment of the famous May 31, 1889 Johnstown, Pennsylvania flood where the dam broke and flooded out an entire town! In this version, the town is occupied by mice and dogs. But Mighty Mouse comes to the rescue after drinking a bottle of \"Atomic Energy.\" He reverses the flood waters and puts eve", "identifier": "the-johnstown-flood-1946", "licenseurl": "https://creativecommons.org/publicdomain/mark/1.0/", "subject": "The Johnstown Flood (1946)", "title": "The Johnstown Flood (1946)", "year": 1946},
  {"collection": ["opensource_movies", "community"], "creator": "United States Coast Guard", "description": "Ownership: Information presented on this web site (uscg.mil) in the non-logged in domain is considered public information and may be distributed or copied. Generally speaking, works created by U.S. Government employees are not eligible for copyright protection in the United States. See Circular 1 \"C", "identifier": "DeepwaterHorizonFire", "licenseurl": "http://creativecommons.org/licenses/publicdomain/", "subject": ["Deepwater Horizon Fire", "gulf oil spill"], "title": "Deepwater Horizon Fire"},
];

test("an acted flood is never footage of the flood: the 1926 drama is refused at the source, the factual films stay", async () => {
  const refused = JOHNSTOWN.filter(archiveDrama).map((d) => d.identifier);
  assert.ok(refused.includes("the-johnstown-flood-1926-by-irving-cummings"));
  assert.ok(refused.includes("the-johnstown-flood-1946"));
  for (const id of ["johnstown-flood-1989-charles-guggenheim", "FloodSpecialPennsylvania1936", "gov.dod.dimoc.30128", JOHNSTOWN[JOHNSTOWN.length - 1].identifier]) assert.ok(!refused.includes(id), id);
  assert.equal(archiveDrama({ title: "The Flood", description: "Drama starring Jane Doe, directed by John Doe" }), true);
  assert.equal(archiveDrama({ title: "Hindenburg Disaster (1937)", description: "Newsreel of the crash" }), false);
  // The place it held goes to the next factual hit, and its files are never asked for.
  const asked = /** @type {string[]} */ ([]);
  const next = { identifier: "next-factual", title: "Johnstown Flood relief newsreel", collection: ["prelinger"] };
  const get = async (/** @type {string} */ url) => {
    if (url.includes("advancedsearch")) return { ok: true, status: 200, json: async () => ({ response: { docs: [...JOHNSTOWN.slice(0, -1), next] } }) };
    asked.push(decodeURIComponent(url.split("/").pop() ?? ""));
    return { ok: true, status: 200, json: async () => ({ files: [] }) };
  };
  await internetArchiveProvider({ fetch: /** @type {any} */ (get) }).search("Johnstown Flood", "video");
  assert.equal(asked.length, 4);
  assert.ok(asked.includes("next-factual") && !asked.some((id) => refused.includes(id)), asked.join(", "));
});
