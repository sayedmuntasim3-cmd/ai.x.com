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
