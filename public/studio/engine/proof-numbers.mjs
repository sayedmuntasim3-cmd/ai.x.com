/**
 * Box 12 (BIG-7 Part 1): the proof loop. The numbers of a finished film that the Boss used to read frame by frame, as code:
 * each one against its target, and each miss names the file that owns it. Pure: the caller passes what the run wrote
 * (timeline, match-score.json, sound-score.json, the report's master). A number the run did not write is null and says
 * "not measured"; it never counts as a pass.
 */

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
});

/**
 * @param {{ video?: any[], planned?: { designed?: number }, report?: any, match?: any, sound?: any, soft?: number | null, targets?: { distinctShare?: number, namesShare?: number, firstThirtyCutsMin?: number } }} f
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
    const distinct = new Set(pics.map((v) => v.url)).size;
    const share = Math.round((distinct / pics.length) * 1000) / 1000;
    add("distinctPictures", share, `>= ${t.distinctShare}`, share >= t.distinctShare, `${distinct} distinct pictures over ${pics.length} picture shots`);
  } else add("distinctPictures", null, `>= ${t.distinctShare}`, null, "the timeline has no picture shots");
  if (typeof f.match?.share === "number") add("namesSubject", f.match.share, `>= ${t.namesShare}%`, f.match.share >= t.namesShare, `${f.match.matched} of ${f.match.shots} shots show their words`);
  else add("namesSubject", null, `>= ${t.namesShare}%`, null, "no run/match-score.json");
  const black = f.report?.master?.black;
  if (Array.isArray(black)) add("blackFrames", black.length, "0", black.length === 0, `${black.length} black stretch(es) in the master`);
  else add("blackFrames", null, "0", null, "the report has no black measurement");
  const freezes = f.report?.master?.freezes;
  if (Array.isArray(freezes)) add("freezes", freezes.length, "0", freezes.length === 0, `${freezes.length} frozen stretch(es) of 2 s or more`);
  else add("freezes", null, "0", null, "the report has no freeze measurement");
  const designed = video.filter((v) => v?.graphic || v?.counter || v?.map || v?.chart || v?.kinetic || v?.split || v?.moment).length;
  if (typeof f.planned?.designed === "number") add("cardsDrawn", designed, `= ${f.planned.designed} planned`, designed === f.planned.designed, `${designed} designed cards drawn of ${f.planned.designed} planned`);
  else add("cardsDrawn", null, "= planned", null, "no planned count");
  const first = video.filter((v) => Number(v?.start) < 30).length;
  if (video.length) add("firstThirtyCuts", first, `>= ${t.firstThirtyCutsMin}`, first >= t.firstThirtyCutsMin, `${first} cuts in the first 30 s`);
  else add("firstThirtyCuts", null, `>= ${t.firstThirtyCutsMin}`, null, "no timeline");
  const sync = f.sound?.parts?.find((/** @type {any} */ p) => p.id === "sync");
  if (sync?.measured) add("syncOffsets", sync.value.off, "0 off by more than 0.3 s", sync.value.off === 0, sync.reason);
  else add("syncOffsets", null, "0 off", null, "no sync measurement");
  if (f.report?.master?.verdict || f.report?.gate?.verdict) add("masterGate", f.report.master?.verdict === "block" || f.report.gate?.verdict === "block" ? 1 : 0, "pass", (f.report.master?.verdict ?? f.report.gate?.verdict) !== "block", `master gate: ${f.report.master?.verdict ?? f.report.gate?.verdict}`);
  else add("masterGate", null, "pass", null, "no master gate verdict beside the report");
  if (typeof f.soft === "number") add("softPictures", f.soft, "0 left", f.soft === 0, `${f.soft} soft picture(s) kept although a sharper one of the same subject was offered`);
  else add("softPictures", null, "0 left", null, "no sharpness numbers (older cache)");
  const misses = numbers.filter((n) => n.ok === false).map((n) => `${n.id}: ${n.reason} (target ${n.target}); fix in ${n.owner}`);
  return { numbers, misses, measured: numbers.filter((n) => n.ok !== null).length };
}

/** film.proof.md: the readable copy of the numbers. @param {ReturnType<typeof proofNumbers>} p */
export function proofMarkdown(p) {
  return ["# Film proof", "", `${p.measured} of ${p.numbers.length} numbers measured, ${p.misses.length} missed.`, "", "| number | value | target | ok | owner |", "|---|---|---|---|---|",
    ...p.numbers.map((n) => `| ${n.id} | ${n.value ?? "n/m"} | ${n.target} | ${n.ok === null ? "not measured" : n.ok ? "yes" : "NO"} | ${n.owner} |`), "", ...(p.misses.length ? ["## Misses", ...p.misses.map((m) => `- ${m}`)] : ["No misses."]), ""].join("\n");
}
