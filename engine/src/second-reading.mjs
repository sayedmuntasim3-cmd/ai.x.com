/**
 * The second reading, "against the winners", for the four dimensions that print 10 because they count things
 * (title, script, packaging, retention). It changes NO score, Ready rule or gate: it is printed beside them.
 * Pure and free: no model, no network. It can call work WEAK where public data supports that, and otherwise says
 * "counted, not judged". It never certifies strong work and never predicts views.
 * Evidence and held-back check: tools/research/calibrate-second-reading.mjs, docs/missions/round4/W5.md.
 */
import { msg } from "./messages.mjs";

/** Title shapes the calibration found more often above a channel's own median. */
export const TITLE_SIGNALS = Object.freeze([
  // Order = the order a missing one is suggested in: the steadiest effect on the held-back channels first.
  { id: "failure", name: "the failure in plain words (collapse, failed, disaster)", re: /\b(disaster|collapse[sd]?|fail\w*|crash\w*|explo\w+|catastroph\w+|sank|sink\w*|broke|deadly|kill\w*|mistake|wrong|problem)\b/i },
  { id: "extreme", name: "an extreme (worst, biggest, never, only)", re: /\b(worst|biggest|largest|deadliest|most|impossible|never|only)\b/i },
  { id: "number", name: "a number", re: /\d|\b(billion|million|trillion|thousand)\b/i },
  { id: "question", name: "why, how or a question", re: /^(why|how)\b|\?/i },
  { id: "hidden", name: "something unseen (nobody, hidden, really, almost)", re: /\b(nobody|no one|secret|hidden|mystery|truth|really|actually|almost)\b/i },
]);

/** Winners' limits (docs/research/YOUTUBE_WATCH_MEASURED.md, RETENTION_LONGFORM.md): three of four are at or under these. */
export const SCRIPT_LIMITS = Object.freeze({ firstNumberBy: 34, stakeBy: 117, numberMedian: 11, stakeMedian: 45, rehookMedian: 24.5, wpm: [130, 155] });
const STAKE = /\b(die[sd]?|dead|death|deaths|kill\w*|lives|drown\w*|victims?|injur\w*|collaps\w+|destroy\w*|disaster|catastroph\w+|fail(?:ed|ure|s)?|broke apart|billion|million)\b/i;
const NUMBER = /\d|\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|billion)\b/i;
/** A chapter label that names nothing. */
const GENERIC = /^(intro(duction)?|outro|conclusion|start|end|part \d+|chapter \d+|summary|the end)\.?$/i;

/** @param {string} title */
export const titleSignals = (title) => TITLE_SIGNALS.filter((s) => s.re.test(String(title ?? ""))).map((s) => s.id);

/** @param {string} text an .srt file's text */
export function srtLines(text) {
  return String(text ?? "").split(/\r?\n\r?\n/).flatMap((block) => {
    const m = /(\d+):(\d\d):(\d\d)[,.](\d+) *--> *(\d+):(\d\d):(\d\d)[,.](\d+)\r?\n([\s\S]+)/.exec(block);
    if (!m) return [];
    const at = (/** @type {number} */ i) => Number(m[i]) * 3600 + Number(m[i + 1]) * 60 + Number(m[i + 2]) + Number(`0.${m[i + 3]}`);
    return [{ start: at(1), end: at(5), text: m[9].replace(/\s+/g, " ").trim() }];
  });
}

/**
 * When the narration says its first number and its first stake, and how fast it talks.
 * @param {{ start: number, end: number, text: string }[]} lines
 */
export function scriptFacts(lines) {
  const at = (/** @type {RegExp} */ re) => { const l = lines.find((x) => re.test(x.text)); return l ? Math.round(l.start) : null; };
  const words = lines.reduce((n, l) => n + l.text.split(/\s+/).filter(Boolean).length, 0);
  const seconds = lines.length ? lines[lines.length - 1].end : 0;
  return { firstNumber: at(NUMBER), firstStake: at(STAKE), wpm: seconds ? Math.round((words * 60) / seconds) : null };
}

/** @typedef {{ id: string, verdict: "weak"|"counted, not judged", why: string, change: string }} Reading */

