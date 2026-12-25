/**
 * Box 12 (BIG-7 Part 1): the proof loop. The numbers of a finished film that the Boss used to read frame by frame, as code:
 * each one against its target, and each miss names the file that owns it. Pure: the caller passes what the run wrote
 * (timeline, match-score.json, sound-score.json, the report's master). A number the run did not write is null and says
 * "not measured"; it never counts as a pass.
 */
import { filmMotion } from "./film-motion.mjs";

import { repeatsWithin } from "./footage-variety.mjs";
import { footageKey } from "./footage-key.mjs";

/** Which file owns which miss (docs/missions/round3/WORK-BOARD.md). */
export const OWNERS = Object.freeze({
  distinctPictures: "render/asset-rank/rerank.mjs",
  namesSubject: "render/asset-rank/rerank.mjs",
  blackFrames: "render/clip-probe.mjs",
  freezes: "engine/src/motion.mjs",
  cardsDrawn: "render/render-film.mjs",
  firstThirtyCuts: "engine/src/shot-plan.mjs",
  syncOffsets: "render/render-film.mjs",
  masterGate: "render/release-gate.mjs",
  softPictures: "engine/src/sharpness.mjs",
  openingTitleCard: "engine/src/shot-plan.mjs",
  avgShotSeconds: "engine/src/shot-plan.mjs",
  longestShotSeconds: "engine/src/shot-plan.mjs",
  longestStillSeconds: "engine/src/pacing.mjs",
  stillsWithMotionShare: "engine/src/pacing.mjs",
  patternBreaksPerMinute: "engine/src/shot-plan.mjs",
  coldOpenHook: "engine/src/shot-plan.mjs",
  repeatsWithin60: "engine/src/footage-variety.mjs",
  soundScore: "engine/src/sound-score.mjs",
  masterLoudness: "render/mix.mjs",
  wordsUnderPictures: "engine/src/word-lower-thirds.mjs",
});

/**
 * @param {{ video?: any[], captions?: any[], sfx?: any[], wordMatch?: any, planned?: { designed?: number }, report?: any, match?: any, sound?: any, soft?: number | null, targets?: { distinctShare?: number, namesShare?: number, firstThirtyCutsMin?: number } }} f
 * @returns {{ numbers: { id: string, value: number | null, target: string, ok: boolean | null, owner: string, reason: string }[], misses: string[], measured: number }}
 */
