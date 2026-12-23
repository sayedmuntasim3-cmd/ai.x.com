import assert from "node:assert/strict";
import test from "node:test";
import { MASTER, curtainWindows, deepestDuckDb, gainPlan, linearLoudnorm, MIX, staticMaster, VOICE_CREST, voicePeakFilter, mergeWindows, musicGainAt, musicGainExpression, parseLoudnorm, quietExpression, scoreReport, voiceWindows } from "./mix.mjs";

test("windows that touch merge, so one duck is one ramp", () => {
  assert.deepEqual(mergeWindows([{ start: 1, end: 2 }, { start: 2.05, end: 3 }, { start: 6, end: 7 }]), [{ start: 1, end: 3 }, { start: 6, end: 7 }]);
  assert.deepEqual(mergeWindows([{ start: 0, end: 1 }, { start: 1.5, end: 2 }], 0.6), [{ start: 0, end: 2 }]);
  assert.deepEqual(mergeWindows([]), []);
});

test("the music ducks only under the spoken pieces", () => {
  const pieces = [
    { start: 0, end: 2, file: "/v/a.wav" },
    { start: 2, end: 4, file: null },
    { start: 4, end: 6, file: "/v/b.wav" },
  ];
  assert.deepEqual(voiceWindows(pieces), [{ start: 0, end: 2 }, { start: 4, end: 6 }]);
});

test("the duck ends with the words, so the score returns where the narrator has stopped", () => {
  const pieces = [{ start: 0, end: 4, file: "/v/a.wav", spokenSeconds: 2 }, { start: 4, end: 8, file: "/v/b.wav", spokenSeconds: 3.5 }];
  assert.deepEqual(voiceWindows(pieces), [{ start: 0, end: 2 }, { start: 4, end: 7.5 }]);
  const plan = gainPlan({ voice: voiceWindows(pieces) });
  assert.equal(musicGainAt(2.5, plan), MIX.music, "nobody speaks at 2.5 s: the music is back at its own level");
  assert.ok(Math.abs(musicGainAt(1, plan) - MIX.music * MIX.duck) < 1e-9, "under the words it is ducked");
});

test("a riser and a flash leave the music out: the reveal lands in a hole, not on a wall", () => {
  const sounds = [
    { token: "AUTO-RISER", kind: "hit", start: 9.4, end: 11 },
    { token: "AUTO-BOOM", kind: "hit", start: 20, end: 22.4 },
    { token: "AUTO-WHOOSH", kind: "hit", start: 30, end: 30.55 },
    { token: "SND-AMB-01", kind: "bed", start: 0, end: 60 },
  ];
  const w = curtainWindows(sounds);
  assert.equal(w.length, 2);
  assert.equal(w[0].start, 9.32);
  assert.equal(w[0].end, 11.3);
  assert.equal(w[1].start, 19.65);
  // A whoosh and an ambience bed never cut the music.
  assert.ok(!w.some((x) => x.start < 12 && x.start > 11));
});

test("a curtain wins over a duck where they overlap", () => {
  const plan = gainPlan({ voice: [{ start: 8, end: 12 }], curtains: [{ start: 9.32, end: 11.3 }] });
  assert.equal(plan.length, 2);
  assert.equal(plan.find((w) => w.gain === 0)?.start, 9.32);
});

test("the duck is at least 8 dB and the curtain is silent", () => {
  const plan = gainPlan({ voice: [{ start: 8, end: 12 }], curtains: [{ start: 20, end: 21 }] });
  assert.ok(deepestDuckDb(plan) <= -8, `the duck is ${deepestDuckDb(plan)} dB`);
  assert.ok(Math.abs(musicGainAt(10, plan) - MIX.music * MIX.duck) < 1e-9);
  assert.equal(musicGainAt(5, plan), MIX.music);
  assert.equal(musicGainAt(20.5, plan), 0);
  // It ramps, it does not step: a quarter of the way in the music is only part-way down.
  const early = musicGainAt(8 + MIX.attack / 4, plan);
  assert.ok(early < MIX.music && early > MIX.music * MIX.duck);
  // And it comes back after the voice.
  assert.equal(musicGainAt(12 + MIX.release + 0.01, plan), MIX.music);
});

