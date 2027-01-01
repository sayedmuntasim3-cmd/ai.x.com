// The whole ranking pass, from the run folder to the pick on each shot: saved records in place of the archives and a small stand-in for
// OpenCLIP. On 1 Jan 2027 a name used before it existed stopped this pass in five films while every part of it had green tests.
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { scorecard } from "../../engine/src/film-score.mjs";
import { rankFailed, rerankRun } from "./rerank.mjs";

const LINES = [
  ["SC0001", "The Sunshine Skyway Bridge crossed Tampa Bay in Florida.", "the old bridge"],
  ["SC0002", "In May 1980 a cargo ship struck the Sunshine Skyway Bridge.", "a cargo ship"],
  ["SC0003", "Cars stopped at the broken edge of the roadway.", "broken roadway"],
];
/** @param {string} id @param {string} title @param {string} date */
const record = (id, title, date) => ({ id: `wikimedia:${id}`, source: "wikimedia", mediaType: "image", title, date, width: 3000, height: 2000, mediaUrl: `https://upload.example/${id}.jpg`, previewUrl: `https://upload.example/${id}-p.jpg`, sourcePageUrl: `https://commons.wikimedia.org/wiki/File:${id}.jpg`, license: "Public domain", licenseUrl: "https://creativecommons.org/publicdomain/mark/1.0/", durationSeconds: null, attributionRequired: false, restrictions: null, creator: "State of Florida" });
const RECORDS = [
  record("old", "Sunshine Skyway Bridge, Tampa Bay, 1970", "1970"),
  record("aerial", "Sunshine Skyway Bridge disaster, aerial view, 1980", "1980-05-10"),
  record("edge", "Broken roadway of the Sunshine Skyway Bridge with a car at the edge, 1980", "1980-05-10"),
  record("ship", "Cargo ship Summit Venture at the Sunshine Skyway Bridge, 1980", "1980-05-09"),
];

/** A run folder as the film's plan leaves it. */
function runFolder() {
  const dir = mkdtempSync(join(tmpdir(), "rerank-run-"));
  const put = (/** @type {string} */ n, /** @type {any} */ v) => writeFileSync(join(dir, n), JSON.stringify(v));
  /** @type {any[]} */ const words = [];
  const shots = LINES.map(([scene, text, subject], i) => {
    const w = text.split(" ");
    w.forEach((t, k) => words.push({ text: t, start: i * 5 + (k * 4.8) / w.length, end: i * 5 + ((k + 1) * 4.8) / w.length }));
    return { id: `${scene}-1`, scene, beat: `B00${i + 1}`, start: i * 5, end: i * 5 + 5, seconds: 5, type: "live-video", rung: "R2", subject, era: "", place: "" };
  });
  put("shots.json", { genre: "disaster", world: {}, shots });
  put("words.json", { language: "en", words });
  put("beats.json", { world: {}, beats: shots.map((s, i) => ({ id: s.beat, from: s.scene, to: s.scene, start: s.start, end: s.end, words: LINES[i][1] })) });
  put("media-C1.json", { chapter: "C1", providers: [], repeatWindowSeconds: 90, shots: [] });
  put("topic-seed.json", { title: "Sunshine Skyway Bridge", year: 1980 });
  const clip = join(dir, "clip.mjs");
  writeFileSync(clip, `#!${process.execPath}
import { readFileSync, writeFileSync } from "node:fs";
const [, , , , ask, answer] = process.argv, req = JSON.parse(readFileSync(ask, "utf8"));
const words = (s) => new Set(String(s).toLowerCase().match(/[a-z]{4,}/g) ?? []);
const title = ${JSON.stringify(Object.fromEntries(RECORDS.map((r) => [r.id, r.title])))};
const like = (a, b) => 0.15 + 0.05 * [...words(a)].filter((w) => words(b).has(w)).length;
writeFileSync(answer, JSON.stringify({ model: "stand-in", texts: req.texts.length, cached: 0, computed: req.images.length, unseen: 0, unseen_hosts: {}, timings: {},
  images: Object.fromEntries(req.images.map((im, i) => [im.id, { ok: true, phash: (BigInt("0x9e3779b97f4a7c15") * BigInt(i * 7 + 1) % (1n << 64n)).toString(16).padStart(16, "0"), sharp: 300, sha256: im.id }])),
  sim: Object.fromEntries(req.images.map((im) => [im.id, req.texts.map((t) => like(typeof t === "string" ? t : t.text, title[im.id] ?? ""))])) }));
`);
  chmodSync(clip, 0o755);
  return { dir, clip };
}

test("the ranking runs from the run folder to a picked picture on every shot, and a stop is never silent", async () => {
  const { dir, clip } = runFolder();
  writeFileSync(join(dir, "rank-failed.json"), "{}");
  const archive = { id: "wikimedia", layer: 1, kinds: ["image"], rate: { capacity: 600, windowSeconds: 1 }, search: async (/** @type {string} */ _q, /** @type {string} */ kind) => (kind === "image" ? RECORDS : []) };
  /** @type {string[]} */ const log = [];
  await rerankRun({ run: dir, python: clip, topic: "Sunshine Skyway Bridge", sources: { stock: [], archives: [archive] }, look: null, env: { PATH: process.env.PATH }, log: (s) => log.push(s) });
  const shots = JSON.parse(readFileSync(join(dir, "media-C1.json"), "utf8")).shots;
  assert.equal(shots.length, 3);
  assert.ok(shots.every((/** @type {any} */ s) => s.pick?.id), log.join("\n"));
  assert.equal(new Set(shots.map((/** @type {any} */ s) => s.pick.id)).size, 3, "three shots, three pictures");
  assert.ok(existsSync(join(dir, "match-score.json")), "the last step of the pass was reached");
  assert.ok(!existsSync(join(dir, "rank-failed.json")), "a pass that finished clears the old mark");

  await rankFailed(dir, new Error("Cannot access 'x' before initialization"), (s) => log.push(s));
  assert.match(String(log.at(-1)), /^::error::THE PICTURES WERE NOT RANKED/);
  const files = { "rank-failed.json": JSON.parse(readFileSync(join(dir, "rank-failed.json"), "utf8")), "timeline.json": { video: [{ type: "clip", url: "a.jpg", eyes: { sure: 1, fits: true } }] } };
  const pictures = scorecard(files).dimensions.find((/** @type {any} */ d) => d.id === "pictures");
  assert.equal(pictures?.score, 0);
  assert.match(String(pictures?.weakest), /NOT RANKED/);
});
