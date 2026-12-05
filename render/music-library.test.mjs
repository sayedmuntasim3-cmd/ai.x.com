// BIG-10 Part 3: real, licensed music. A track is used only when its licence (and, for CC BY, its attribution) is
// on the record; the cue's mood picks it; the run keeps the licence and the exact credit line; Freesound's CC0 music
// is the free search behind it, and the synth score stays the fallback that needs nobody's permission.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { chooseLibraryTrack, composeMusicKit, musicAttribution, musicCreditsFromRun, moodOf, readMusicLibrary } from "./music-kit.mjs";

const cue = (cue, brief, bpm = null) => ({ cue, brief, bpm });

test("a cue's brief names one of the six moods of the film's music arc", () => {
  assert.equal(moodOf("Tense pulse, low string ostinato, sub hits"), "tension");
  assert.equal(moodOf("Dread, low drone, a heartbeat"), "dread");
  assert.equal(moodOf("Grief: a lone felt piano, slow"), "grief");
  assert.equal(moodOf("Wonder, open strings, warm light"), "wonder");
  assert.equal(moodOf("Aftermath: smoke, silence and an echo"), "aftermath");
  assert.equal(moodOf("Investigation, a clock and a ledger"), "investigation");
  assert.equal(moodOf(""), "investigation", "a brief that names nothing gets the niche's calm default");
});

test("the library fails closed: no licence, no attribution for CC BY, no track", () => {
  const { tracks, refused } = readMusicLibrary([
    { id: "a", title: "Cold Morning", creator: "A Composer", licence: "CC0-1.0", url: "https://example.test/a.mp3", moods: ["dread"] },
    { id: "b", title: "The Long Walk", creator: "Kevin MacLeod", licence: "CC-BY", url: "https://example.test/b.mp3", attribution: "“The Long Walk” Kevin MacLeod (incompetech.com), CC BY 4.0", moods: ["grief"], bpm: 70 },
    { id: "c", title: "No Credit", creator: "X", licence: "CC-BY", url: "https://example.test/c.mp3" },
    { id: "d", title: "Non Commercial", creator: "X", licence: "CC-BY-NC", url: "https://example.test/d.mp3" },
    { id: "e", title: "No Source", creator: "X", licence: "CC0-1.0" },
    { id: "f", title: "Old Master", creator: "X", licence: "PUBLIC-DOMAIN", file: "library/f.wav", moods: ["wonder"] },
  ]);
  assert.deepEqual(tracks.map((t) => t.id), ["a", "b", "f"]);
  assert.equal(refused, 3);
  assert.equal(tracks[1].bpm, 70);
});

test("the track for a cue is the same mood and the nearest tempo, and no track plays twice", () => {
  const { tracks } = readMusicLibrary([
    { id: "t1", title: "Pulse One", creator: "x", licence: "CC0-1.0", url: "https://x.test/1.mp3", moods: ["tension"], bpm: 120 },
    { id: "t2", title: "Pulse Two", creator: "x", licence: "CC0-1.0", url: "https://x.test/2.mp3", moods: ["tension"], bpm: 90 },
    { id: "t3", title: "Quiet", creator: "x", licence: "CC0-1.0", url: "https://x.test/3.mp3", moods: ["grief"], bpm: 60 },
  ]);
  const used = new Set();
  const first = chooseLibraryTrack(cue("M01", "Tense pulse", 120), tracks, used);
  assert.equal(first?.id, "t1");
  used.add(String(first?.id));
  assert.equal(chooseLibraryTrack(cue("M02", "Tense pulse", 120), tracks, used)?.id, "t2", "the used one is passed over");
  assert.equal(chooseLibraryTrack(cue("M03", "Grief, a piano", 66), tracks, new Set(["t3"]))?.id, undefined);
});

