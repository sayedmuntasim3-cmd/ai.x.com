import test from "node:test";
import assert from "node:assert/strict";
import { AI_KIND, aiPictureCount, downloadFile, foldersForTopic, isAiName, isPrivateListing, libraryAsset, listFolder, needsAiDisclosure, libraryNameWords, parseFolderListing, wantsIllustration } from "../src/owner-library.mjs";
import { assetOnTopic, bankMediaResult, bankProvider, qualityOk } from "../src/topic-banks.mjs";
import { classifyLicense } from "../src/documentary-media-fetch.mjs";
import { uploadKit } from "../src/upload-kit.mjs";

const page = (rows) => `<html>${rows.map((r) => `<div class="flip-entry"><a href="${r.folder ? `https://drive.google.com/drive/folders/${r.id}` : `https://drive.google.com/file/d/${r.id}/view?usp=drive_web`}"><div class="flip-entry-info"><div class="flip-entry-title">${r.name}</div></div></a></div>`).join("")}</html>`;
const res = (body, status = 200, headers = {}) => new Response(body, { status, headers });

test("listing parser: files, folders, names", () => {
  const rows = parseFolderListing(page([{ id: "AAAAAAAAAA1", name: "Meta_AI_walkway &amp; crowd.png" }, { id: "BBBBBBBBBB2", name: "Sub", folder: true }]));
  assert.deepEqual(rows.map((r) => [r.id, r.name, r.folder]), [["AAAAAAAAAA1", "Meta_AI_walkway & crowd.png", false], ["BBBBBBBBBB2", "Sub", true]]);
});

test("a private folder is detected and listFolder says so", async () => {
  assert.equal(isPrivateListing(401, ""), true);
  const out = await listFolder("1QyqWAWABNgkocxK4oPDHSKcQB3dS6fRi", { fetch: async () => res("nope", 401) });
  assert.equal(out.private, true);
  assert.equal(out.files.length, 0);
});

test("listFolder recurses into subfolders and keeps pictures and clips only", async () => {
  const pages = {
    ROOTROOTROOT: page([{ id: "SUBSUBSUB01", name: "Sub", folder: true }, { id: "FILEFILE001", name: "a.jpg" }, { id: "DOCDOCDOC01", name: "notes.txt" }]),
    SUBSUBSUB01: page([{ id: "FILEFILE002", name: "Meta_AI_b.png" }, { id: "CLIPCLIP001", name: "Meta_AI_crack_01.mp4" }]),
  };
  const out = await listFolder("ROOTROOTROOT", { fetch: async (u) => res(pages[new URL(u).searchParams.get("id")] ?? "", 200) });
  assert.deepEqual(out.files.map((f) => f.id).sort(), ["CLIPCLIP001", "FILEFILE001", "FILEFILE002"]);
  assert.equal(out.files.find((f) => f.id === "CLIPCLIP001").video, true);
  assert.equal(out.private, false);
});

test("download follows the confirm page and honours the cap", async () => {
  const confirm = `<form id="download-form" action="https://drive.usercontent.google.com/download" method="get"><input type="hidden" name="id" value="X1"><input type="hidden" name="confirm" value="t"></form>`;
  const calls = [];
  const f = async (u) => { calls.push(u); return calls.length === 1 ? res(confirm, 200, { "content-type": "text/html" }) : res(Buffer.alloc(100, 1), 200, { "content-type": "image/png" }); };
  const buf = await downloadFile("X1", { fetch: f });
  assert.equal(buf.length, 100);
  assert.match(calls[1], /confirm=t/);
  assert.equal(await downloadFile("X1", { fetch: async () => res(Buffer.alloc(500), 200, { "content-type": "image/png" }), maxBytes: 100 }), null);
});

test("category -> folders is data; a topic can name its own", () => {
  const lib = { defaultCategories: ["a"], categories: { a: { folders: ["F1"] }, b: { folders: ["F2", "F3"] } } };
  assert.deepEqual(foldersForTopic({}, lib).map((x) => x.folderId), ["F1"]);
  assert.deepEqual(foldersForTopic({ libraryCategories: ["b"] }, lib).map((x) => x.folderId), ["F2", "F3"]);
});