/**
 * @param {Record<string, any>} files the scorecard's parsed files (upload-kit.json, attention-seen.json)
 * @param {{ start: number, end: number, text: string }[]} [lines] the narration with its times (the film's .srt)
 * @returns {Reading[]}
 */
export function secondReading(files, lines = []) {
  const f = (/** @type {string} */ n) => files[n] ?? files["film." + n] ?? null;
  const kit = f("upload-kit.json");
  /** @type {Reading[]} */
  const out = [];
  const add = (/** @type {string} */ id, /** @type {boolean} */ weak, /** @type {string} */ why, /** @type {string} */ change) => out.push({ id, verdict: weak ? "weak" : "counted, not judged", why, change });

  const title = String(kit?.title ?? kit?.titles?.[0] ?? "").trim();
  if (title) {
    const has = titleSignals(title);
    const missing = TITLE_SIGNALS.find((s) => !has.includes(s.id));
    add("title", !has.length, has.length
      ? `"${title}" carries ${has.join(", ")}; wording alone does not rank two such titles (held-back channels: 53 % of winner/weak pairs ordered right, 50 % is a coin)`
      : `"${title}" carries none of the five shapes; on held-back channels such titles were below the channel median more often (24 %) than titles with two (16 %)`,
    missing ? `add ${missing.name}, only if the film says it` : "no wording change is supported by the data");
  } else add("title", false, "no title in the upload kit", "none");

  if (lines.length) {
    const s = scriptFacts(lines);
    const late = [];
    if (s.firstNumber === null || s.firstNumber > SCRIPT_LIMITS.firstNumberBy) late.push(`first number at ${s.firstNumber ?? "no"} s (3 of 4 winners: by ${SCRIPT_LIMITS.firstNumberBy} s)`);
    if (s.firstStake === null || s.firstStake > SCRIPT_LIMITS.stakeBy) late.push(`first stake at ${s.firstStake ?? "no"} s (3 of 4 winners: by ${SCRIPT_LIMITS.stakeBy} s)`);
    add("script", late.length > 0, late.length ? late.join("; ")
      : `first number at ${s.firstNumber} s, stake at ${s.firstStake} s, ${s.wpm} words a minute: as early as the winners (medians ${SCRIPT_LIMITS.numberMedian} s and ${SCRIPT_LIMITS.stakeMedian} s), but no weak scripts with data exist, and story quality is not read`,
    late.length ? "say the cost or the failure, with its number, in the opening lines" : "none from timing");
  } else add("script", false, "no narration with times to compare", "none");

  if (kit) {
    const labels = (kit.chapters ?? []).map((/** @type {any} */ c) => String(c?.title ?? c?.label ?? "").trim());
    const generic = labels.filter((/** @type {string} */ l) => GENERIC.test(l)).length;
    const words = (kit.thumbnails ?? []).map((/** @type {any} */ t) => String(t?.words ?? "").trim().toUpperCase()).filter(Boolean);
    const twins = words.length - new Set(words).size;
    add("packaging", false, `${labels.length} chapters, ${generic} with a label that names nothing; on held-back channels nothing about chapter labels separated winners from weak videos (40 to 48 % of pairs, a coin is 50)`,
    generic ? "name each chapter after what happens in it (our judgement, not measured)" : twins ? "give the test thumbnails different words (two of them say the same; our judgement)" : "none supported by data");
  }

  const seen = f("attention-seen.json");
  add("retention", false, `no winner's audience retention is public, so the 10 is a prediction${typeof seen?.score === "number" ? `; on screen the film measures ${seen.score} of 100 against the winners' ${seen.winner}` : ""}`,
    seen?.lacking?.length ? `add more of what it is short on: ${seen.lacking.join(", ")}` : "compare with this channel's own YouTube retention once a film is published");
  return out;
}

/** @param {Reading[]} readings */
export const secondReadingNotes = (readings) => readings.map((r) => msg(r.verdict === "weak" ? "scorecard.second.weak" : "scorecard.second.counted", { dimension: r.id, why: r.why, change: r.change }));

/** @param {Reading[]} readings */
export function secondReadingMarkdown(readings) {
  const L = ["## Second reading: against the winners (changes no score)", ""];
  for (const n of secondReadingNotes(readings)) L.push(`- ${n.en}`, `  - ${n.bn}`);
  return L.join("\n") + "\n";
}
