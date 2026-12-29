import { COMMENT_LICENCE } from "./comment-cards.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { blurAndFlicker, designedDip, chapterMusic, critique, cutsPerMinute, designedAt, designedMoments, designedStill, hookReport, measurePicture, openingReport, parsePicture, STANDARD, subtitleFit, verdictOf } from "./critic.mjs";
import { visualSyncFindings } from "../engine/src/visual-sync.mjs";

/** A timeline of equal shots, as the renderer builds one (only the fields the critic reads). */
function timeline(shots, extra = {}) {
  const video = shots.map((s, i) => ({ scene: `SC${i + 1}`, start: s.start, end: s.end, type: s.type ?? "clip", url: s.url ?? `https://cdn/${i}.mp4`, ...s }));
  return { width: 1920, height: 1080, fps: 30, durationSeconds: video[video.length - 1].end, video, sfx: [], narration: [], music: [], ...extra };
}

/** The owner's own 3-minute film as measured on 24 Nov: 2.9 s stock shots, no design, mono, LRA 1.9 LU. */
function ownersFilm() {
  const video = [];
  for (let i = 0; i < 62; i += 1) video.push({ scene: `SC${i}`, start: i * 2.9, end: (i + 1) * 2.9, type: "clip", url: `https://stock/${i}.mp4` });
  return { width: 1280, height: 720, fps: 30, durationSeconds: 179.8, video, sfx: [], narration: [], music: [] };
}

test("pictures that were never checked are recorded, not passed as verified", () => {
  const shots = [];
  for (let i = 0; i < 30; i += 1) shots.push({ start: i * 6, end: (i + 1) * 6, type: "clip" });
  const master = { integratedLufs: -14.2, truePeakDbtp: -1.4, loudnessRangeLu: 8, black: [] };
  const blind = critique(timeline(shots), { master }, { channels: 2 });
  const f = blind.findings.find((x) => x.code === "critic.relevanceUnmeasured");
  assert.ok(f, "a film with no eyes on it says so");
  assert.equal(f.severity, "warn");
  assert.ok(!blind.findings.some((x) => x.code === "critic.relevance"), "no relevance verdict is invented from silence");
  const seen = critique(timeline(shots), { master }, { channels: 2, relevance: shots.map(() => 0.9) });
  assert.ok(!seen.findings.some((x) => x.code === "critic.relevanceUnmeasured"), "scored pictures are not called unverified");
});

test("the owner's film is blocked, by name, on every count it failed", () => {
  const r = critique(ownersFilm(), { master: { integratedLufs: -14.4, truePeakDbtp: -1.4, loudnessRangeLu: 1.9, black: [] } }, { channels: 1 });
  assert.equal(r.verdict, "block");
  const codes = new Set(r.findings.map((f) => f.code));
  assert.ok(codes.has("critic.designed"), "no designed moments a minute");
  assert.ok(codes.has("critic.opening"), "no beat in the first 30 s");
  assert.ok(codes.has("critic.flat"), "a flat loudness range is a defect");
  assert.ok(codes.has("critic.mono"), "mono is called out");
  for (const f of r.findings) assert.ok(f.en.length > 10 && f.bn.length > 10, `${f.code} says why in both languages`);
});

test("a film that meets the house standard passes, with its numbers recorded", () => {
  const shots = [];
  for (let i = 0; i < 30; i += 1) shots.push({ start: i * 6, end: (i + 1) * 6, type: "clip" });
  // Six designed moments (two a minute), each with a cue within half a second; the form alternates, because the
  // outside review's second law forbids running one design template twice in a row.
  const video = shots.map((s, i) => (i % 5 === 2 ? { ...s, ...(i % 10 === 2 ? { counter: true } : { type: "card", kinetic: true }) } : s));
  const sfx = video.filter((v) => v.counter || v.kinetic).map((v) => ({ token: "AUTO-IMPACT", kind: "hit", scene: v.scene, start: v.start + 0.1, end: v.start + 1.2 }));
  // A film that passes has had its pictures checked: the eyes scored every shot, so it is verified, not merely unseen.
  const r = critique(timeline(video, { sfx }), { master: { integratedLufs: -14.2, truePeakDbtp: -1.4, loudnessRangeLu: 8, black: [] } }, { channels: 2, relevance: video.map(() => 0.9) });
  assert.deepEqual(r.findings, []);
  assert.equal(r.verdict, "pass");
  assert.equal(r.measures.shots, 30);
  assert.equal(r.measures.avgShot, 6);
  assert.ok(r.measures.movingShare > STANDARD.movingShare);
  assert.ok(r.measures.designedPerMinute >= STANDARD.designedPerMinute);
  assert.equal(r.measures.lra, 8);
});

test("a still picture, a long shot and a stock-montage rhythm each block on their own", () => {
  const stills = timeline(Array.from({ length: 20 }, (_, i) => ({ start: i * 8, end: (i + 1) * 8, type: "card" })));
  assert.ok(critique(stills, { master: { integratedLufs: -14, truePeakDbtp: -2, loudnessRangeLu: 8, black: [] } }, { channels: 2 }).findings.some((f) => f.code === "critic.still"));

  const long = timeline([{ start: 0, end: 40 }, ...Array.from({ length: 20 }, (_, i) => ({ start: 40 + i * 7, end: 47 + i * 7 }))]);
  assert.ok(critique(long, { master: { integratedLufs: -14, truePeakDbtp: -2, loudnessRangeLu: 8, black: [] } }, { channels: 2 }).findings.some((f) => f.code === "critic.longShot"));

  const burst = timeline(Array.from({ length: 100 }, (_, i) => ({ start: i * 1.2, end: (i + 1) * 1.2 })));
  assert.ok(critique(burst, { master: { integratedLufs: -14, truePeakDbtp: -2, loudnessRangeLu: 8, black: [] } }, { channels: 2 }).findings.some((f) => f.code === "critic.burst"));
});

