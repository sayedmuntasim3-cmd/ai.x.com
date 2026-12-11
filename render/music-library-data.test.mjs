import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MUSIC_MOODS, chooseLibraryTrack, composeMusicKit, readMusicLibrary, musicAttribution } from "./music-kit.mjs";

const data = JSON.parse(readFileSync(new URL("../music-library/library.json", import.meta.url), "utf8"));

test("the shipped library: every track is usable, CC BY (never NC/ND), credited, and every mood has 2+ tracks", () => {
  const { tracks, refused } = readMusicLibrary(data);
  assert.equal(refused, 0);
  assert.ok(tracks.length >= 30);
  for (const t of tracks) {
    assert.equal(t.licence, "CC-BY");
    assert.doesNotMatch(`${t.licenceUrl} ${t.attribution}`, /-nc|-nd|NonCommercial|NoDerivatives/i, t.title);
    assert.match(t.attribution, /Creative Commons: By Attribution/);
    assert.match(t.url ?? "", /^https:\/\/incompetech\.com\//);
  }
  for (const m of MUSIC_MOODS) assert.ok(tracks.filter((t) => t.moods?.includes(m)).length >= 2, `mood ${m}`);
  assert.equal(new Set(tracks.map((t) => t.id)).size, tracks.length);
});

test("a cue gets a library track of its mood, it is cached for the next film, and its credit is written", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mlib-"));
  const cache = join(dir, "cache");
  process.env.MUSIC_CACHE_DIR = cache;
  let fetched = 0;
  const get = async () => { fetched += 1; return { ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }; };
  const cue = { cue: "M01", brief: "ominous, dark dread, slow", bpm: null };
  const pick = chooseLibraryTrack(cue, readMusicLibrary(data).tracks);
  assert.ok(pick?.moods.includes("dread"));
  try {
    const a = await composeMusicKit({ cues: [cue], lengths: { M01: 60 }, library: data, outDir: join(dir, "a"), fetch: /** @type {any} */ (get) });
    assert.equal(a.library, 1);
    const b = await composeMusicKit({ cues: [cue], lengths: { M01: 60 }, library: data, outDir: join(dir, "b"), fetch: /** @type {any} */ (get) });
    assert.equal(b.library, 1);
    assert.equal(fetched, 1, "the second film read the cache, not the network");
    const records = JSON.parse(readFileSync(join(dir, "a", "music-kit.json"), "utf8"));
    assert.match(musicAttribution(records)[0], /Kevin MacLeod \(incompetech\.com\) Licensed under Creative Commons/);
    assert.ok(existsSync(join(dir, "a", "M01.mp3")));
  } finally { delete process.env.MUSIC_CACHE_DIR; }
});

test("a library that cannot be fetched never blocks: the cue is left for the synth score", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mlib-"));
  const r = await composeMusicKit({ cues: [{ cue: "M01", brief: "ominous dark dread", bpm: null }], lengths: { M01: 60 }, library: data, outDir: dir, fetch: /** @type {any} */ (async () => ({ ok: false, status: 503, text: async () => "" })) });
  assert.equal(r.library, 0);
  assert.equal(r.unused.length + r.failed.length >= 1, true);
});
