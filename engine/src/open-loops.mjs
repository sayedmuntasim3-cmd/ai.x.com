/**
 * Open loops: questions and stakes raised by the narration that must be
 * answered (paid) before the film ends. A loop that is opened and never
 * paid leaves the viewer unsatisfied; the critic blocks on it.
 *
 * Pure: takes the film's scenes, finds the loops, tracks their payoffs,
 * and reports which are still open. No model call, no filesystem.
 */

/** A stake by denial: what it was NOT, what nobody did. Hyatt (run 47316881380) opened on "the cause was not a storm or an earthquake" and no loop was found. */
const DENIAL = /\b(?:(?:was|were) not|wasn't|weren't) (?:a|an|the|just|caused)\b|\b(?:nobody|no one) (?:checked|noticed|asked|knew|saw|stopped|warned|listened)\b|\bnever (?:checked|noticed|asked|tested|questioned|inspected)\b/i;

/** Patterns that open a loop: a question, a stake, a "what happened next", a number that demands an answer. */
const OPEN_PATTERNS = [
  // Direct questions
  /\b(why|how|what|when|who|which|where)\s+(?:did|does|do|was|were|is|are|had|has|have|could|would|will|can)\b/i,
  // Stakes that demand resolution
  /\b(but (?:why|how|what)|the question (?:is|was|remains)|nobody knew|no one knew|remained (?:unknown|mysterious|unclear)|still (?:unknown|unclear|mysterious))\b/i,
  // A denial or a missed warning the film will explain (Dept Hook, 4 Dec 2026: "the cause was not a storm", "nobody checked")
  DENIAL,
  // Promises of a reveal (a stake that demands resolution; "the answer was" is a payoff, not an opening)
  /\b(would (?:later|eventually|soon)|turned out (?:that|to be)|the truth (?:was|is)|what (?:really )?happened)\b/i,
  // Numbers that demand context
  /\b(\d[\d,]*(?:\.\d+)?\s*(?:percent|%|million|billion|trillion|crore|lakh|thousand|feet|metres|meters|kilometres|kilometers|tonnes?|tons?))\b/i,
];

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

const QUESTION = /\b(why|how|what|when|who|which|where)\s+(?:did|does|do|was|were|is|are|had|has|have|could|would|will|can)\b/i;
const STAKE = /\b(but (?:why|how|what)|the question|nobody knew|no one knew|remained|still (?:unknown|unclear|mysterious)|would (?:later|eventually|soon)|turned out|the truth|the answer|what (?:really )?happened)\b/i;

/**
 * Does this sentence (or phrase) open a loop: a question, a stake, a promised reveal, a denial? The one test the
 * loop ledger and the shot plan's question cards share (engine/src/shot-plan.mjs stakeLine). A bare number is not one.
 * @param {string} sentence
 */
export function opensLoop(sentence) {
  const t = String(sentence ?? "");
  return /\?\s*$/.test(t) || QUESTION.test(t) || STAKE.test(t) || DENIAL.test(t);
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
  /** @type {{ id: string, openedAt: number, openedIn: string, question: string, paidAt: number | null, paidIn: string | null, paid: boolean }[]} */
  const loops = [];
  let loopNum = 0;

  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const text = textOf(s);
    if (!text) continue;

    // Split into sentences.
    const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);

    for (const sentence of sentences) {
      const opens = OPEN_PATTERNS.some((p) => p.test(sentence));
      if (!opens) continue;

      // Don't create a loop for every number — only when it's a stake, not a plain fact.
      if (!opensLoop(sentence)) continue;
      const isQuestion = /\?/.test(sentence) || QUESTION.test(sentence);

      loopNum += 1;
      const loop = {
        id: `L${String(loopNum).padStart(2, "0")}`,
        openedAt: Number(s.start ?? 0),
        openedIn: String(s.sc ?? `scene-${i}`),
        question: extractLoop(sentence),
        paidAt: /** @type {number | null} */ (null),
        paidIn: /** @type {string | null} */ (null),
        paid: false,
      };

      // Look for a payoff in later scenes.
      for (let j = i + 1; j < list.length; j++) {
        const later = list[j];
        const laterText = textOf(later);
        if (!laterText) continue;

        const pays = PAY_PATTERNS.some((p) => p.test(laterText));
        if (pays) {
          // Check if the payoff is related (shares a key word with the question).
          const qWords = new Set(loop.question.toLowerCase().split(/\W+/).filter((w) => w.length > 3));
          const laterWords = new Set(laterText.toLowerCase().split(/\W+/).filter((w) => w.length > 3));
          const shared = [...qWords].filter((w) => laterWords.has(w));
          if (shared.length >= 1 || isQuestion) {
            loop.paidAt = Number(later.start ?? 0);
            loop.paidIn = String(later.sc ?? `scene-${j}`);
            loop.paid = true;
            break;
          }
        }
      }

      loops.push(loop);
    }
  }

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
    const paid = l.paid ? `${Math.floor((l.paidAt ?? 0) / 60)}:${String(Math.round((l.paidAt ?? 0) % 60)).padStart(2, "0")} (${l.paidIn})` : "UNPAID";
    lines.push(`  ${l.id}: "${l.question}" — opened ${opened} (${l.openedIn}) → paid ${paid}`);
  }
  const unpaid = list.filter((l) => !l.paid);
  if (unpaid.length) lines.push(`\n  WARNING: ${unpaid.length} loop(s) unpaid: ${unpaid.map((l) => l.id).join(", ")}`);
  return lines.join("\n");
}