test("Meta_AI files are ai-illustration, never real archive; the licence is the owner's", () => {
  assert.equal(isAiName("Meta_AI_x.png"), true);
  assert.equal(isAiName("walkway.jpg"), false);
  const ai = libraryAsset({ id: "F1", name: "Meta_AI_collapsed_walkway_3.png" }, { category: "c", folderId: "x" }, { width: 1024, height: 1024 }, ["walkway"]);
  assert.equal(ai.kind, AI_KIND);
  assert.equal(ai.aiGenerated, true);
  assert.equal(libraryNameWords("Meta_AI_collapsed_walkway_3.png"), "collapsed walkway");
  const real = libraryAsset({ id: "F2", name: "bridge.jpg" }, { category: "c", folderId: "x" }, { width: 2000, height: 1000 });
  assert.equal(real.kind, "photo");
  assert.equal(needsAiDisclosure([real]), false);
  assert.equal(needsAiDisclosure([real, ai]), true);
  assert.equal(aiPictureCount([{ pick: { id: "topic-bank:t:owner-ai-F1" } }, { pick: { id: "topic-bank:t:owner-F2" } }]), 1);
  assert.equal(classifyLicense(bankMediaResult({ ...ai, width: 1280 }, { topic: "t" })).allowed, true);
});

test("owner pictures pass mustSay but stay out of real-archive trust; AI ones only serve reconstruction shots, never Quran", async () => {
  const topic = { id: "hyatt", title: "Hyatt Regency walkway collapse", mustSay: ["hyatt"] };
  const ai = { ...libraryAsset({ id: "F1", name: "Meta_AI_collapsed_walkway.png" }, { category: "c", folderId: "x" }, { width: 1280, height: 720 }, ["collapsed building"]) };
  const real = { ...libraryAsset({ id: "F2", name: "steel_beam_crack.jpg" }, { category: "c", folderId: "x" }, { width: 1600, height: 900 }, ["steel beam"]) };
  assert.equal(assetOnTopic(ai, topic), true);
  assert.equal(qualityOk(ai), true);
  assert.equal(bankMediaResult(real, { topic: "hyatt" }).bankTrusted, false);
  const p = bankProvider({ topic: "hyatt", manifest: { topic: "hyatt", assets: [ai, real] }, index: [{ id: "hyatt" }] });
  const ids = async (q) => (await p.search(q, "image")).map((r) => r.id);
  assert.equal((await ids("steel beam crack")).some((i) => i.includes("owner-ai-")), false);
  assert.equal((await ids("steel beam crack")).some((i) => i.includes("owner-F2")), true);
  assert.equal((await ids("reconstruction of the collapsed walkway")).some((i) => i.includes("owner-ai-")), true);
  const q = bankProvider({ topic: "hyatt", filmText: "Quran recitation surah", manifest: { topic: "hyatt", assets: [ai] }, index: [{ id: "hyatt" }] });
  assert.equal((await q.search("reconstruction of the collapsed walkway", "image")).length, 0);
  assert.equal(wantsIllustration("a diagram of the load path"), true);
  assert.equal(wantsIllustration("firefighters at the scene"), false);
});

test("the upload kit adds the altered/synthetic disclosure when AI pictures appear", () => {
  const scenes = [{ start: 0, end: 20, narration: "In 1981 a walkway fell." }, { start: 20, end: 60, narration: "It took 114 lives." }, { start: 60, end: 120, narration: "Engineers asked why." }];
  const kit = uploadKit({ topic: "Hyatt walkway", scenes, durationSeconds: 120, aiIllustrations: 2 });
  assert.match(kit.description, /Altered or synthetic content: 2 illustration/);
  assert.match(kit.aiNote, /Altered or synthetic content/);
  assert.doesNotMatch(uploadKit({ topic: "Hyatt walkway", scenes, durationSeconds: 120 }).description, /AI-generated reconstructions/);
});

