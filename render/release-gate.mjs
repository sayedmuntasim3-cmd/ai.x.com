#!/usr/bin/env node
/**
 * Bossism's release gate for the renderer. Exits 0 when the film may go on,
 * 1 when it must stop, printing why in English and Bengali.
 *
 *   Before rendering (nothing is spent on a film that may not be released):
 *     node render/release-gate.mjs --api https://ai.zupona.com --id <film id>
 *     node render/release-gate.mjs --run films/<folder>
 *   After rendering, before publishing (the master itself is measured):
 *     node render/release-gate.mjs --report out/<id>.report.json --file out/<id>.mp4
 *
 * A film is cleared when its latest review allows release, or the owner
 * approved it with a written reason after that review (decisions.json).
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { cleared, gateMessage, masterGate } from "../engine/src/bossism.mjs";
import { verifyEvidence } from "../engine/src/media-evidence.mjs";
import { EXACT_PICTURE_FLOOR } from "../engine/src/picture-engine.mjs";
import { filmMotion, motionMessage } from "../engine/src/film-motion.mjs";
import { say } from "../engine/src/messages.mjs";

/** Read the delivery MP4 itself. Cover art is not a video track.
 * @param {string} file @param {string} [ffprobe]
 * @returns {Promise<{seconds:number, video: number|null, audio:number|null} | null>}
 */
export function probeMaster(file, ffprobe = "ffprobe") {
  return new Promise((ok) => {
    const p = spawn(ffprobe, ["-v", "error", "-count_packets", "-show_entries",
      "format=duration:stream=codec_type,start_time,duration,nb_frames,nb_read_packets:stream_disposition=attached_pic,default",
      "-of", "json", file], { stdio: ["ignore", "pipe", "ignore"], timeout: 180000 });
    let out = "";
    p.stdout.on("data", (d) => { out += d; });
    p.on("error", () => ok(null));
    p.on("close", (code) => {
      if (code !== 0) return ok(null);
      try {
        const data = JSON.parse(out);
        const seconds = Number(data.format?.duration);
        if (!Number.isFinite(seconds) || seconds <= 0) return ok(null);
        const length = (/** @type {string} */ kind) => {
          const tracks = data.streams.filter((/** @type {any} */ t) => t.codec_type === kind && !t.disposition?.attached_pic);
          const t = tracks.find((/** @type {any} */ x) => x.disposition?.default) ?? tracks[0];
          const duration = Number(t?.duration);
          if (!Number.isFinite(duration) || duration <= 0 || !(Number(t?.nb_frames) > 0)) return null;
          // Fast-start MP4 headers survive a truncated transfer. Our H.264/AAC
          // masters store one packet per sample. Read the data without decoding.
          if (Number(t.nb_read_packets) !== Number(t.nb_frames)) return null;
          if (kind === "video" && Number(t.nb_frames) < 2) return null;
          // A delayed stream cannot cover the opening even if its length looks right.
          return Math.abs(Number(t.start_time)) <= 0.1 ? duration : null;
        };
        ok({ seconds, video: length("video"), audio: length("audio") });
      } catch { ok(null); }
    });
  });
}

/** @param {string} file @param {string} [ffprobe] */
export async function probeSeconds(file, ffprobe = "ffprobe") {
  return (await probeMaster(file, ffprobe))?.seconds ?? null;
}

/** @param {{ code: string, params?: any }} m */
const both = (m) => `${say(m, "en")}\n${say(m, "bn")}`;

/**
 * @param {string[]} argv
 * @param {{ fetch?: typeof fetch, print?: (line: string) => void }} [deps]
 * @returns {Promise<number>} the exit code
 */