test("irrelevant footage and a mono, clipped master block too; a warning only notes", () => {
  const shots = [];
  for (let i = 0; i < 30; i += 1) shots.push({ start: i * 6, end: (i + 1) * 6, type: "clip" });
  const video = shots.map((s, i) => (i % 5 === 2 ? { ...s, ...(i % 10 === 2 ? { counter: true } : { type: "card", kinetic: true }) } : s));
  const sfx = video.filter((v) => v.counter || v.kinetic).map((v) => ({ token: "AUTO-IMPACT", kind: "hit", scene: v.scene, start: v.start + 0.1, end: v.start + 1.2 }));
  const t = timeline(video, { sfx });
  const r = critique(t, { master: { integratedLufs: -12.5, truePeakDbtp: -0.3, loudnessRangeLu: 8, black: [{ start: 10, end: 12, duration: 2 }] } }, { channels: 2, relevance: Array(30).fill(0.1) });
  const codes = new Set(r.findings.map((f) => f.code));
  assert.deepEqual([...codes].sort(), ["critic.black", "critic.loudness", "critic.peak", "critic.relevance"]);
  assert.equal(verdictOf(r.findings), "block");
  assert.equal(verdictOf([{ code: "x", severity: "warn", en: "a", bn: "খ" }]), "pass");
});

test("B1: a black or empty stretch blocks even when it is shorter than blackdetect's 1.5 s floor", () => {
  const shots = [];
  for (let i = 0; i < 30; i += 1) shots.push({ start: i * 6, end: (i + 1) * 6, type: "clip" });
  const t = timeline(shots);
  // The master's own half-second samples found one empty stretch (a 1 s black flash at 15 s);
  // blackdetect saw nothing. The film still does not go out: no frame may be black.
  const r = critique(t, { master: { integratedLufs: -14.1, truePeakDbtp: -1.6, loudnessRangeLu: 8, black: [], empty: [{ start: 15, end: 16, seconds: 1, brightness: 4, entropy: 0.1 }] } }, { channels: 2 });
  const finding = r.findings.find((f) => f.code === "critic.empty");
  assert.ok(finding, "an empty frame is named");
  assert.equal(finding.severity, "block");
  assert.match(finding.en, /15 s/);
  assert.match(finding.bn, /১৫|15/);
  assert.equal(r.verdict, "block");
  // A clean master (no black, no empty) is not blocked for this reason.
  assert.ok(!critique(t, { master: { integratedLufs: -14.1, truePeakDbtp: -1.6, loudnessRangeLu: 8, black: [], empty: [] } }, { channels: 2 }).findings.some((f) => f.code === "critic.empty"));
});

test("B1: a designed card is not an empty picture, but a blank card still is", () => {
  // The motion proof reel showed the rule blocking its own map and timeline cards: a dark ground with drawn
  // type is a design, not a missing picture. The timeline below carries a drawn map card from 30 s to 36 s.
  const shots = [];
  for (let i = 0; i < 30; i += 1) shots.push({ start: i * 6, end: (i + 1) * 6, type: "clip" });
  shots[5] = { start: 30, end: 36, type: "card", map: { lat: 28.4, lon: -80.6, label: "Cape Canaveral" } };
  const master = { integratedLufs: -14.1, truePeakDbtp: -1.6, loudnessRangeLu: 8, black: [], empty: [{ start: 30.5, end: 35.5, seconds: 5, brightness: 30, entropy: 0.33 }] };
  const drawn = critique(timeline(shots), { master }, { channels: 2 });
  assert.ok(!drawn.findings.some((f) => f.code === "critic.empty"), "a drawn map card is not a black frame");
  assert.equal(drawn.findings.find((f) => f.code === "critic.emptyDesign")?.severity, "note", "it is counted and noted");
  // A viewer's comment is a drawn card too, though it is placed as a picture.
  const quoted = shots.map((s) => ({ ...s }));
  quoted[5] = { start: 30, end: 36, type: "clip", licence: `${COMMENT_LICENCE} a viewer's YouTube comment` };
  assert.ok(!critique(timeline(quoted), { master }, { channels: 2 }).findings.some((f) => f.code === "critic.empty"), "a comment card is not a black frame");
  // A card with nothing drawn on it is exactly the blank stand-in B1 bans, and still blocks.
  const bare = shots.map((s) => ({ ...s }));
  bare[5] = { start: 30, end: 36, type: "card" };
  const blank = critique(timeline(bare), { master }, { channels: 2 });
  assert.ok(blank.findings.some((f) => f.code === "critic.empty" && f.severity === "block"), "a blank card still blocks");
});

test("v2: a held minute and a montage minute are measured from the cut times", () => {
  const held = timeline([{ start: 0, end: 60 }, { start: 60, end: 120 }, { start: 120, end: 125 }]);
  const perMinute = cutsPerMinute(held.video);
  assert.deepEqual(perMinute.map((m) => m.cuts), [0, 1, 1], "the cut at 120 s belongs to the third minute");
  assert.equal(perMinute[2].full, false, "the last minute is partial, so its silence is not a held minute");
  const r = critique(held, { master: { integratedLufs: -14, truePeakDbtp: -2, loudnessRangeLu: 8, black: [] } }, { channels: 2 });
  assert.ok(r.findings.some((f) => f.code === "critic.deadMinute"), "a full minute with no cut is called out");
  assert.equal(r.measures.deadMinutes, 1);

  const burst = timeline(Array.from({ length: 60 }, (_, i) => ({ start: i * 1.2, end: (i + 1) * 1.2 })));
  const rb = critique(burst, { master: { integratedLufs: -14, truePeakDbtp: -2, loudnessRangeLu: 8, black: [] } }, { channels: 2 });
  assert.ok(rb.findings.some((f) => f.code === "critic.frenetic" && f.severity === "block"), "a minute of 49 cuts is a block, not an edit");
});

test("v2: a run of one shot type is reported as one look", () => {
  const video = Array.from({ length: 8 }, (_, i) => ({ start: i * 6, end: (i + 1) * 6, shotType: "document" }));
  const r = critique(timeline(video), {}, {});
  assert.ok(r.findings.some((f) => f.code === "critic.variety"), "eight document cards in a row are one look");
  assert.equal(r.measures.longestTypeRun, 8);
});