test("the plan becomes one ffmpeg volume expression, and an empty plan is the plain level", () => {
  assert.equal(musicGainExpression([]), String(MIX.music));
  const expr = musicGainExpression(gainPlan({ voice: [{ start: 1.5, end: 3 }], curtains: [{ start: 9.32, end: 11.3 }] }));
  assert.match(expr, /^0\.3\*/);
  assert.equal((expr.match(/clip\(/g) ?? []).length, 4, "a ramp down and a ramp up for each window");
  assert.ok(!/NaN|undefined/.test(expr));
});

test("the score follows the cut: a chapter turn is marked by a new cue or a riser, and the report says where it is not", () => {
  const video = [{ start: 0, chapterTitle: "One" }, { start: 40 }, { start: 80, chapterTitle: "Two" }, { start: 120, chapterTitle: "Three" }];
  const music = [{ cue: "M01", start: 0, end: 40 }, { cue: "M02", start: 40, end: 80 }, { cue: "M03", start: 80, end: 118 }];
  const sfx = [{ token: "AUTO-RISER", kind: "hit", start: 118.4, end: 120 }];
  const r = scoreReport({ music, video, sfx });
  assert.equal(r.cues, 3);
  assert.deepEqual(r.turns.map((t) => [t.at, t.marked]), [[0, true], [80, true], [120, true]], "the first cue opens it, the third cue and the riser each mark their turn");
  assert.deepEqual(r.unmarked, []);
  assert.ok(r.coveredShare > 0.9);
  const bare = scoreReport({ music: [{ cue: "M01", start: 0, end: 60 }], video });
  assert.deepEqual(bare.unmarked, [80, 120], "a chapter that only has the same cue running is reported");
});

test("the ambience of a scene is one level with a hole where the film holds its breath", () => {
  const expr = quietExpression([{ start: 19.1, end: 20 }], 0.12, { offset: 10 });
  assert.match(expr, /^0\.12\*/);
  assert.ok(expr.includes("(t-9.1)") && expr.includes("(10.15-t)"), "counted from the piece's own first sample: " + expr);
  assert.equal(quietExpression([], 0.12), "0.12");
  assert.equal(quietExpression([{ start: 0, end: 5 }], 0.12, { offset: 9 }), "0.12", "a hole before the piece starts is not in it");
});

test("the master is two passes with one static gain, so the cut's own dynamics survive", () => {
  // loudnorm's own measurement, as it prints it on stderr.
  const measured = parseLoudnorm('[Parsed_loudnorm_0 @ 0x55] {\n  "input_i" : "-22.41",\n  "input_tp" : "-3.10",\n  "input_lra" : "5.20",\n  "input_thresh" : "-32.60",\n  "output_i" : "-13.97",\n  "target_offset" : "0.03"\n}');
  assert.deepEqual(measured, { input_i: -22.41, input_tp: -3.1, input_lra: 5.2, input_thresh: -32.6, target_offset: 0.03 });
  const filter = linearLoudnorm(measured);
  assert.match(filter, /I=-14/);
  assert.match(filter, /TP=-1\.5/);
  assert.match(filter, /measured_I=-22\.41/);
  assert.match(filter, /measured_LRA=5\.2/);
  assert.match(filter, /linear=true/, "one static gain, not a gain that moves with time (that flattened a real film to LRA 0.6)");
  assert.doesNotMatch(filter, /loudnorm=I=-14:TP=-1\.5:LRA=15[a-z]*$/, "the old dynamic one-pass master is gone");
});

test("a soundtrack too quiet for loudnorm to measure is refused, never mastered from NaN", () => {
  assert.equal(parseLoudnorm('{ "input_i" : "-inf", "input_tp" : "-inf", "input_lra" : "0.00", "input_thresh" : "-inf" }'), null);
  assert.equal(parseLoudnorm("no measurement here"), null);
  assert.equal(linearLoudnorm(null), "", "no filter: the caller falls back instead of writing a broken master");
  assert.equal(MASTER.LRA, 11);
});

test("T4: the duck puts the music 18-22 dB under the voice, so the sound score's voice-over-music part is 10/10", async () => {
  const { soundScore, SOUND_RULES } = await import("../engine/src/sound-score.mjs");
  const plan = gainPlan({ voice: [{ start: 1, end: 5 }] });
  const gap = Math.abs(deepestDuckDb(plan));
  assert.ok(gap >= SOUND_RULES.gapMin && gap <= SOUND_RULES.gapMax, `gap ${gap} dB`);
  const card = soundScore({ master: { integratedLufs: MASTER.I, truePeakDbtp: MASTER.TP }, duckingDb: gap });
  assert.equal(card.parts.find((p) => p.id === "voice-over-music").score, 10);
  assert.equal(card.score, 10);
});

test("16 Dec: one recording ducks only where it speaks; the music breathes in its pauses", async () => {
  const { speechFromSilences } = await import("./mix.mjs");
  const report = "[silencedetect] silence_start: 4.2\n[silencedetect] silence_end: 5.6 | silence_duration: 1.4\n[silencedetect] silence_start: 9.95\n[silencedetect] silence_end: 10.1 | silence_duration: 0.15\n[silencedetect] silence_start: 19.5\n[silencedetect] silence_end: 20 | silence_duration: 0.5";
  const w = speechFromSilences(report, 20);
  assert.deepEqual(w.map((x) => [x.start, x.end]), [[0, 4.2], [5.6, 19.5]], "a 0.15 s gap merges; the trailing silence is no speech");
  assert.equal(speechFromSilences("", 12).length, 1, "no pause found: one window, as before");
});

test("the voice's peaks are brought to VOICE_CREST over its own loudness, and what the limiter took is given back", () => {
  assert.equal(voicePeakFilter(null), "");
  assert.equal(voicePeakFilter({ input_i: -20, input_tp: -11 }), "", "a controlled voice is left alone");
  const m = { input_i: -20.8, input_tp: -0.1 };
  assert.match(voicePeakFilter(m), /^alimiter=limit=0\.2884:/);
  assert.equal(20.8 - VOICE_CREST, 10.8);
  assert.match(voicePeakFilter(m, 3.4), /,volume=3\.40dB$/);
});

test("the master is one gain: loudnorm only when its gain fits under the ceiling, else a gain and a peak limiter", () => {
  const m = { input_i: -23, input_tp: -12, input_lra: 5, input_thresh: -33, target_offset: 0 };
  assert.match(staticMaster(m), /linear=true/);
  const hot = staticMaster({ ...m, input_tp: -3 }, MASTER, { rate: 48000 });
  assert.match(hot, /^volume=9\.00dB,aresample=192000,alimiter=/);
  assert.match(staticMaster({ ...m, input_tp: -3 }, MASTER, { extraDb: 0.5 }), /^volume=9\.50dB/);
  assert.equal(staticMaster(null), "");
});

test("a real mix keeps its loud and quiet through the master (loudnorm's silent dynamic mode flattened it)", async () => {
  const { spawnSync } = await import("node:child_process");
  const ff = process.env.FFMPEG ?? "ffmpeg";
  // 60 s of a tone, 6 s quiet and 6 s loud in turn, with a click each second that the gain would lift over the ceiling.
  const src = ["-f", "lavfi", "-i", "sine=f=700:d=60:r=48000", "-af"];
  const shape = "volume='if(lt(mod(t,12),6),0.5,0.25)+if(lt(mod(t,1),0.003),6,0)':eval=frame";
  const read = (/** @type {string} */ af) => parseLoudnorm(spawnSync(ff, ["-hide_banner", "-nostats", ...src, `${shape}${af ? `,${af}` : ""},loudnorm=print_format=json`, "-f", "null", "-"], { encoding: "utf8" }).stderr);
  const before = read("");
  assert.ok(before);
  const f = staticMaster(before);
  assert.match(f, /^volume=/);
  const [after, old] = [read(f), read(`${linearLoudnorm(before)},aresample=48000`)];
  assert.ok(after && old);
  assert.ok(after.input_lra > old.input_lra + 1, `mix ${before.input_lra} LU, this master ${after.input_lra}, loudnorm ${old.input_lra}`);
  assert.ok(after.input_tp <= -0.9, `true peak ${after.input_tp}`);
});
