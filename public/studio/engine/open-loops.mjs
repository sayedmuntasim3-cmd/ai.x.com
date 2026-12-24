/**
 * Open loops: questions and stakes raised by the narration that must be
 * answered (paid) before the film ends. A loop that is opened and never
 * paid leaves the viewer unsatisfied; the critic blocks on it.
 *
 * Pure: takes the film's scenes, finds the loops, tracks their payoffs,
 * and reports which are still open. No model call, no filesystem.
 */

/**
 * How long the voice has to answer before a loop counts as not paid by it. Without this a word like "because" ten minutes
 * later "paid" any question, so the ledger showed a question open for most of a long film and no other could be asked.
 */
export const PAY_WITHIN_SECONDS = 240;
/** A word the film says in more than this share of its sentences ("river", "dam") ties no answer to a question. */
const EVERYWHERE_SHARE = 0.04;
/** An explicit answer can connect an immediately adjacent question, but not one minutes before it. */
const DIRECT_ANSWER = /^\s*(?:the (?:answer|reason|truth) (?:was|is)|part of the answer (?:was|is)|here(?:'s| is) (?:why|the answer)|the (?:result|explanation) (?:was|is))\b/i;
const ANSWER_NUMBER = /\b(?:\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion)\b/i;
const RESULT = /\b(?:as a result|therefore|led to|resulted in|caused|allowed|enabled|made it possible|discovered|found that|found a|showed that|revealed that)\b/i;
/** "It was not a prophecy. It was a bill.": a denial is paid by the affirmation straight after it. */
const AFFIRM = /^(?:it|this|that|they|these) (?:was|were|is|are) (?!not\b|n't\b)/i;

/** A stake by denial: what it was NOT, what nobody did. Hyatt (run 47316881380) opened on "the cause was not a storm or an earthquake" and no loop was found. */
const DENIAL = /\b(?:(?:was|were) not|wasn't|weren't) (?:a|an|the|just|caused)\b|\b(?:nobody|no one) (?:checked|noticed|asked|knew|saw|stopped|warned|listened)\b|\bnever (?:checked|noticed|asked|tested|questioned|inspected)\b/i;

/** Patterns that pay a loop: an answer, a resolution, a reveal. */
const PAY_PATTERNS = [
  /\b(because|the reason (?:was|is)|turned out to be|the answer (?:was|is)|it turned out|revealed (?:that|to be)|discovered (?:that|to be)|the truth (?:was|is))\b/i,
  /\b(solved|resolved|explained|understood (?:that|why|how)|figured out|found out)\b/i,
];

/** A scene's spoken text, normalised. @param {any} s */
const textOf = (s) => String(s?.narration ?? s?.text ?? "").replace(/\s+/g, " ").trim();

/** Extract a short loop label (the question or stake) from a sentence. @param {string} sentence */
function extractLoop(sentence) {
  const s = sentence.trim();
  // If it's a question, take the whole question.
  if (/\?$/.test(s)) return s.slice(0, 120);
  // Otherwise take the clause that opens the loop (up to the first comma or 80 chars).
  const clause = s.split(/[,;]/)[0].trim();
  return clause.length <= 100 ? clause : clause.slice(0, 97) + "…";
}

/** A question the voice holds open without a question mark: "did not know how deep", "asked what would happen", "think about what had just happened". A relative clause ("people who had seen it", "when it does") opens nothing. */
/** Words too common to tie an answer to a question. */
const COMMON = new Set("that this with what when where which have been were they them there their from into than then would could should will just only also about after before over very much many some more most other because happen happened explain explains question answer reason result thing things remember consider today still later january february march april june july august september october november december".split(" "));
const INDIRECT = /\b(?:(?:did not|didn't|does not|doesn't|do not|don't|could not|couldn't|cannot|can't|nobody|no one|no engineer)\s+(?:\w+\s+)?(?:know|knew|understand|understood|see|saw|say|tell)|ask(?:s|ed|ing)?|wonder(?:s|ed)?|think about|consider)\s+(?:exactly\s+|just\s+)?(?:why|how|what|where|whether|who)\b|\b(?:is|was) the (?:part|question) (?:why|how|what)\b/i;
const STAKE = /\b(but (?:why|how|what)|the question|nobody knew|no one knew|remained|still (?:unknown|unclear|mysterious)|would (?:later|eventually|soon)|turned out|the truth|the answer|what (?:really )?happened)\b/i;

/**
 * Does this sentence (or phrase) open a loop: a question, a stake, a promised reveal, a denial? The one test the
 * loop ledger and the shot plan's question cards share (engine/src/shot-plan.mjs stakeLine). A bare number is not one.
 * @param {string} sentence
 */
export function opensLoop(sentence) {
  const t = String(sentence ?? "");
  return /\?["'\u201d\u2019)]*\s*$/.test(t) || INDIRECT.test(t) || STAKE.test(t) || DENIAL.test(t);
}

/**
 * Identify open loops from the film's scenes.
 * A loop is opened when a scene's narration contains a question, stake, or
 * promise of a reveal. It is paid when a later scene answers it.
 *
 * @param {{ sc?: string, start: number, end: number, narration?: string, text?: string }[]} scenes
 * @returns {{ id: string, openedAt: number, openedIn: string, question: string, paidAt: number | null, paidIn: string | null, paid: boolean }[]}
 */
export function identifyLoops(scenes) {
  const list = Array.isArray(scenes) ? scenes : [];
  const sentences = list.flatMap((s, i) => textOf(s).split(/(?<=[.!?])\s+/).filter(Boolean)
    .map((text) => ({ text, start: Number(s.start ?? 0), sc: String(s.sc ?? `scene-${i}`), scene: i })));
  // Words by their first five letters, so "deep" meets "deeper" and "fail" meets "failed".
  const stems = (/** @type {string} */ t) => new Set(t.toLowerCase().split(/\W+/).filter((w) => w.length > 3 && !COMMON.has(w)).map((w) => w.slice(0, 5)));
  /** @type {Map<string, number>} */
  const seen = new Map();
  for (const s of sentences) for (const w of stems(s.text)) seen.set(w, (seen.get(w) ?? 0) + 1);
  const rare = (/** @type {string} */ w) => (seen.get(w) ?? 0) <= Math.max(3, sentences.length * EVERYWHERE_SHARE);
  /** @type {{ id: string, openedAt: number, openedIn: string, question: string, paidAt: number | null, paidIn: string | null, paid: boolean }[]} */
  const loops = [];
  sentences.forEach((s, i) => {
    // "The answer was the test." pays a question; it does not ask one.
    if (!opensLoop(s.text) || (!/\?/.test(s.text) && /\bthe (?:answer|reason) (?:was|is)\b/i.test(s.text))) return;
    const loop = {
      id: `L${String(loops.length + 1).padStart(2, "0")}`,
      openedAt: s.start,
      openedIn: s.sc,
      question: extractLoop(s.text),
      paidAt: /** @type {number | null} */ (null),
      paidIn: /** @type {string | null} */ (null),
      paid: false,
    };
    const asked = [...stems(loop.question)].filter(rare);
    const next = sentences.slice(i + 1).map((x, j) => ({ ...x, index: i + j + 1 }))
      .filter((x) => x.scene !== s.scene && x.start > s.start && x.start - s.start <= PAY_WITHIN_SECONDS);
    const overlap = (/** @type {string} */ t) => { const w = stems(t); return asked.filter((a) => w.has(a)).length; };
    const direct = (/** @type {typeof next[number]} */ x) => x.index <= i + 3 && x.start - s.start <= 60
      && !sentences.slice(i + 1, x.index).some((p) => opensLoop(p.text)) && DIRECT_ANSWER.test(x.text);
    // An answer needs evidence linking it to this question. An unrelated "because" or
    // another mention of the same noun is not a payoff. The sole exception is an
    // immediately adjacent explicit answer, with no intervening question.
    // A conservative miss remains unpaid for editorial review instead of inflating the score.
    const pay = next.find((x) => !/\?[\s"')]*$/.test(x.text) && (direct(x) || (
      overlap(x.text) >= 1 && (PAY_PATTERNS.some((p) => p.test(x.text)) || RESULT.test(x.text)
        || (/\bhow (?:many|much|long|wide|deep|high|far)\b/i.test(s.text) && ANSWER_NUMBER.test(x.text)))
    ))) ?? (DENIAL.test(s.text) ? next.find((x) => x.index <= i + 3 && x.start - s.start <= 30 && AFFIRM.test(x.text)
      && !sentences.slice(i + 1, x.index).some((p) => opensLoop(p.text))) : undefined);
    if (pay) Object.assign(loop, { paidAt: pay.start, paidIn: pay.sc, paid: true });
    loops.push(loop);
  });
  return loops;
}

/**
 * Check the open loops: every loop must be paid before the film ends.
 * @param {{ id: string, openedAt: number, openedIn: string, question: string, paidAt: number | null, paidIn: string | null, paid: boolean }[]} loops
 * @returns {{ unpaid: { id: string, openedAt: number, openedIn: string, question: string, paidAt: number | null, paidIn: string | null, paid: boolean }[], count: number, paidCount: number, totalCount: number }}
 */
export function checkLoops(loops) {
  const list = Array.isArray(loops) ? loops : [];
  const unpaid = list.filter((l) => !l.paid);
  return {
    unpaid,
    count: unpaid.length,
    paidCount: list.filter((l) => l.paid).length,
    totalCount: list.length,
  };
}

/**
 * Format the open-loop ledger as a readable string.
 * @param {{ id: string, openedAt: number, openedIn: string, question: string, paidAt: number | null, paidIn: string | null, paid: boolean }[]} loops
 * @returns {string}
 */
export function formatLedger(loops) {
  const list = Array.isArray(loops) ? loops : [];
  if (!list.length) return "No open loops identified.";
  const lines = ["Open-loop ledger:"];
  for (const l of list) {
    const opened = `${Math.floor(l.openedAt / 60)}:${String(Math.round(l.openedAt % 60)).padStart(2, "0")}`;
    const paid = l.paid ? `${Math.floor((l.paidAt ?? 0) / 60)}:${String(Math.round((l.paidAt ?? 0) % 60)).padStart(2, "0")} (${l.paidIn})` : "PAYOFF NOT EVIDENCED";
    lines.push(`  ${l.id}: "${l.question}" — opened ${opened} (${l.openedIn}) → paid ${paid}`);
  }
  const unpaid = list.filter((l) => !l.paid);
  if (unpaid.length) lines.push(`\n  WARNING: ${unpaid.length} loop(s) without an evidenced payoff: ${unpaid.map((l) => l.id).join(", ")}`);
  return lines.join("\n");
}