test("v2: every chapter turn must be marked by a new cue or a riser that lands on it", () => {
  const video = [
    { start: 0, end: 60, type: "clip", chapterTitle: "Chapter 1 · The shop" },
    { start: 60, end: 120, type: "clip", chapterTitle: "Chapter 2 · The debt" },
    { start: 120, end: 240, type: "clip", chapterTitle: "Chapter 3 · America" },
  ];
  const music = [{ cue: "M01", start: 0, end: 60 }, { cue: "M02", start: 60, end: 120 }, { cue: "M02", start: 120, end: 240 }];
  const sfx = [{ token: "AUTO-RISER", kind: "hit", scene: "SC1", start: 58.4, end: 60 }];
  const t = { width: 1920, height: 1080, fps: 30, durationSeconds: 240, video, narration: [], music, sfx };
  const score = chapterMusic(t);
  assert.equal(score.turns, 3);
  assert.deepEqual(score.unmarked.map((u) => u.at), [120], "the third chapter has the same cue and no riser");
  assert.equal(score.coveredShare, 1);
  const r = critique(t, { master: { integratedLufs: -14, truePeakDbtp: -2, loudnessRangeLu: 8, black: [] } }, { channels: 2 });
  assert.ok(r.findings.some((f) => f.code === "critic.chapterMusic" && f.severity === "block"));
  // A riser on the cut marks the turn: the second chapter is not reported.
  assert.ok(!score.unmarked.some((u) => u.at === 60));
  assert.ok(!critique({ ...t, music: music.map((m) => (m.start === 120 ? { ...m, cue: "M03" } : m)), sfx: [] }, { master: { integratedLufs: -14, truePeakDbtp: -2, loudnessRangeLu: 8, black: [] } }, { channels: 2 }).findings.some((f) => f.code === "critic.chapterMusic"));
});

test("v2: the hook is scored from the picture and the words, and a weak opening is sent back", () => {
  const shots = Array.from({ length: 8 }, (_, i) => ({ start: i * 3, end: (i + 1) * 3, type: "clip",url:`https://example.invalid/${i}.mp4` }));
  const strong = timeline(shots, { narration: [{ scene: "SC1", start: 0, end: 12, text: "At nineteen he had forty-seven dollars." }] });
  strong.captions=[{words:"Why did his business survive when others failed?".split(" ").map((text,i)=>({text,start:5+i*.35,end:5+i*.35+.3}))}];
  strong.video[3].counter = true;
  strong.video[4].title = "The Barber of Memphis";strong.video[4].shotType="title";
  const good = hookReport(strong);
  assert.ok(good.score >= 9, `a hook with 8 beats, an early title and a short first sentence scores ${good.score}`);
  assert.equal(good.titleAt, 12);
  assert.equal(good.distinctCuts,7);
  assert.equal(good.audienceQuality,null);
  assert.equal(good.firstSentenceWords, 6);

  const slow = timeline(Array.from({ length: 5 }, (_, i) => ({ start: i * 6, end: (i + 1) * 6, type: "clip" })),
    { narration: [{ scene: "SC1", start: 0, end: 30, text: "This is the story of a man who worked very hard for many years and then everything changed for him in a way nobody expected at all." }] });
  slow.durationSeconds = 300;
  slow.video.push({ start: 30, end: 300, type: "clip" });
  const weak = hookReport(slow);
  assert.ok(weak.score < 5, `a slow, wordy opening scores ${weak.score}`);
  const r = critique(slow, { master: { integratedLufs: -14, truePeakDbtp: -2, loudnessRangeLu: 8, black: [] } }, { channels: 2 });
  assert.ok(r.findings.some((f) => f.code === "critic.hook"), "a weak hook is a finding, not a footnote");
  assert.equal(r.measures.hookScore, weak.score);
});

test("a blurred shot and a brightness jump inside a shot are measured, not declared", () => {
  const text = [
    "frame:0 pts:0 pts_time:0", "lavfi.blur=4.5", "lavfi.signalstats.YAVG=80",
    "frame:1 pts:1 pts_time:0.5", "lavfi.blur=5.1", "lavfi.signalstats.YAVG=82",
    "frame:2 pts:2 pts_time:1", "lavfi.blur=5.0", "lavfi.signalstats.YAVG=140",
    "frame:4 pts:4 pts_time:2", "lavfi.blur=34.0", "lavfi.signalstats.YAVG=60",
    "frame:5 pts:5 pts_time:2.5", "lavfi.blur=33.1", "lavfi.signalstats.YAVG=61",
  ].join("\n");
  const samples = parsePicture(text);
  assert.equal(samples.length, 5);
  const video = [{ id: "SC1-1", start: 0, end: 2, type: "clip" }, { id: "SC1-2", start: 2, end: 4, type: "clip" }, { id: "SC1-3", start: 4, end: 5, type: "black" }];
  const r = blurAndFlicker(samples, video);
  assert.deepEqual(r.blurred.map((b) => b.id), ["SC1-2"], "the box-blurred shot is the blurred one");
  assert.ok(r.blurred[0].value > STANDARD.blurMax);
  assert.deepEqual(r.flicker.map((f) => Math.round(f.at)), [1], "a cut into a dark scene is not flicker; a jump inside a shot is");
  assert.equal(r.shots, 2, "black is not a shot the critic measures");
});

