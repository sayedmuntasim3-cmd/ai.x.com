// The editing and sound proof reel: 60 seconds through the film's OWN path (buildTimeline with cut pacing,
// the synthesised sound layer, the free score, the ducking / swell / reveal-drop mix, the two-pass master).
// Picture: the Deepwater motion-kit reel (docs/missions/proof/motion/kit/kit-reel.mp4), cut into per-scene
// footage. Voice: the narrator test paragraph (docs/missions/proof/narrator/A.mp3). Music: render/score-synth.mjs.
// Nothing is downloaded; every sound is generated.
//
// Usage: PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node render/edit-reel.mjs [--out docs/missions/proof/edit] [--work <dir>]
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildTimeline } from "../engine/src/timeline.mjs";
import { renderFilm, measureMaster } from "./render-film.mjs";
import { scoreKit } from "./score-synth.mjs";

const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const out = resolve(arg("--out", "docs/missions/proof/edit"));
const work = resolve(arg("--work", join(tmpdir(), "edit-reel-work")));
mkdirSync(out, { recursive: true });
mkdirSync(work, { recursive: true });
const ff = (/** @type {string[]} */ a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a], { stdio: ["ignore", "ignore", "inherit"], maxBuffer: 1 << 26 });
const SCENE = 10;

// The voice, cut at the pauses nearest (and before) each scene boundary, so no word is cut in half.
const voiceSrc = resolve("docs/missions/proof/narrator/A.mp3");
const sil = execFileSync("ffmpeg", ["-hide_banner", "-nostats", "-i", voiceSrc, "-af", "silencedetect=n=-35dB:d=0.18", "-f", "null", "-"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const pauses = [...sil.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
// Each scene's narration is shorter than the scene, as in a real cut: a breath of music before the first
// word, and the narrator stops before the biggest reveal and before the end, so the score and the hits can speak.
const WANT = [8, 9.6, 9.6, 9.6, 5.6, 7];
const LEAD = [1.6, 0, 0, 0, 0, 0];
const cuts = [0];
for (let k = 0; k < 6; k += 1) cuts.push(Math.max(...pauses.filter((p) => p <= cuts[k] + WANT[k] && p > cuts[k] + 3), cuts[k] + WANT[k] - 1));
/** @type {Record<string, string>} */
const voice = {};
for (let k = 0; k < 6; k += 1) {
  const id = `SC000${k + 1}`;
  voice[id] = join(work, `${id}.wav`);
  const lead = LEAD[k] ? `,adelay=${Math.round(LEAD[k] * 1000)}:all=1` : "";
  ff(["-ss", String(cuts[k]), "-t", String(cuts[k + 1] - cuts[k]), "-i", voiceSrc, "-af", `aresample=48000${lead}`, "-ac", "1", voice[id]]);
}

// The footage: the Deepwater kit reel, one 10 s piece per scene, 1280x720.
const kit = resolve("docs/missions/proof/motion/kit/kit-reel.mp4");
const clips = [0, 1, 2, 3, 4, 5].map((k) => {
  const f = join(work, `kit-${k}.mp4`);
  ff(["-ss", String(k * 10), "-t", "10.6", "-i", kit, "-vf", "scale=1280:720,fps=30", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", f]);
  return f;
});

const line = (/** @type {number} */ n, /** @type {string} */ chap, /** @type {string} */ narr, /** @type {string} */ rest, /** @type {string} */ cue) => {
  const a = (n - 1) * SCENE, b = n * SCENE;
  const t = (/** @type {number} */ s) => `0:${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return `**SC000${n}** | ${t(a)}-${t(b)} | ${chap} | b | E | C01 | NARR: ${narr} | W 20/20 | ANCHOR: x | ${rest} | MUS: ${cue} | LOOK: L`;
};
const sentences = ["It was 7:14 on a Tuesday morning when the valley learned the truth about its dam.", "Sixty-one years of concrete, and nothing to suggest the mountain behind it had been moving for a decade.", "The engineers knew. The reports said so.", "What would you do with ten hours left and twelve thousand people downstream?", "They chose to wait for a second opinion.", "Water does not negotiate."];
const c1 = [
  line(1, "C1", sentences[0], "SHOTS: (1) R3 offshore rig at sea, the Macondo well | MOTION: push", "M01 in at 0:00:00"),
  line(2, "C1", sentences[1], "SHOTS: (1) R3 the cement job on the drill floor | MOTION: push", "M01"),
  line(3, "C1", sentences[2], "SHOTS: (1) R3 pressure gauges, the rig's control room | TRANS: whip pan", "M01"),
].join("\n");
const c2 = [
  line(4, "C2", sentences[3], "SHOTS: (1) R3 the drill pipe buckling under pressure", "M02"),
  line(5, "C2", sentences[4], "SHOTS: (1) 0:00:40-0:00:46 R3 the blowout on the rig; (2) 0:00:46-0:00:50 R1 counter card \"11\" | FX: FX-COUNTER", "M02"),
  line(6, "C2", sentences[5], "SHOTS: (1) R3 the burning platform at night | TRANS: white flash", "M02"),
].join("\n");
const pick = (/** @type {string} */ scene, /** @type {number} */ shot, /** @type {number} */ k) => ({ scene, shot, start: 0, end: 10, rung: "R3", description: "", queries: ["q"], status: "found", query: "q", alternates: [], trace: [], pick: { id: `${scene}-${shot}`, source: "pexels", mediaUrl: `https://reel.local/${k}.mp4`, previewUrl: null, sourcePageUrl: "https://reel.local", creator: null, durationSeconds: 10.6, width: 1280, height: 720, licence: { licenseId: "OWN", name: "own reel (motion kit)", licenseUrl: null, attributionRequired: false, creator: null, sourcePageUrl: "" } } });
const media = (/** @type {number[]} */ ids, /** @type {number} */ base) => ({ chapter: "C", providers: ["pexels"], repeatWindowSeconds: 600, stats: { shots: ids.length, found: ids.length, missing: 0, noQuery: 0 }, shots: ids.map((n, i) => pick(`SC000${n}`, 1, base + i)) });
const timeline = buildTimeline({ chapters: [{ id: "C1", title: "The Warning", markdown: c1, media: /** @type {any} */ (media([1, 2, 3], 0)) }, { id: "C2", title: "The Decision", markdown: c2, media: /** @type {any} */ ({ ...media([4, 5, 6], 3), shots: [pick("SC0004", 1, 3), pick("SC0005", 1, 4), pick("SC0006", 1, 5)] }) }], width: 1280, height: 720, fps: 30 });

// The free score: two cues of our own composition.
const musicDir = join(work, "music");
const lengths = { M01: 30, M02: 30 };
scoreKit({ cues: [{ cue: "M01", brief: "Low tense drone, sparse pulse; 66", bpm: 66 }, { cue: "M02", brief: "Tension builds, heavier pulse then release; 84", bpm: 84 }], lengths, outDir: musicDir, policy: { policy: "score" } });
/** @type {Record<string, string>} */
const music = { M01: join(musicDir, "M01.wav"), M02: join(musicDir, "M02.wav") };

const clipByUrl = (/** @type {string} */ url) => clips[Number(/\/(\d)\.mp4$/.exec(url)?.[1])];
const outFile = join(out, "edit-reel.mp4");
const report = await renderFilm({ timeline, workDir: join(work, "render"), outFile, voice, music, fetchClip: async (url) => clipByUrl(url), concurrency: 2, log: (l) => console.log(l) });
const lens = timeline.video.filter((v) => v.type !== "black").map((v) => v.end - v.start);
const first30 = timeline.video.filter((v) => v.start > 0 && v.start < 30).length;
const summary = {
  seconds: timeline.durationSeconds, shots: lens.length, avgShot: Math.round((lens.reduce((a, b) => a + b, 0) / lens.length) * 100) / 100, longestShot: Math.round(Math.max(...lens) * 100) / 100,
  cutsInFirst30s: first30, notes: timeline.notes, sfx: timeline.sfx.map((s) => `${s.token}@${s.start}`), music: timeline.music, warnings: report.warnings ?? [],
  master: await measureMaster(outFile).catch((e) => String(e)),
};
writeFileSync(join(out, "edit-reel.json"), JSON.stringify(summary, null, 1) + "\n");
console.log(JSON.stringify({ ...summary, notes: undefined, warnings: undefined }, null, 1));