export function proofNumbers(f) {
  const t = { distinctShare: 0.9, namesShare: 90, firstThirtyCutsMin: 8, ...(f.targets ?? {}) };
  const video = f.video ?? [];
  const pics = video.filter((v) => v?.url);
  /** @type {{ id: string, value: number | null, target: string, ok: boolean | null, owner: string, reason: string }[]} */
  const numbers = [];
  const add = (/** @type {keyof typeof OWNERS} */ id, /** @type {number | null} */ value, /** @type {string} */ target, /** @type {boolean | null} */ ok, /** @type {string} */ reason) =>
    numbers.push({ id, value, target, ok: value === null ? null : ok, owner: OWNERS[id], reason: value === null ? `not measured: ${reason}` : reason });
  if (pics.length) {
    // The beats of one shot ("SC0002-1.2" of "SC0002-1": camera moves on the same take) count as that one shot.
    // So does a held picture: a card or beat that keeps the picture of the shot beside it (`contiguous`) shows no
    // new picture (run 50845485678: 336 "picture shots", ~109 of them holds of the shot before).
    const timed = [...pics].sort((a, b) => Number(a.start ?? 0) - Number(b.start ?? 0));
    const own = timed.filter((v, i) => !(v.contiguous && [timed[i - 1], timed[i + 1]].some((n) => n && String(n.url) === String(v.url))));
    const shots = [...new Map(own.map((v, i) => [v.id == null ? i : `${String(v.id).replace(/\.\d+$/, "")}|${v.url}`, v])).values()];
    // A part of a long archive film (its in-point a minute or more apart) is different footage of the same file.
    const distinct = new Set(shots.map((v) => footageKey(v))).size;
    const share = Math.round((distinct / shots.length) * 1000) / 1000;
    add("distinctPictures", share, `>= ${t.distinctShare}`, share >= t.distinctShare, `${distinct} distinct pictures over ${shots.length} picture shots`);
  } else add("distinctPictures", null, `>= ${t.distinctShare}`, null, "the timeline has no picture shots");
  if (typeof f.match?.share === "number") add("namesSubject", f.match.share, `>= ${t.namesShare}%`, f.match.share >= t.namesShare, `${f.match.matched} of ${f.match.shots} shots show their words`);
  else add("namesSubject", null, `>= ${t.namesShare}%`, null, "no run/match-score.json");
  const black = f.report?.master?.black;
  if (Array.isArray(black)) add("blackFrames", black.length, "0", black.length === 0, `${black.length} black stretch(es) in the master`);
  else add("blackFrames", null, "0", null, "the report has no black measurement");
  const freezes = f.report?.master?.freezes;
  if (Array.isArray(freezes)) add("freezes", freezes.length, "0", freezes.length === 0, `${freezes.length} frozen stretch(es) of 2 s or more`);
  else add("freezes", null, "0", null, "the report has no freeze measurement");
  // Cards: what the renderer set out to draw against what it drew (its own counts, 3D reconstructions included), less the drawn cards its critic
  // found empty. The older count set two different lists of the timeline against each other (51662354523: "151 drawn of 37 planned") and could
  // not tell a lost card from a drawn one; it stays in the words of the number, so old and new films can be compared.
  const listed = video.filter((v) => v?.graphic || v?.counter || v?.map || v?.chart || v?.kinetic || v?.split || v?.moment).length;
  const stats = f.report?.stats;
  if (typeof stats?.designedPlanned === "number" && typeof stats.designedShots === "number") {
    const drawnIds = new Set(video.filter((v) => v?.graphic).map((v) => String(v.id)));
    const found = (f.report?.agents?.results ?? []).flatMap((/** @type {any} */ r) => r?.findings ?? []);
    const empty = new Set(found.filter((/** @type {any} */ x) => x?.code === "critic.diagram" && x.severity === "block" && drawnIds.has(String(x.shot))).map((/** @type {any} */ x) => String(x.shot))).size;
    const drawn = stats.designedShots + (Number(stats.threeDShots) || 0) - empty, plan = stats.designedPlanned;
    const older = typeof f.planned?.designed === "number" ? `; the count used until 25 Dec 2026: ${listed} of ${f.planned.designed}` : "";
    add("cardsDrawn", drawn, `>= ${plan} planned`, drawn >= plan, `${drawn} designed cards drawn of ${plan} planned, ${empty} found empty${older}`);
  } else add("cardsDrawn", null, ">= planned", null, "the report does not count the planned cards");
  // A planned shot at 0 is not a cut. Holding the same photo, or continuing
  // the same take across an internal scene/beat boundary, is not another cut.
  // This remains a plan count: actual rendered cut detection is separate.
  const opening = video.filter((v) => Number.isFinite(Number(v?.start)) && Number(v.start) >= 0 && Number(v.start) < 30).sort((a, b) => Number(a.start) - Number(b.start));
  const first = opening.filter((v, i) => {
    if (!i || Number(v.start) <= Number(opening[i - 1].start)) return false;
    const prev = opening[i - 1];
    if (v.url && prev.url === v.url && !v.transition) {
      const nextIn = Number(v.sourceIn), priorIn = Number(prev.sourceIn);
      if (v.contiguous || prev.still && v.still || Number.isFinite(nextIn) && Number.isFinite(priorIn)
          && Math.abs(nextIn - priorIn - (Number(v.start) - Number(prev.start)) * (Number(prev.speed) || 1)) < 0.12) return false;
    }
    return true;
  }).length;
  if (opening.length) add("firstThirtyCuts", first, `>= ${t.firstThirtyCutsMin}`, first >= t.firstThirtyCutsMin, `${first} planned picture changes in the first 30 s (not a rendered cut count)`);
  else add("firstThirtyCuts", null, `>= ${t.firstThirtyCutsMin}`, null, "no timed opening");
  // C2: the sound card's own score (acts, breath, hit, duck, sync, loudness) and the master's loudness, as numbers.
  if (typeof f.sound?.score === "number") add("soundScore", f.sound.score, ">= 8 (of 10)", f.sound.score >= 8, `${f.sound.score}/10 over ${f.sound.measuredParts ?? "?"} measured part(s)`);
  else add("soundScore", null, ">= 8", null, "no <film>.sound-score.json");
  const loudness = f.sound?.parts?.find((/** @type {any} */ p) => p.id === "loudness");
  if (loudness?.measured) add("masterLoudness", loudness.value?.lufs ?? null, "-16 to -14 LUFS, true peak <= -1 dBTP", loudness.value?.lufs >= -16 && loudness.value?.lufs <= -14 && (loudness.value?.truePeak ?? 0) <= -1, loudness.reason);
  else add("masterLoudness", null, "-16 to -14 LUFS", null, "no master loudness in the sound score");
  // C3: the share of picture shots whose own record shares a word with the words under them (floor 80%).
  if (typeof f.wordMatch?.share === "number") add("wordsUnderPictures", f.wordMatch.share, ">= 80%", f.wordMatch.ok === true, `${f.wordMatch.matched} of ${f.wordMatch.shots} shots show a word they speak; ${f.wordMatch.lowerThirds ?? 0} lower-third(s), ${f.wordMatch.maps ?? 0} map(s)`);
  else add("wordsUnderPictures", null, ">= 80%", null, "no picture/word match in the timeline");
  const sync = f.sound?.parts?.find((/** @type {any} */ p) => p.id === "sync");
  if (sync?.measured) add("syncOffsets", sync.value.off, "0 off by more than 0.3 s", sync.value.off === 0, sync.reason);
  else add("syncOffsets", null, "0 off", null, "no sync measurement");
  if (f.report?.master?.verdict || f.report?.gate?.verdict) add("masterGate", f.report.master?.verdict === "block" || f.report.gate?.verdict === "block" ? 1 : 0, "pass", (f.report.master?.verdict ?? f.report.gate?.verdict) !== "block", `master gate: ${f.report.master?.verdict ?? f.report.gate?.verdict}`);
  else add("masterGate", null, "pass", null, "no master gate verdict beside the report");
  if (typeof f.soft === "number") add("softPictures", f.soft, "0 left", f.soft === 0, `${f.soft} soft picture(s) kept although a sharper one of the same subject was offered`);
  else add("softPictures", null, "0 left", null, "no sharpness numbers (older cache)");
  // T6 (hook and pace): no title card first, a cut every 3-5 s (average at most 5), no shot over 8 s, no picture twice within 60 s.
  const timed = [...video].filter((v) => Number.isFinite(Number(v?.start))).sort((a, b) => Number(a.start) - Number(b.start));
  const lens = timed.map((v, i) => (Number.isFinite(Number(v.end)) ? Number(v.end) : Number(timed[i + 1]?.start)) - Number(v.start)).filter((d) => Number.isFinite(d) && d > 0);
  const r2 = (/** @type {number} */ n) => Math.round(n * 100) / 100;
  if (timed.length) {
    const t0 = timed[0];
    const titleFirst = t0.type === "card" && (t0.shotType === "title" || Boolean(t0.chapterTitle)) ? 1 : 0;
    add("openingTitleCard", titleFirst, "0 (open on a real picture)", titleFirst === 0, titleFirst ? "the film opens on a title card" : "the film opens on a picture or a designed hook, not a title card");
  } else add("openingTitleCard", null, "0", null, "no timeline");
  if (lens.length) {
    const avg = r2(lens.reduce((a, b) => a + b, 0) / lens.length), longest = r2(Math.max(...lens));
    add("avgShotSeconds", avg, "<= 5", avg <= 5, `${lens.length} shots average ${avg} s`);
    add("longestShotSeconds", longest, "<= 8", longest <= 8, `the longest shot is ${longest} s`);
    // B1: the motion grammar. A still is a shot too, every still moves its own way, the picture changes register at
    // least every 30 s, and the film opens on its strongest moment before the title.
    const motion = filmMotion(video, { captions: f.captions, sfx: f.sfx });
    if (motion.stills) add("longestStillSeconds", motion.longestStillSeconds, "<= 6", (motion.longestStillSeconds ?? 0) <= 6, `the longest still is ${motion.longestStillSeconds} s`);
    else add("longestStillSeconds", null, "<= 6", null, "no still shots");
    if (motion.stills) add("stillsWithMotionShare", motion.stillsWithMotionShare, "= 1", motion.stillsWithMotion === motion.stills, `${motion.stillsWithMotion} of ${motion.stills} stills carry a camera move`);
    else add("stillsWithMotionShare", null, "= 1", null, "no still shots");
    add("patternBreaksPerMinute", motion.patternBreaksPerMinute, ">= 2 (a break every 30 s)", motion.maxPatternGapSeconds <= 30, `${motion.patternBreaks} pattern breaks, the longest stretch without one ${motion.maxPatternGapSeconds} s`);
    add("coldOpenHook", motion.coldOpen.ok ? 1 : 0, "1 (moment, a sound hit, then the title by 40 s)", motion.coldOpen.ok, motion.coldOpen.ok ? `opens on its strongest moment (${motion.coldOpen.momentAt} s), title at ${motion.coldOpen.titleAt} s` : `cold open: moment at ${motion.coldOpen.momentAt ?? "never"} s, title at ${motion.coldOpen.titleAt ?? "never"} s, sound hit ${motion.coldOpen.titleHit ? "yes" : "no"}`);
  } else { add("avgShotSeconds", null, "<= 5", null, "no shot lengths"); add("longestShotSeconds", null, "<= 8", null, "no shot lengths"); add("longestStillSeconds", null, "<= 6", null, "no shot lengths"); add("stillsWithMotionShare", null, "= 1", null, "no shot lengths"); add("patternBreaksPerMinute", null, ">= 2", null, "no shot lengths"); add("coldOpenHook", null, "1", null, "no shot lengths"); }
  if (pics.length) {
    // F1: the builder's own 60 s floor (engine/src/footage-variety.mjs repeated this count; now there is one implementation).
    const again = repeatsWithin(pics);
    add("repeatsWithin60", again, "0", again === 0, `${again} picture(s) shown again within 60 s`);
  } else add("repeatsWithin60", null, "0", null, "the timeline has no picture shots");
  const misses = numbers.filter((n) => n.ok === false).map((n) => `${n.id}: ${n.reason} (target ${n.target}); fix in ${n.owner}`);
  return { numbers, misses, measured: numbers.filter((n) => n.ok !== null).length };
}

/** film.proof.md: the readable copy of the numbers. @param {ReturnType<typeof proofNumbers>} p */
export function proofMarkdown(p) {
  return ["# Film proof", "", `${p.measured} of ${p.numbers.length} numbers measured, ${p.misses.length} missed.`, "", "| number | value | target | ok | owner |", "|---|---|---|---|---|",
    ...p.numbers.map((n) => `| ${n.id} | ${n.value ?? "n/m"} | ${n.target} | ${n.ok === null ? "not measured" : n.ok ? "yes" : "NO"} | ${n.owner} |`), "", ...(p.misses.length ? ["## Misses", ...p.misses.map((m) => `- ${m}`)] : ["No misses."]), ""].join("\n");
}