test("the picture of a rendered film is measured: a blurred second shot is found in the file", async () => {
  const probe = spawnSync("ffprobe", ["-version"]);
  if (probe.error || probe.status !== 0) return;
  const dir = mkdtempSync(join(tmpdir(), "blur-"));
  try {
    const film = join(dir, "film.mp4");
    const made = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=320x180:rate=10:duration=4",
      "-filter_complex", "[0:v]split[a][b];[a]trim=start=0:end=2,setpts=PTS-STARTPTS[s];[b]trim=start=2:end=4,setpts=PTS-STARTPTS,boxblur=10:2[bl];[s][bl]concat=n=2:v=1:a=0",
      "-pix_fmt", "yuv420p", film]);
    assert.equal(made.status, 0, String(made.stderr));
    const timeline = { video: [{ id: "SC1-1", start: 0, end: 2, type: "clip" }, { id: "SC1-2", start: 2, end: 4, type: "clip" }] };
    const r = await measurePicture(film, timeline);
    assert.deepEqual(r.blurred.map((b) => b.id), ["SC1-2"]);
    assert.ok(r.blurred[0].value > STANDARD.blurMax);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("what counts as a designed moment: a number, a kinetic line, a chart, a map, a chapter title", () => {
  const got = designedMoments([
    { start: 0, end: 3, type: "clip" },
    { start: 3, end: 6, type: "card", counter: true },
    { start: 6, end: 9, type: "card", kinetic: true },
    { start: 9, end: 12, type: "card", chart: { bars: [] } },
    { start: 12, end: 15, type: "card", chapterTitle: "Chapter 2 · The barber" },
    { start: 15, end: 18, type: "black" },
  ]);
  assert.equal(got.length, 4);
});

test("a graphic laid over a picture counts as a designed moment, from its own time, unless it failed to draw", () => {
  const video = [
    { start: 0, end: 6, type: "clip", moment: { kind: "title", at: 0.5, seconds: 3.6 } },
    { start: 6, end: 12, type: "clip", moment: { kind: "counter", at: 8, seconds: 3.4 } },
    { start: 12, end: 18, type: "clip", moment: { kind: "lowerThird", at: 13, seconds: 3.6, failed: true } },
  ];
  assert.equal(designedMoments(video).length, 2);
  assert.equal(designedAt(video[1]), 8);
  assert.equal(hookReport({ video, narration: [] }).titleAt, 0.5);
});

/** The codes a nearly-good film earns, so a new check can be read on its own. */
function codesOf(extra, evidence = {}) {
  const shots = Array.from({ length: 30 }, (_, i) => ({ start: i * 6, end: (i + 1) * 6 }));
  const t = timeline(shots, extra);
  const r = critique(t, { master: { integratedLufs: -14.2, truePeakDbtp: -1.4, loudnessRangeLu: 8, black: [] } }, { channels: 2, ...evidence });
  return { codes: r.findings.map((f) => f.code), findings: r.findings, measures: r.measures };
}

test("a narrated scene whose voice never reached the film blocks, and the critic names it", () => {
  const narration = [{ scene: "SC1", start: 0, end: 6, text: "The mill opens at dawn." }, { scene: "SC2", start: 6, end: 12, text: "By noon the wheel had stopped." }];
  const missing = codesOf({ narration }, { voiced: ["SC1"] });
  assert.ok(missing.codes.includes("critic.narration"), "a silent scene is a defect");
  assert.equal(missing.measures.narrationCoverage, 0.5);
  assert.match(missing.findings.find((f) => f.code === "critic.narration").en, /SC2/);
  const whole = codesOf({ narration }, { voiced: ["SC1", "SC2"] });
  assert.ok(!whole.codes.includes("critic.narration"), "every narrated scene voiced: no finding");
  assert.equal(whole.measures.narrationCoverage, 1);
});

test("a number placeholder is never spoken or shown: one left in the film blocks", () => {
  const narration = [{ scene: "SC1", start: 0, end: 6, text: "It cost about [C12 low] dollars." }];
  const r = codesOf({ narration });
  assert.ok(r.codes.includes("critic.unresolved"));
  assert.match(r.findings.find((f) => f.code === "critic.unresolved").en, /\[C12 low\]/);
  const clean = codesOf({ narration: [{ scene: "SC1", start: 0, end: 6, text: "It cost about one dollar and fifteen cents." }] });
  assert.ok(!clean.codes.includes("critic.unresolved"));
});

test("subtitles: a hole over the speech blocks, captions that overlap or run past the end block too", () => {
  const narration = [{ scene: "SC1", start: 0, end: 30, text: "words" }];
  const holey = codesOf({ narration, captions: [{ start: 0, end: 5, text: "a" }, { start: 20, end: 30, text: "b" }] });
  assert.ok(holey.codes.includes("critic.subtitles"));
  assert.ok(holey.measures.subtitles.maxGap >= 14, `gap ${holey.measures.subtitles.maxGap}`);
  const tight = codesOf({ narration, captions: [{ start: 0, end: 15, text: "a" }, { start: 15, end: 30, text: "b" }] });
  assert.ok(!tight.codes.includes("critic.subtitles"), "a covered stretch of speech passes");
  const overlap = codesOf({ narration, captions: [{ start: 0, end: 20, text: "a" }, { start: 5, end: 30, text: "b" }] });
  assert.ok(overlap.codes.includes("critic.subtitleTime"));
  assert.equal(subtitleFit(narration, [], 30).coverage, 0);
});

test("footage reused inside ten minutes is a loop; a shot with no media and a lost transition are named", () => {
  const loop = codesOf({ video: timeline(Array.from({ length: 30 }, (_, i) => ({ start: i * 6, end: (i + 1) * 6 }))).video.map((v, i) => (i === 10 ? { ...v, url: "https://cdn/1.mp4" } : v)) });
  assert.ok(loop.codes.includes("critic.repeatWindow"));
  assert.ok(loop.measures.repeatsInWindow >= 1);
  const hole = codesOf({ video: timeline(Array.from({ length: 30 }, (_, i) => ({ start: i * 6, end: (i + 1) * 6, url: i === 3 ? null : undefined }))).video });
  assert.ok(hole.codes.includes("critic.media"));
  const edits = [{ chapter: "C1", scenes: [{ scene: "SC3", transition: "whip" }, { scene: "SC4", transition: "slide" }] }];
  const lost = codesOf({}, { edits });
  assert.ok(lost.codes.includes("critic.transition"));
  assert.deepEqual([lost.measures.transitionsRequired, lost.measures.transitionsMissing], [2, 2]);
  const kept = codesOf({ video: timeline(Array.from({ length: 30 }, (_, i) => ({ start: i * 6, end: (i + 1) * 6, ...(i === 2 ? { transition: "whip" } : {}), ...(i === 3 ? { transition: "slide" } : {}) }))).video }, { edits });
  assert.ok(!kept.codes.includes("critic.transition"), "what the editor asked for is in the film");
  const rationed = codesOf({ video: timeline(Array.from({ length: 30 }, (_, i) => ({ start: i * 6, end: (i + 1) * 6, ...(i === 2 ? { governed: "whip" } : {}), ...(i === 3 ? { transition: "slide" } : {}) }))).video }, { edits });
  assert.equal(rationed.measures.transitionsMissing, 0, "a transition the motion rules refused on purpose is decided, not lost");
});

test("a still's own soft backdrop is design, not a blurred copy; a dark shot is unusable picture", () => {
  const text = [
    "frame:0 pts_time:0", "lavfi.blur=34.0", "lavfi.signalstats.YAVG=120",
    "frame:2 pts_time:1", "lavfi.blur=33.0", "lavfi.signalstats.YAVG=118",
    "frame:4 pts_time:2", "lavfi.blur=5.0", "lavfi.signalstats.YAVG=6",
    "frame:6 pts_time:3", "lavfi.blur=4.8", "lavfi.signalstats.YAVG=7",
  ].join("\n");
  const video = [{ id: "SC1-1", start: 0, end: 2, type: "clip", still: true }, { id: "SC1-2", start: 2, end: 4, type: "clip" }];
  const r = blurAndFlicker(parsePicture(text), video);
  assert.deepEqual(r.blurred, [], "a photograph framed over its own blur is not a blurred copy");
  assert.deepEqual(r.blurredDesigned.map((b) => b.id), ["SC1-1"]);
  assert.deepEqual(r.dark.map((d) => d.id), ["SC1-2"], "an almost black footage shot is named");
  assert.ok(designedStill({ type: "card", counter: true }));
  assert.ok(!designedStill({ type: "clip" }));
});

test("a cut is not a flicker: a jump on a shot's own edge is the next picture", () => {
  const text = [
    "frame:0 pts_time:0", "lavfi.blur=5", "lavfi.signalstats.YAVG=80",
    "frame:2 pts_time:1", "lavfi.blur=5", "lavfi.signalstats.YAVG=82",
    "frame:4 pts_time:1.8", "lavfi.blur=5", "lavfi.signalstats.YAVG=150",
    "frame:5 pts_time:2.5", "lavfi.blur=5", "lavfi.signalstats.YAVG=60",
    "frame:8 pts_time:4", "lavfi.blur=5", "lavfi.signalstats.YAVG=160",
  ].join("\n");
  const video = [{ id: "SC1-1", start: 0, end: 2, type: "clip" }, { id: "SC1-2", start: 2, end: 6, type: "clip" }];
  const r = blurAndFlicker(parsePicture(text), video);
  assert.deepEqual(r.flicker.map((f) => f.id), ["SC1-2"], "only the jump well inside a shot counts");
});

test("the Craft Ledger's targets add notes and a craft index, never a block", async () => {
  const { calibratedDoctrine, emptyLedger } = await import("../engine/src/craft-memory.mjs");
  const shots = [];
  for (let i = 0; i < 30; i += 1) shots.push({ start: i * 6, end: (i + 1) * 6, type: "clip" });
  const video = shots.map((s, i) => (i % 5 === 2 ? { ...s, counter: true } : s));
  const sfx = video.filter((v) => v.counter).map((v) => ({ token: "AUTO-IMPACT", kind: "hit", scene: v.scene, start: v.start + 0.1, end: v.start + 1.2 }));
  const master = { master: { integratedLufs: -14.2, truePeakDbtp: -1.4, loudnessRangeLu: 8, black: [] } };
  const plain = critique(timeline(video, { sfx }), master, { channels: 2 });
  assert.equal(plain.craft, undefined, "no targets, no craft section");
  const r = critique(timeline(video, { sfx }), master, { channels: 2, craft: { ...calibratedDoctrine(emptyLedger(), "history"), filmId: "f1" } });
  assert.equal(r.verdict, "pass", "craft notes never block");
  assert.ok(r.craft && r.craft.index > 0 && r.craft.index < 100, `index ${r.craft?.index}`);
  assert.equal(r.craft.filmId, "f1");
  assert.equal(r.craft.genre, "history");
  const notes = r.findings.filter((f) => f.code === "craft.below");
  assert.ok(notes.length >= 1 && notes.every((f) => f.severity === "note" && f.en.length > 10 && f.bn.length > 10));
  assert.ok(notes.some((f) => /cuts in the first 30 s/.test(f.en)), "5 cuts against the history target of 6");
});

test("a short film is a note for a voice film (the owner's recording sets its length) and a block for an idea or script film", () => {
  const shots = Array.from({ length: 6 }, (_, i) => ({ start: i * 6, end: (i + 1) * 6 }));
  const master = { master: { integratedLufs: -14.2, truePeakDbtp: -1.4, loudnessRangeLu: 8, black: [] } };
  const severity = (/** @type {any} */ evidence) => critique(timeline(shots, {}), master, { channels: 2, ...evidence }).findings.find((f) => f.code === "critic.short")?.severity;
  assert.equal(severity({}), "block", "a script film of 36 s is still too short");
  assert.equal(severity({ voiceFilm: true }), "note", "a voice film of 36 s is the owner's choice");
});

test("voice-film captions are held through the pauses, so the speech between sentences is not left without a caption", async () => {
  const { captionsForVoice, captionsFromWords } = await import("../engine/src/timeline.mjs");
  // Three sentences of a 38 s recording, a 2 s pause after each (the shape of film e0b87efb: 13% of the speech had no caption).
  const words = [];
  for (const [from, to] of [[0.4, 9], [11, 21], [23, 36.6]]) for (let t = from, n = 0; t < to; t += (to - from) / 10, n += 1) words.push({ text: n === 9 ? "end." : "word", start: t, end: t + (to - from) / 10 - 0.05 });
  const narration = [{ scene: "SC1", start: 0, end: 10, text: "a" }, { scene: "SC2", start: 10, end: 22, text: "b" }, { scene: "SC3", start: 22, end: 38, text: "c" }];
  const bare = subtitleFit(narration, captionsFromWords(words), 38);
  const held = subtitleFit(narration, captionsForVoice(words, 38), 38);
  assert.ok(held.coverage > 0.97, `held coverage ${held.coverage}`);
  assert.ok(held.coverage > bare.coverage, "holding the captions adds coverage");
  assert.ok(held.maxGap < 1, `longest hole ${held.maxGap} s`);
  assert.equal(held.overlap, 0);
});

test("picture taste: small pictures in black, a repeated picture, a logo and text on black each block, in both languages", () => {
  const t = timeline([{ start: 0, end: 4 }, { start: 4, end: 8 }]);
  const clean = critique(t, {}, { taste: { unfilled: [], repeats: [], logos: [], cards: [] } });
  for (const code of ["critic.unfilled", "critic.samePicture", "critic.logo", "critic.textOnBlack"]) assert.ok(!clean.findings.some((f) => f.code === code), `${code} stays quiet on a clean film`);
  const r = critique(t, {}, { taste: { unfilled: [{ id: "s2", filled: 0.4 }], repeats: [{ a: "s1", b: "s2", bits: 2, consecutive: true }], logos: [{ id: "s1", corner: "top-left" }], cards: [{ id: "s4" }] } });
  assert.equal(r.verdict, "block");
  for (const code of ["critic.unfilled", "critic.samePicture", "critic.logo", "critic.textOnBlack"]) {
    const f = r.findings.find((x) => x.code === code);
    assert.ok(f && f.severity === "block", `${code} blocks`);
    assert.ok(f.en.length > 20 && /[ঀ-৿]/.test(f.bn), `${code} says why in English and Bangla`);
  }
  assert.equal(r.measures.unfilledShots, 1);
  assert.equal(r.measures.samePictures, 1);
});

test("picture taste: no evidence (an older render) adds nothing, so the gate is only stricter", () => {
  const t = timeline([{ start: 0, end: 4 }]);
  const a = critique(t, {}, {});
  assert.ok(!a.findings.some((f) => /^critic\.(unfilled|samePicture|logo|textOnBlack)$/.test(f.code)));
});

test("the opening rules are measured on the finished film's own words: a late question and a long lecture are notes, never a block", () => {
  const shots = Array.from({ length: 30 }, (_, i) => ({ start: i * 6, end: (i + 1) * 6 }));
  const late = timeline(shots, {
    captions: [
      { start: 0, end: 4, text: "The plan was signed that spring." },
      { start: 4, end: 8, text: "The dam stood three hundred feet tall." },
      { start: 8, end: 12, text: "The fill was packed in layers." },
      { start: 12, end: 16, text: "The layers were rolled flat by machine." },
      { start: 16, end: 20, text: "The designs were approved in the spring." },
      { start: 20, end: 25, text: "The valley was surveyed first." },
      { start: 25, end: 30, text: "The ground was stripped bare." },
      { start: 30, end: 35, text: "Who saw it coming?" },
      { start: 70, end: 73, text: "Arthur Brown was there." },
    ],
  });
  const o = openingReport(late);
  assert.equal(o.questionAt, 30);
  assert.equal(o.personAt, 70);
  assert.equal(o.lecture.from, 0);
  assert.ok(o.lecture.seconds > 15, `lecture ${o.lecture.seconds} s`);
  const r = critique(late, { master: { integratedLufs: -14, truePeakDbtp: -1.4, loudnessRangeLu: 8, black: [] } }, { channels: 2 });
  const notes = r.advisory.map((f) => f.code);
  assert.ok(notes.includes("critic.openingQuestion") && notes.includes("critic.openingPerson") && notes.includes("critic.openingLecture"));
  for (const f of r.advisory) assert.equal(f.severity, "note");
  assert.ok(!r.findings.some((f) => String(f.code).startsWith("critic.opening") && f.code !== "critic.opening"), "opening rules never enter the findings");
  assert.equal(r.measures.opening.questionAt, 30);
  assert.ok(r.measures.opening.lectureSeconds > 15);

  const early = timeline(shots, {
    captions: [
      { start: 0, end: 4, text: "The warning came too late." },
      { start: 4, end: 8, text: "Why did the dam break?" },
      { start: 8, end: 12, text: "Arthur Brown watched the crack." },
    ],
  });
  const good = critique(early, { master: { integratedLufs: -14, truePeakDbtp: -1.4, loudnessRangeLu: 8, black: [] } }, { channels: 2 });
  assert.deepEqual(good.advisory.filter((f) => String(f.code).startsWith("critic.opening")), []);
});

test("the reference bar's practice targets are advisory: listed in the report, never in the findings or the verdict", async () => {
  const { critique, reportCritic } = await import("./critic.mjs");
  const r = critique({ durationSeconds: 180, video: [{ type: "clip", start: 0, end: 90 }, { type: "clip", start: 90, end: 180 }], narration: [{ start: 0, end: 170, text: "The wall held for years and nobody looked at it again." }] });
  assert.ok(r.advisory.some((f) => f.code === "critic.practiceBelow"));
  assert.ok(!r.findings.some((f) => f.code === "critic.practiceBelow"));
  assert.match(reportCritic(r), /Reference bar \(advisory\)/);
});

test("W8: the look run is the picture on screen, not the plan's TYPE", () => {
  // Every shot typed live-video by the plan, but stills and footage alternate: no run of one look.
  const mixed = Array.from({ length: 8 }, (_, i) => ({ id: `S${i}`, start: i * 4, end: (i + 1) * 4, type: "clip", url: `p${i}.${i % 2 ? "mp4" : "jpg"}`, ...(i % 2 ? {} : { still: true }), shotType: "live-video" }));
  const r = critique(timeline(mixed), {}, {});
  assert.ok(!r.findings.some((f) => f.code === "critic.variety"), "still and moving footage alternate: no one look");
  assert.equal(r.measures.longestTypeRun, 1);
  // Seven stills under one grade, typed alternately by the plan: one look on screen.
  const flat = Array.from({ length: 7 }, (_, i) => ({ id: `F${i}`, start: i * 4, end: (i + 1) * 4, type: "clip", url: `f${i}.jpg`, still: true, shotType: i % 2 ? "photo-2.5D" : "live-video" }));
  const rf = critique(timeline(flat), {}, {});
  const found = rf.findings.find((f) => f.code === "critic.variety");
  assert.ok(found, "seven stills in one grade are one look whatever the plan typed");
  assert.match(String(found?.en), /still · house/);
});

test("a crew finding with no code is named by its role, never printed as 'undefined' (test film 13)", () => {
  const shots = [];
  for (let i = 0; i < 30; i += 1) shots.push({ start: i * 6, end: (i + 1) * 6, type: "clip" });
  const master = { integratedLufs: -14.2, truePeakDbtp: -1.4, loudnessRangeLu: 8, black: [] };
  const r = critique(timeline(shots), { master }, { channels: 2, agents: { results: [{ role: "edit-rhythm", findings: [{ shot: "SC0003-1", severity: "block", reason: "held too long" }] }] } });
  const f = r.findings.find((x) => x.code === "critic.crewFinding");
  assert.ok(f, "the finding keeps a code");
  assert.match(f.en, /edit-rhythm check flagged 1 shot\(s\) \(SC0003-1\): held too long/);
  assert.ok(!r.findings.some((x) => x.code === undefined || /undefined/.test(String(x.en))));
});

test("W3: a lighthouse beam sweeping a night shot is not flicker; the same jump in a day shot is", () => {
  const text = (/** @type {number} */ a, /** @type {number} */ b) => [
    "frame:0 pts_time:0", "lavfi.blur=5", `lavfi.signalstats.YAVG=${a}`,
    "frame:2 pts_time:1.5", "lavfi.blur=5", `lavfi.signalstats.YAVG=${b}`,
    "frame:4 pts_time:3", "lavfi.blur=5", `lavfi.signalstats.YAVG=${a}`,
  ].join("\n");
  const video = [{ id: "N1", start: 0, end: 4, type: "clip" }];
  assert.equal(blurAndFlicker(parsePicture(text(25, 70)), video).flicker.length, 0, "night: beam 25 -> 70 is the picture's own light");
  assert.ok(blurAndFlicker(parsePicture(text(90, 135)), video).flicker.length >= 1, "day: a 45 jump is flicker");
  assert.ok(blurAndFlicker(parsePicture(text(20, 120)), video).flicker.length >= 1, "night: a violent 100 swing still counts");
});

test("W3 r2: a crew finding with no shot, role, code or reason is not a block", () => {
  const shots = [];
  for (let i = 0; i < 30; i += 1) shots.push({ start: i * 6, end: (i + 1) * 6, type: "clip" });
  const master = { integratedLufs: -14.2, truePeakDbtp: -1.4, loudnessRangeLu: 8, black: [] };
  const r = critique(timeline(shots), { master }, { channels: 2, agents: { results: [{ findings: [{ severity: "block" }] }] } });
  assert.ok(!r.findings.some((x) => x.code === "critic.crewFinding"));
});

test("a film-wide finding prints its own reason: the visual-sync block is visible, recipe and retention say what is off", () => {
  const shots = Array.from({ length: 30 }, (_, i) => ({ start: i * 6, end: (i + 1) * 6, type: "clip" }));
  const master = { integratedLufs: -14.2, truePeakDbtp: -1.4, loudnessRangeLu: 8, black: [] };
  const [vs] = visualSyncFindings({ pass: false, accuracy: 0.52, withinSeconds: 0.5, passShare: 0.6, noPicture: 105 }).findings;
  const r = critique(timeline(shots), { master }, { channels: 2, agents: { results: [], plan: [vs, { code: "recipe.deviation", severity: "warn", note: "shot seconds is 9" }, { code: "retention.longform", severity: "warn", note: "no teaser" }] } });
  const by = (code) => r.findings.find((f) => f.code === code);
  assert.equal(by("critic.visualSync").severity, "block");
  assert.match(by("critic.visualSync").en, /only 52%.*105 have no picture/);
  assert.match(by("critic.visualSync").bn, /only 52%/);
  assert.match(by("recipe.deviation").en, /shot seconds is 9/);
  assert.match(by("retention.longform").en, /no teaser/);
});

test("an empty half-second the edit drew (white flash, a card's fade) is not a black frame; black and long stretches still are", () => {
  const video = [{ id: "A", type: "clip", start: 0, end: 679.23 }, { id: "B", type: "clip", start: 679.23, end: 683, transition: "flash" }, { id: "C", type: "card", shotType: "chart", start: 683, end: 690 }, { id: "D", type: "clip", start: 690, end: 700 }];
  const cards = [video[2]];
  const e = (start, brightness, seconds = 0.5) => ({ start, end: start + seconds, seconds, brightness, entropy: 0.1 });
  assert.equal(designedDip(e(679, 235), video, cards), true, "the white of a flash cut");
  assert.equal(designedDip(e(690, 31), video, cards), true, "a card fading out to dark");
  assert.equal(designedDip(e(682.5, 36), video, cards), true, "a card fading in");
  assert.equal(designedDip(e(695, 235), video, cards), false, "white with no flash there");
  assert.equal(designedDip(e(690, 16), video, cards), false, "a black frame beside a card");
  assert.equal(designedDip(e(679, 16), video, cards), false, "black where a flash should be");
  assert.equal(designedDip(e(690, 31, 5), video, cards), false, "a long dark stretch");
  assert.equal(designedDip(e(696, 31), video, cards), false, "a dark half-second in a picture");
});

test("a leak, zoom or whip between two samples is not flicker; the same jump later in the shot is", () => {
  const video = [{ id: "A", type: "clip", start: 0, end: 5 }, { id: "B", type: "clip", start: 5, end: 10, transition: "leak" }];
  const at = (t, luma) => ({ t, blur: 1, luma });
  const run = (samples, v = video) => blurAndFlicker(samples, v).flicker.length;
  assert.equal(run([at(5.5, 140), at(6, 95)]), 0, "the glow leaving");
  assert.equal(run([at(7.5, 140), at(8, 95)]), 1, "a jump after the glow is flicker");
  assert.equal(run([at(5.5, 140), at(6, 95)], [video[0], { ...video[1], transition: undefined }]), 1, "no transition, flicker");
});

test("hard screen: real Old River 705 pattern (late title/question) is not a 10; repeats and missing timing earn no credit",()=>{
  const shots=Array.from({length:10},(_,i)=>({start:i*3,end:(i+1)*3,type:"clip",url:`https://example.invalid/${i}.mp4`}));
  const t=timeline(shots,{narration:[{scene:"SC1",start:0,end:10,text:"The Low Sill was taking more water than ever."}]});
  t.video[7].title="Old River Control";t.video[7].shotType="title";t.video[1].counter=true;t.video[4].counter=true;
  t.durationSeconds=2161;
  t.captions=[{words:"Why would the biggest river in America want to leave its own bed?".split(" ").map((text,i)=>({text,start:84.11+i*.32,end:84.11+i*.32+.3}))}];
  const h=hookReport(t);assert.equal(h.score,7);assert.equal(h.timingStatus,"late-explicit-or-promise");assert.equal(h.audienceQuality,null);
  const r=critique(t,{master:{integratedLufs:-14,truePeakDbtp:-2,loudnessRangeLu:8,black:[]}},{channels:2});
  assert.ok(r.findings.some(f=>f.code==="critic.hookEvidence"));
  const repeated={...t,video:t.video.map(v=>({...v,url:"https://example.invalid/same.mp4"})),captions:[]};
  const q=hookReport(repeated);assert.equal(q.distinctCuts,0);assert.equal(q.timingStatus,"unverified");assert.ok(q.score<h.score);assert.equal(q.audienceQuality,null);
});

test("the hard screen refuses corrupted word clocks without guessing a spoken question",()=>{
  const t=timeline([{start:0,end:5,type:"clip",url:"https://example.invalid/a.mp4"}],{narration:[{scene:"SC1",start:0,end:8,text:"Why did they choose the wrong reading?"}]});
  const words="Why did they choose the wrong reading?".split(" ").map((text,i)=>({text,start:i,end:i+.8}));
  words[3].start=0;
  t.captions=[{words}];
  const h=hookReport(t);assert.equal(h.timedWordsUsable,false);assert.equal(h.timingStatus,"unverified");assert.equal(h.audienceQuality,null);
});


test("an exact visible topic anchor can precede a later cinematic title, but a generic place label cannot",()=>{
  const video=[{start:0,end:5,type:"card",graphic:{template:"gauges",data:{title:"Deepwater Horizon test schematic"}}},{start:5,end:10,type:"clip",url:"https://example.invalid/water.mp4",title:"Gulf of Mexico"},{start:21,end:24,type:"card",shotType:"title",text:"Deepwater Horizon"}];
  const t=timeline(video);
  const anchored=hookReport(t);assert.equal(anchored.titleAt,21);assert.equal(anchored.topicAnchorAt,0);
  video[0].graphic.data.title="An oil rig";assert.equal(hookReport(t).topicAnchorAt,null);
});

test("29 Dec: the opening plate on the first picture is a visible topic anchor",()=>{
  const video=[{start:0,end:4,type:"clip",url:"https://example.invalid/fire.mp4",dateStamp:"DEEPWATER HORIZON · APRIL 20, 2010"},{start:4,end:8,type:"clip",url:"https://example.invalid/sea.mp4"},{start:21,end:24,type:"card",shotType:"title",text:"Deepwater Horizon"}];
  assert.equal(hookReport(timeline(video)).topicAnchorAt,0);
  video[0].dateStamp="APRIL 20, 2010";assert.equal(hookReport(timeline(video)).topicAnchorAt,null);
});

test("known unresolved historical opening pictures are a release blocker, not a pacing score pass",()=>{
  const t=timeline(Array.from({length:10},(_,i)=>({start:i*3,end:(i+1)*3,type:"clip",url:`https://example.invalid/${i}.mp4`})));
  t.durationSeconds=1980;
  t.hookPhaseUnverified=[{id:"SC0004-1",start:28.9,source:"Prado Dam"},{id:"SC0009-1",start:64.63,source:"Old River auxiliary rendering"}];
  const h=hookReport(t);
  assert.equal(h.sourcePhaseStatus,"unresolved");assert.equal(h.sourcePhaseUnverified,2);assert.ok(h.score<=5);assert.equal(h.audienceQuality,null);
  const result=critique(t,{master:{integratedLufs:-14,truePeakDbtp:-2,loudnessRangeLu:8,black:[]}},{channels:2});
  assert.ok(result.findings.some(f=>f.code==="critic.hookSourcePhase"&&f.severity==="block"));
  const legacy={...t,notes:["cold open: 2 known opening source phase(s) remain unverified: SC1 wrong; SC2 wrong"]};
  delete legacy.hookPhaseUnverified;
  assert.equal(hookReport(legacy).sourcePhaseUnverified,2);
  const repaired={...legacy,hookPhaseUnverified:[]};
  assert.equal(hookReport(repaired).sourcePhaseStatus,"checked");
  assert.ok(!critique(repaired,{master:{integratedLufs:-14,truePeakDbtp:-2,loudnessRangeLu:8,black:[]}},{channels:2}).findings.some(f=>f.code==="critic.hookSourcePhase"));
});
