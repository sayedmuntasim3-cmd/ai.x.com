#!/usr/bin/env node
/**
 * Sound proof (W12): audio-only run of the film's REAL mix path on one voice recording, with before/after numbers.
 *   node local/sound-proof.mjs --voice take.mp3 --out <folder>
 * Uses the film's own pieces: score-synth cues per act, sfx-synth effects, render/mix.mjs duck plan + curtains,
 * render/dynamics.mjs swells, actGainExpression, the sidechain stage and the two-pass linear master of render-film.mjs,
 * then measures the result (ebur128, true peak, render/sound-clarity.mjs). No picture is made, so the effects are placed
 * from the act plan, not from a timeline; the numbers prove the mix path, not a particular film.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { scorePlan } from "../engine/src/score-plan.mjs";
import { synthCue } from "../render/score-synth.mjs";
import { synthSounds } from "../render/sfx-synth.mjs";
import { MASTER, sidechainOptions, gainPlan, linearLoudnorm, mergeWindows, musicGainExpression, parseLoudnorm, speechFromSilences } from "../render/mix.mjs";
import { dynamicGainExpression, swellWindows } from "../render/dynamics.mjs";
import { voiceRideExpression, actBedAssignments, compensateActs, actGainExpression, soundScore, soundGate } from "../engine/src/sound-score.mjs";
import { measureClarity, speechWindows } from "../render/sound-clarity.mjs";

const arg = (/** @type {string} */ k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const voiceIn = arg("voice"), out = resolve(arg("out") ?? "sound-proof");
if (!voiceIn) { console.error("Usage: node local/sound-proof.mjs --voice take.mp3 --out folder"); process.exit(2); }
mkdirSync(out, { recursive: true });
const sh = (/** @type {string[]} */ a) => { const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", ...a], { encoding: "utf8", maxBuffer: 1 << 28 }); if (r.status !== 0) throw new Error(r.stderr.slice(-500)); return r.stderr; };
const ebu = (/** @type {string} */ f) => { const e = sh(["-i", f, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"]); const g = (/** @type {RegExp} */ re) => Number(re.exec(e.slice(e.lastIndexOf("Summary")))?.[1]); return { lufs: g(/I:\s+(-?[\d.]+) LUFS/), lra: g(/LRA:\s+([\d.]+) LU/), truePeak: g(/Peak:\s+(-?[\d.]+) dBFS/) }; };

const narration = join(out, "narration.wav");
sh(["-y", "-i", voiceIn, "-vn", "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", narration]);
const duration = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", narration], { encoding: "utf8" }).stdout);
// Words: the speech windows from silence detection (a stand-in for the words file a film has).
const sd = sh(["-i", narration, "-af", "silencedetect=n=-38dB:d=0.35", "-f", "null", "-"]);
const sil = [...sd.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)].map((m) => ({ start: +m[1], end: +m[2] }));
/** @type {{ start: number, end: number }[]} */ const words = []; let at = 0;
for (const s of sil) { if (s.start > at) words.push({ start: at, end: s.start }); at = s.end; }
if (duration > at) words.push({ start: at, end: duration });
// --one-piece: the duck a one-track film had before 16 Dec (the whole recording as one piece), for a before/after.
const voiceWins = process.argv.includes("--one-piece") ? [{ start: 0, end: duration }] : speechFromSilences(sd, duration);

const before = ebu(narration);
// Acts by story position: calm, tension, impact (the collapse), aftermath.
const cut = [0, 0.28, 0.62, 0.7, 1].map((x) => x * duration);
const acts = ["calm", "tension", "impact", "aftermath"].map((id, i) => ({ id, start: cut[i], end: cut[i + 1] }));
const briefs = { calm: "calm, warm, sparse piano, 72", tension: "tense, dark, building, pulsing low strings, 88", impact: "intense, dramatic, heavy, 96", aftermath: "sombre, mournful, slow, sparse, 60" };
const cues = [];
for (const a of acts) {
  const file = join(out, `music-${a.id}.wav`);
  if (!existsSync(file)) {
    const ch = synthCue(scorePlan({ cue: `W12-${a.id}`, brief: briefs[/** @type {keyof typeof briefs} */ (a.id)].replace(/,\s*\d+$/, ""), bpm: Number(/(\d+)$/.exec(briefs[/** @type {keyof typeof briefs} */ (a.id)])?.[1]) || null }), a.end - a.start + 1);
    const pcm = Buffer.alloc(ch[0].length * 4);
    for (let i = 0; i < ch[0].length; i++) { pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(ch[0][i] * 32767))), i * 4); pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(ch[1][i] * 32767))), i * 4 + 2); }
    const header = Buffer.alloc(44); header.write("RIFF", 0); header.writeUInt32LE(36 + pcm.length, 4); header.write("WAVEfmt ", 8); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(2, 22); header.writeUInt32LE(48000, 24); header.writeUInt32LE(192000, 28); header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34); header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
    writeFileSync(file, Buffer.concat([header, pcm]));
  }
  cues.push({ ...a, file });
}
// Music bed: the four cues trimmed to their act and joined with a short crossfade-free butt joint at the act boundary.
const bed = join(out, "bed.wav");
sh(["-y", ...cues.flatMap((c) => ["-i", c.file]), "-filter_complex", cues.map((c, i) => `[${i}:a]atrim=0:${(c.end - c.start).toFixed(3)},afade=t=in:d=0.8,afade=t=out:st=${Math.max(0, c.end - c.start - 0.8).toFixed(3)}:d=0.8[a${i}]`).join(";") + `;${cues.map((_, i) => `[a${i}]`).join("")}concat=n=4:v=0:a=1[o]`, "-map", "[o]", "-ar", "48000", "-ac", "2", bed]);
// Effects from the act plan: room tone under the calm act, creak into the tension, a held breath then boom + rumble + impact at the collapse, a low bed after.
const fx = await synthSounds(join(out, "sfx"));
// Like keepOffSpeech (engine/src/timeline.mjs): a one-shot starts in the nearest real pause (0.6 s+), never on a word.
const gaps = voiceWins.slice(1).map((w, i) => ({ start: voiceWins[i].end, end: w.start })).filter((g) => g.end - g.start >= 0.6);
const snap = (/** @type {number} */ t) => (gaps.length ? gaps.reduce((b, g) => (Math.abs(g.start + 0.05 - t) < Math.abs(b.start + 0.05 - t) ? g : b)).start + 0.05 : t);
const collapse = snap(acts[2].start);
const raw = [
  { token: "AUTO-AMB-HALL", at: 0, bed: true, until: acts[1].start, gain: 0.12 }, { token: "AUTO-AMB-HALL", at: acts[3].start, bed: true, until: duration, gain: 0.12 },
  ...[0.36, 0.46, 0.54, 0.59].map((x) => ({ token: "AUTO-CREAK", at: x * duration, gain: 0.5 })),
  { token: "AUTO-RISER", at: collapse - 1.7, gain: 0.5 }, { token: "AUTO-BOOM", at: collapse, gain: 0.7 }, { token: "AUTO-IMPACT", at: collapse + 0.05, gain: 0.7 }, { token: "AUTO-RUMBLE", at: collapse + 0.4, gain: 0.55 },
  ...[0.1, 0.2, 0.28, 0.33].map((x) => ({ token: "AUTO-WHOOSH", at: x * duration, gain: 0.3 })),
  { token: "AUTO-RUMBLE", at: acts[3].start + 1, gain: 0.3 },
];
const events = raw.map((e) => (e.bed ? e : { ...e, at: e.token === "AUTO-BOOM" || e.token === "AUTO-IMPACT" || e.token === "AUTO-RUMBLE" && e.at < collapse + 1 || e.token === "AUTO-RISER" ? e.at : snap(e.at) }));
// W2 (B11): held silences 0.6-1.2 s in the voice's own pauses, at most one per 12 s, each with a riser climbing into it
// (the film's rule, engine/src/timeline.mjs HELD + revealRisers); the music is out for the hold (render/mix.mjs curtains).
const holds = [];
for (const g of gaps) { const len = Math.min(1.2, g.end - g.start); if (len >= 0.6 && g.start > 8 && Math.abs(g.start - collapse) > 10 && (!holds.length || g.start - holds[holds.length - 1].end >= 12)) holds.push({ start: g.start, end: g.start + len }); }
for (const h of holds) events.push({ token: "AUTO-RISER", at: Math.max(0, h.end - 1.6), gain: 0.45 });
const curtain = [{ start: collapse - 1.7, end: collapse + 0.12 }, ...holds.map((h) => ({ start: h.start - 0.08, end: h.end }))];
const inputs = events.flatMap((e) => (e.bed ? ["-stream_loop", "-1", "-i", fx[e.token]] : ["-i", fx[e.token]]));
const chains = events.map((e, i) => e.bed ? `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${(e.until - e.at).toFixed(2)},volume=${e.gain},adelay=${Math.round(e.at * 1000)}:all=1[f${i}]` : `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${e.gain},adelay=${Math.round(e.at * 1000)}:all=1[f${i}]`);
const sfxFile = join(out, "sfx.wav");
sh(["-y", ...inputs, "-filter_complex", `${chains.join(";")};${events.map((_, i) => `[f${i}]`).join("")}amix=inputs=${events.length}:normalize=0:duration=longest,apad,atrim=0:${duration.toFixed(3)}[o]`, "-map", "[o]", "-ar", "48000", "-ac", "2", sfxFile]);
// The mix: the same graph as render/render-film.mjs section 5.
const plan = compensateActs(gainPlan({ voice: voiceWins, curtains: mergeWindows(curtain, 0.2) }), acts);
const swells = swellWindows([], voiceWins);
const graph = [`[0:a]aformat=channel_layouts=stereo,asplit=3[voice0][key][key2]`, `[voice0]volume='${voiceRideExpression(acts)}':eval=frame[voice]`, `[1:a]aformat=channel_layouts=stereo,atrim=0:${duration.toFixed(3)},volume='${dynamicGainExpression(plan, swells)}*${actGainExpression(acts)}':eval=frame[bed]`, `[bed][key]sidechaincompress=${sidechainOptions("bed")}[ducked]`, `[2:a]aformat=channel_layouts=stereo[fx0]`, `[fx0][key2]sidechaincompress=${sidechainOptions("fx")}[fx]`, `[voice][ducked][fx]amix=inputs=3:normalize=0[a0]`].join(";");
const soundtrack = join(out, "soundtrack.wav");
sh(["-y", "-i", narration, "-i", bed, "-i", sfxFile, "-filter_complex", graph, "-map", "[a0]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", soundtrack]);
const m1 = parseLoudnorm(sh(["-i", soundtrack, "-af", `loudnorm=I=${MASTER.I}:TP=${MASTER.TP}:LRA=${MASTER.LRA}:print_format=json`, "-f", "null", "-"]));
const master = join(out, "master.wav");
sh(["-y", "-i", soundtrack, "-af", linearLoudnorm(m1), "-ar", "48000", "-c:a", "pcm_s16le", master]);
const after = ebu(master);
const ridden = join(out, "narration-ridden.wav");
sh(["-y", "-i", narration, "-af", `volume='${voiceRideExpression(acts)}':eval=frame`, "-c:a", "pcm_s16le", ridden]);
const clarity = await measureClarity({ voice: ridden, soundtrack, words, duration, sfxCount: events.filter((e) => !e.bed).length, musicPlayed: true });
const card = soundScore({ master: { integratedLufs: after.lufs, truePeakDbtp: after.truePeak, loudnessRangeLu: after.lra }, clarity });
const gate = soundGate(card);
// Music coverage per act: the scripted cues' seconds in each act, and the music actually heard in it (mean level of the mastered bed slice, dB; -91 = nothing).
const heard = (/** @type {{ start: number, end: number }} */ a) => { const e = sh(["-ss", a.start.toFixed(2), "-t", Math.max(0.5, a.end - a.start).toFixed(2), "-i", bed, "-af", "volumedetect", "-f", "null", "-"]); return Number(/mean_volume: (-?[\d.]+) dB/.exec(e)?.[1] ?? -91); };
const musicPerAct = actBedAssignments(acts, cues.map((c) => ({ cue: c.id, start: c.start, end: c.end }))).map((a, i) => ({ act: a.act, cue: a.cue, seconds: a.coverageSeconds, actSeconds: Math.round(acts[i].end - acts[i].start), bedMeanDb: heard(acts[i]) }));
const report = { musicPerAct, holds: holds.map((h) => ({ at: Math.round(h.start * 10) / 10, seconds: Math.round((h.end - h.start) * 100) / 100 })), note: "audio-only reconstruction of the film's mix path on this voice; effects placed from the act plan", voice: voiceIn, seconds: Math.round(duration), speechWindows: speechWindows(words, duration).speech.length, before: { what: "narration alone (no music, no effects)", ...before }, after: { what: "final master: voice + act music (sidechain duck) + effects, 2-pass linear master", ...after }, clarity, effects: events.filter((e) => !e.bed).length, beds: events.filter((e) => e.bed).length, acts: acts.map((a) => ({ id: a.id, start: Math.round(a.start), end: Math.round(a.end) })), card, gate };
writeFileSync(join(out, "film.sound-score.json"), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ musicPerAct, holds: report.holds.length, before: report.before, after: report.after, clarity, gate }, null, 1));