test("a licensed track fills its cue, its licence and credit are recorded, and the description gets the line", async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-library-"));
  try {
    const { tracks } = readMusicLibrary([
      { id: "grief1", title: "The Long Walk", creator: "Kevin MacLeod", licence: "CC-BY", url: "https://example.test/long-walk.mp3", attribution: "“The Long Walk” Kevin MacLeod (incompetech.com), CC BY 4.0", moods: ["grief"], bpm: 70 },
    ]);
    const fake = /** @type {typeof fetch} */ (async () => new Response("ID3 library track"));
    const r = await composeMusicKit({ cues: [cue("M01", "Grief: a lone felt piano", 70)], lengths: { M01: 40 }, outDir: dir, library: tracks, fetch: fake });
    assert.equal(r.library, 1);
    assert.equal(r.composed, 0);
    assert.ok(existsSync(join(dir, "M01.mp3")));
    const records = JSON.parse(readFileSync(join(dir, "music-kit.json"), "utf8"));
    assert.equal(records[0].model, "library");
    assert.equal(records[0].licence, "CC-BY");
    assert.match(records[0].attribution, /incompetech\.com/);
    assert.deepEqual(musicAttribution(records), ["“The Long Walk” Kevin MacLeod (incompetech.com), CC BY 4.0"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Freesound's CC0 music is the free search: licence and credit are recorded, nothing else is used", async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-freesound-"));
  try {
    const urls = [];
    const fake = /** @type {typeof fetch} */ (async (url, init) => {
      urls.push({ url: String(url), init });
      if (String(url).includes("/apiv2/search/")) {
        return new Response(JSON.stringify({ results: [
          { id: 11, name: "Not CC0", license: "Attribution", previews: { "preview-hq-mp3": "https://cdn.test/no.mp3" }, username: "u" },
          { id: 12, name: "Slow Tension Bed", license: "Creative Commons 0", previews: { "preview-hq-mp3": "https://cdn.test/yes.mp3" }, username: "bedmaker", url: "https://freesound.org/s/12/" },
        ] }), { status: 200 });
      }
      return new Response("MP3 audio", { status: 200 });
    });
    const r = await composeMusicKit({ cues: [cue("M01", "Tense pulse", 110)], lengths: { M01: 30 }, outDir: dir, freesoundKey: "FREE", fetch: fake });
    assert.equal(r.freesound, 1);
    assert.match(String(urls[0].url), /license%3A%22Creative%20Commons%200%22/);
    assert.ok(existsSync(join(dir, "M01.mp3")));
    const records = JSON.parse(readFileSync(join(dir, "music-kit.json"), "utf8"));
    assert.equal(records[0].licence, "CC0-1.0");
    assert.equal(records[0].source, "freesound");
    assert.match(records[0].attribution, /freesound\.org\/s\/12\//);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a cue with no library, no Freesound and no paid key is left to the synth score", async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-none-"));
  try {
    const r = await composeMusicKit({ cues: [cue("M01", "Tense pulse", 110)], lengths: { M01: 30 }, outDir: dir });
    assert.deepEqual(r.unused, ["M01"]);
    assert.equal(r.failed.length, 0);
    assert.equal(existsSync(join(dir, "M01.mp3")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the run's own music folder names the music that played, licensed track or synth score", () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-credits-"));
  try {
    assert.deepEqual(musicCreditsFromRun(dir), [], "no score yet: nothing credited");
    writeFileSync(join(dir, "music-kit.json"), JSON.stringify([{ cue: "M01", title: "Cold Morning", creator: "A Composer", licence: "CC0-1.0", attribution: "“Cold Morning” by A Composer, CC0 1.0" }]));
    assert.deepEqual(musicCreditsFromRun(dir), [{ title: "Cold Morning", creator: "A Composer", licence: "CC0-1.0", attribution: "“Cold Morning” by A Composer, CC0 1.0" }]);
    rmSync(join(dir, "music-kit.json"));
    writeFileSync(join(dir, "score-kit.json"), JSON.stringify({ licence: "original: synthesised by render/score-synth.mjs from the cue's own brief (no third-party recording)", made: [] }));
    assert.equal(musicCreditsFromRun(dir)[0].title, "Original score");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