export async function main(argv, deps = {}) {
  const print = deps.print ?? ((/** @type {string} */ l) => console.log(l));
    const { values } = parseArgs({ args: argv, options: { api: { type: "string" }, id: { type: "string" }, run: { type: "string" }, report: { type: "string" }, file: { type: "string" }, evidence: { type: "string" } } });

  // M3/M6: the media evidence of the film, checked as a release requirement of its own. The file is written
  // by the picture step (render/asset-rank/rerank.mjs) and carries the film plan it is judged against. A
  // missing, unreadable or partial file is BLOCKED, never a pass: "the file exists" proves nothing.
  if (values.evidence) {
    if (!existsSync(values.evidence)) {
      print(`BLOCKED: no media evidence file at ${values.evidence}, so no chosen picture is shown to be verified.\nব্লকড: ${values.evidence} ফাইলে ছবির কোনো প্রমাণ নেই, তাই কোনো বাছাই করা ছবি যাচাই করা বলে প্রমাণিত নয়।`);
      return 1;
    }
    /** @type {any} */
    let doc;
    try {
      doc = JSON.parse(readFileSync(values.evidence, "utf8"));
    } catch {
      print(`BLOCKED: the media evidence file at ${values.evidence} cannot be read, so nothing was measured.\nব্লকড: ${values.evidence} ফাইলের প্রমাণ পড়া যায় না, তাই কিছুই মাপা হয়নি।`);
      return 1;
    }
    // The same rules as Bossism (engine/src/media-evidence.mjs, verifyEvidence): the file's plan and its
    // records must agree, every required shot must have exactly one record, and its own totals must match.
    const check = verifyEvidence(doc);
    const t = check.totals;
    const licence = Number(t.notFree ?? 0) + Number(t.rightsIncomplete ?? 0);
    const failed = Number(t.unreviewed ?? 0) + Number(t.rejected ?? 0) + licence + Number(t.eraMismatch ?? 0);
    if (check.status === "PASS") print(both({ code: "media.evidencePassed", params: { failed, placed: t.placed, verified: t.verified, unreviewed: t.unreviewed, rejected: t.rejected, licence, era: t.eraMismatch } }));
    else if (check.status === "NOT APPLICABLE") print(both({ code: "media.noPictureShots" }));
    else if (check.status === "FAIL") print(both({ code: "media.evidenceBlocked", params: { failed, placed: t.placed, verified: t.verified, unreviewed: t.unreviewed, rejected: t.rejected, licence, era: t.eraMismatch } }));
    else print(both({ code: "media.evidenceIncomplete", params: { expected: t.expected, records: t.shots, missing: Number(t.missingRecords ?? 0) + Number(t.duplicate ?? 0) + Number(t.unplanned ?? 0) } }));
    for (const line of check.lines) print(line);
    if (check.status !== "PASS" && check.status !== "NOT APPLICABLE") {
      for (const f of check.findings.slice(0, 8)) print(both({ code: f.code, params: f }));
    }
    return check.status === "PASS" || check.status === "NOT APPLICABLE" ? 0 : 1;
  }

  if (values.report) {
    const report = existsSync(values.report) ? JSON.parse(readFileSync(values.report, "utf8")) : null;
    const tracks = values.file && existsSync(values.file) ? await probeMaster(values.file) : null;
    const measuredSeconds = tracks?.seconds ?? null;
    const g = masterGate(report, { measuredSeconds, tracks });
    // M6: the critic's verdict is part of the release, not decoration. A film that is complete but not
    // good (a flat wall of sound, a stock montage rhythm, a slideshow, black picture) does not go out.
    const critic = report?.critic ?? null;
  // BIG-8 part 3: the predicted holding curve is part of the release, not a decoration. A film whose first-30 s
    // or midpoint hold is below the floor does not go out (the curve is written by the voice run, hold.json,
    // beside the report when the report does not carry it).
    const sidecar = join(dirname(resolve(values.report)), "hold.json");
    const hold = report?.hold ?? (existsSync(sidecar) ? JSON.parse(readFileSync(sidecar, "utf8")) : null);
    const holdBlocked = Boolean(hold && hold.ok === false);
    const retSidecar = join(dirname(resolve(values.report)), "film.retention.json");
    const retention = existsSync(retSidecar) ? JSON.parse(readFileSync(retSidecar, "utf8")) : null;
    const retentionBlocked = Boolean(retention && retention.ok === false);
    if (retention) print(both({ code: retentionBlocked ? "retention.below" : "retention.pass", params: { misses: (retention.misses ?? []).map((/** @type {any} */ m) => m.detail).join("; "), score: retention.score, gap: retention.longestStaticGapSeconds } }));
    // Box 10 (BIG-2 Part 2): a measured sound-sync miss (a graphic number more than 0.3 s from its spoken word) stops the film.
    const soundFile = values.report.replace(/\.report\.json$/, "") + ".sound-score.json";
    const sound = existsSync(soundFile) ? JSON.parse(readFileSync(soundFile, "utf8")) : null;
    const soundBlocked = Boolean(sound && sound.gate && sound.gate.ok === false);
    if (sound) print(both({ code: soundBlocked ? "sound.below" : "sound.pass", params: { score: sound.score ?? "not measured", problems: (sound.gate?.problems ?? []).join("; ") } }));
    // B1: the motion grammar of the finished film. No shot over 6 s, every still moves its own way, a pattern break at
    // least every 30 s, and the cold open's strongest moment and sound hit before the title. The timeline is the
    // film's own record, written beside the report; a film without one says so and is not held for it.
    const timelineFile = values.report.replace(/\.report\.json$/, ".timeline.json");
    const timeline = existsSync(timelineFile) ? JSON.parse(readFileSync(timelineFile, "utf8")) : null;
    const motion = timeline ? filmMotion(timeline.video ?? [], { captions: timeline.captions ?? [], sfx: timeline.sfx ?? [] }) : null;
    const motionBlocked = Boolean(motion && motion.misses.length);
    if (motion) print(motionMessage(motion));
    // C3: the picture matches the word. Below 80% of picture shots sharing a word with the words under them, the
    // film is held; the timeline's own plan wrote the number (engine/src/word-lower-thirds.mjs).
    const wordMatch = timeline?.wordMatch ?? null;
    const wordsBlocked = Boolean(wordMatch && wordMatch.ok === false);
    if (wordMatch) print(`${wordMatch.matched} of ${wordMatch.shots} shots show a word they speak (${wordMatch.share}%, floor ${wordMatch.floor}%): ${wordMatch.ok ? "pass" : "BLOCK"}\n${wordMatch.matched}/${wordMatch.shots} শট নিজের কথার সাথে মেলে (${wordMatch.share}%, ন্যূনতম ${wordMatch.floor}%)।`);
    // A clean audio/video master can still fail the editorial checks. Keep
    // one decision for the run exit code, the studio and the package.
    const blockedBy = Object.entries({
      master: g.verdict === "block", critic: critic?.verdict === "block",
      hold: holdBlocked, retention: retentionBlocked, sound: soundBlocked,
      motion: motionBlocked, words: wordsBlocked,
    }).filter(([, failed]) => failed).map(([name]) => name);
    const blocked = blockedBy.length > 0;
    writeFileSync(values.report.replace(/\.report\.json$/, "") + ".master-gate.json", JSON.stringify({ ...g, tracks, critic: critic ? { verdict: critic.verdict, measures: critic.measures, ...(critic.craft ? { craft: critic.craft } : {}) } : null, hold: hold ? { ok: hold.ok, first30: hold.first30, midpoint: hold.midpoint, target: hold.target ?? null } : null, motion: motion ? { ok: motion.ok, longestShotSeconds: motion.longestShotSeconds, longestStillSeconds: motion.longestStillSeconds, stillsWithMotionShare: motion.stillsWithMotionShare, patternBreaksPerMinute: motion.patternBreaksPerMinute, maxPatternGapSeconds: motion.maxPatternGapSeconds, coldOpen: motion.coldOpen, misses: motion.misses } : null, words: wordMatch ? { ok: wordMatch.ok, share: wordMatch.share, matched: wordMatch.matched, shots: wordMatch.shots, floor: wordMatch.floor, lowerThirds: wordMatch.lowerThirds, maps: wordMatch.maps } : null, measuredSeconds, blockedBy, status: blocked ? "draft" : "released", at: new Date().toISOString() }, null, 1));
    if (hold) print(both({ code: holdBlocked ? "hold.below" : "hold.pass", params: { first30: hold.first30, first30Target: hold.target?.first30 ?? 70, midpoint: hold.midpoint, midpointTarget: hold.target?.midpoint ?? 50 } }));
    for (const f of g.findings) print(`${f.severity.toUpperCase()}: ${both(f.message)}`);
    for (const f of critic?.findings ?? []) print(`${f.severity.toUpperCase()} ${f.code}: ${f.en}\n${f.bn}`);
    if (critic) print(`Critic: ${String(critic.verdict).toUpperCase()}\nক্রিটিক: ${critic.verdict === "pass" ? "পাস" : "ব্লক"}`);
    // The Craft Ledger's number for this film (0-100 against its genre's calibrated targets): reported, never a block.
    if (critic?.craft) print(both({ code: "craft.index", params: { index: critic.craft.index, filmId: critic.craft.filmId ?? report?.filmId ?? values.id ?? "this film", genre: critic.craft.genre } }));
    print(both({ code: `gate.${blocked ? "block" : "pass"}`, params: { gate: "master" } }));
    // The film's own status, said plainly: a film that failed a check is a DRAFT for inspection, never a release.
    print(both({ code: blocked ? "release.draft" : "release.released" }));
    return blocked ? 1 : 0;
  }

  /** @param {string} name @returns {Promise<any>} */
  let read;
  if (values.run) {
    const dir = resolve(values.run);
    read = async (name) => { const f = join(dir, name); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; };
  } else if (values.api && values.id) {
    if (!/^[0-9a-f-]{36}$/.test(values.id)) { print("Bad film ID."); return 1; }
    const get = deps.fetch ?? fetch;
    read = async (name) => {
      const res = await get(`${values.api}/api/films/${values.id}/files/${name}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`The studio answered ${res.status} for ${name}.`);
      return res.json();
    };
  } else {
    print("Give --api and --id, --run <folder>, or --report <report.json>.");
    return 1;
  }
  const review = await read("review.json");
  if (!review) {
    print("This film has no review yet, so it is not cleared for release. Start a render from the studio, which reviews it first.\nএই ফিল্মের এখনো কোনো রিভিউ হয়নি, তাই প্রকাশের অনুমতি নেই। স্টুডিও থেকে রেন্ডার শুরু করুন; সেটি আগে রিভিউ করবে।");
    return 1;
  }

  // BIG-8 part 3: the predicted holding curve, written by the voice run before the render. A film below the
  // floor is stopped here, with the numbers, in English and Bengali; a film with no curve yet says so and goes on
  // (the curve only exists for a film that was planned through the holding rules).
  const hold = await read("hold.json");
  if (hold?.ok === false) {
    print(both({ code: "hold.below", params: { first30: hold.first30, first30Target: hold.target?.first30 ?? 70, midpoint: hold.midpoint, midpointTarget: hold.target?.midpoint ?? 50 } }));
    return 1;
  }
  if (hold?.ok === true) print(both({ code: "hold.pass", params: { first30: hold.first30, first30Target: hold.target?.first30 ?? 70, midpoint: hold.midpoint, midpointTarget: hold.target?.midpoint ?? 50 } }));
  // W6: the retention plan (engine/src/retention-planner.mjs): a gap, a weak minute or a weak first 30 s stops the film.
  const retention = await read("film.retention.json");
  if (retention?.ok === false) {
    print(both({ code: "retention.below", params: { misses: (retention.misses ?? []).map((/** @type {any} */ m) => m.detail).join("; ") } }));
    return 1;
  }
  if (retention?.ok === true) print(both({ code: "retention.pass", params: { score: retention.score, gap: retention.longestStaticGapSeconds } }));
  // Box 5 (BIG-13 Part 3): the picture-to-voice match score (run/match-score.json). Below the floor the film is held.
  const notRanked = await read("rank-failed.json");
  if (notRanked) { print(both({ code: "match.notRanked", params: { why: notRanked.why } })); return 1; }
  const match = await read("match-score.json");
  if (match && typeof match.share === "number") {
    // One number for one rule: the floor is the engine's own EXACT_PICTURE_FLOOR (90 %), never a second literal here.
    const params = { matched: match.matched, shots: match.shots, share: match.share, floor: match.floor ?? Math.round(EXACT_PICTURE_FLOOR * 100), worst5: (match.worst5 ?? []).join(", ") || "-" };
    if (match.share < params.floor) { print(both({ code: "match.below", params })); return 1; }
    print(both({ code: "match.pass", params }));
  }
  const decision = cleared(review, (await read("decisions.json")) ?? []);
  for (const g of review.gates ?? []) print(both(gateMessage(g)));
  if (decision.ok) {
    print(decision.by === "owner" ? "Cleared by the owner's approval.\nমালিকের অনুমতিতে ছাড়পত্র দেওয়া হয়েছে।" : both(review.release.message));
    return 0;
  }
  print(both(decision.stale ? { code: "release.stale" } : review.release.message));
  return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}