test("owner Meta AI clips are footage-kind, disclosed, serve any matching shot but never Quran", async () => {
  const clip = libraryAsset({ id: "C1", name: "Meta_AI_steel_beam_crack_01.mp4", video: true }, { category: "c", folderId: "x" }, { width: 1280, height: 720, durationSeconds: 10 }, ["steel beam crack"]);
  assert.equal(clip.kind, "ai-clip");
  assert.equal(clip.aiGenerated, true);
  assert.equal(needsAiDisclosure([clip]), true);
  const p = bankProvider({ topic: "hyatt", manifest: { topic: "hyatt", assets: [clip] }, index: [{ id: "hyatt" }] });
  const hits = await p.search("steel beam crack", "video");
  assert.equal(hits.length > 0, true);
  assert.equal(hits[0].aiGenerated, true);
  const q = bankProvider({ topic: "hyatt", filmText: "Quran recitation surah", manifest: { topic: "hyatt", assets: [clip] }, index: [{ id: "hyatt" }] });
  assert.equal((await q.search("steel beam crack", "video")).length, 0);
});

test("matchReels: one reel per prompt first, second takes after, missing prompts listed", async () => {
  const { matchReels } = await import("../src/owner-library.mjs");
  const reels = [{ n: 1, words: "dam night wide", scene: "a" }, { n: 2, words: "flood canyon", scene: "b" }, { n: 3, words: "tombstone dawn", scene: "c" }];
  const sims = { R1: [0.31, 0.22, 0.1], R2: [0.30, 0.29, 0.1], R3: [0.29, 0.1, 0.05], R4: [0.1, 0.12, 0.11] };
  const m = matchReels(sims, reels);
  assert.equal(m.byReel.R1.n, 1);
  assert.equal(m.byReel.R2.n, 2); // prompt 1 was taken by the closer reel, so R2 gets its next best
  assert.equal(m.byReel.R3.n, 1);
  assert.equal(m.byReel.R3.variant, true);
  assert.deepEqual(m.matched, [1, 2]);
  assert.deepEqual(m.missing, [3]);
  assert.deepEqual(m.unmatched, ["R4"]);
});

test("a matched reel is named by its prompt's words, not its random Meta AI name", () => {
  const a = libraryAsset({ id: "X1", name: "Meta_AI_AQPzKNwbxjm_20261219_101010.mp4", video: true }, { category: "engineering", folderId: "F" }, { durationSeconds: 10 }, ["dam"], { words: "st francis dam night wide", scene: "Wide shot at night of a dam" });
  assert.equal(a.title, "st francis dam night wide");
  assert.equal(a.caption, "Wide shot at night of a dam");
  assert.ok(a.keywords.includes("francis"));
  assert.equal(a.kind, "ai-clip");
  assert.equal(a.aiGenerated, true);
});

test("harvest: reels in a manifest folder get their prompt by look; a report is written", async () => {
  const { matchOwnerReels } = await import("../../scripts/owner-library-harvest.mjs");
  const { mkdtemp, writeFile: wf, readFile: rf } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = await mkdtemp(join(tmpdir(), "reels-"));
  await wf(join(dir, "m.json"), JSON.stringify({ name: "m", reels: [{ n: 1, words: "dam night", scene: "dam at night" }, { n: 2, words: "flood", scene: "a flood" }] }));
  const got = [{ f: { id: "A", name: "Meta_AI_x.mp4", video: true }, where: { folderId: "F1" }, file: "a.jpg" }, { f: { id: "B", name: "Meta_AI_y.mp4", video: true }, where: { folderId: "OTHER" }, file: "b.jpg" }];
  const out = await matchOwnerReels(got, { reelManifests: { note: "x", F1: "m.json" } }, { cache: dir, dir, sims: async (items) => Object.fromEntries(items.map((i) => [i.id, [0.3, 0.1]])) });
  assert.equal(out.A.words, "dam night");
  assert.equal(out.B, undefined);
  const rep = JSON.parse(await rf(join(dir, "reel-report-m.json"), "utf8"));
  assert.deepEqual(rep.missing, [2]);
});

test("a 0-byte file on the Drive is refused", async () => {
  const empty = /** @type {any} */ (async () => new Response(new Uint8Array(0), { headers: { "content-type": "image/jpeg" } }));
  assert.equal(await downloadFile("abcdefghij12", { fetch: empty }), null);
});
