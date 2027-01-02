/**
 * The curiosity engine (18 Dec 2026): a question is always open.
 *
 * The best engineering channels keep a question in the viewer's head for almost the whole film: a stake at about
 * 42 s, a chapter turn every ~4.7 min, a reveal every ~6.4 min (engine/src/watch-measured.mjs, 41 winners). On the
 * attention curve that is an open question in 93 % of their 5-second windows; our films had 0 %, because the owner's
 * voice is fixed and the loop ledger (open-loops.mjs) only knew the questions the voice asks out loud.
 *
 * Here the film's OWN later answers become questions asked on screen before the voice gives them: the sentence that
 * names the cause ("because the clay core...") is set up up to two minutes earlier by "WHAT CAUSED IT?"; the death toll by
 * "HOW MANY DIED?"; the warning nobody heeded by "DID ANYONE SEE IT COMING?". The question asks exactly what that
 * sentence answers, so nothing is invented and every planted loop is paid by the owner's own words. One question is
 * open at a time, never over a question the voice itself has open, and never in the end-screen area.
 *
 * The planted loops have the ledger's own shape ({ id, openedAt, question, paidAt, paid }), so everything that already
 * reads loops uses them with no second system: holding.mjs puts a marker card on screen when one opens, the
 * renderer's loop reminders carry it over the pictures in long films, and the attention curve counts it.
 *
 * Pure: no disk, no network, no brain.
 */
import { identifyLoops, opensLoop } from "./open-loops.mjs";

export const CURIOSITY = Object.freeze({
  /** Ask at most this long before the answer (the winners pay a reveal every ~6 min; two minutes keeps it in mind). */
  lead: 120,
  /** In a long film a kind of answer may be asked again (a second cause, a second warning), once per this many seconds of film, this far apart. */
  repeatPer: 480,
  repeatGap: 180,
  /** A question answered sooner than this is not suspense. */
  minLead: 25,
  /** The first question may open this early (the cold open's own question). */
  firstAt: 3,
  /** The end-screen area stays clear. */
  endScreenSeconds: 20,
  /** A pause between one answer and the next question. */
  breath: 2,
});

/**
 * The kinds of answer a film gives, most telling first, and the question each one answers. The question is a
 * plain on-screen line in capitals, never a claim.
 */
export const ANSWERS = Object.freeze([
  { kind: "cause", question: "WHAT CAUSED IT?", test: /\b(because|caused by|the cause|the reason|the culprit|was due to|blamed on|traced (?:it )?to)\b/i },
  // A warning must actually have been expressed. A crack in a fossil does not mean anyone ignored a warning.
  { kind: "warning", question: "DID ANYONE SEE IT COMING?", test: /\b(warn(?:ed|ing|ings)|reported (?:a |that |the )?(?:new )?(?:cracks?|leaks?)|raised (?:concerns?|the alarm))\b/i },
  // A headcount, visitors, a rescue, and a population are NOT a death toll.
  { kind: "toll", question: "HOW MANY DIED?", test: /\b(?:(?!(?:1[6-9]|20)\d\d\b)\d[\d,]*|hundreds?|thousands?|dozens?|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:(?:people|men|women|workers|passengers|victims)\s+(?:(?:were|had been)\s+)?(?:died|dead|killed|lost their lives)|(?:dead|deaths)|lives (?:were )?lost)\b|\b(?:killed|claimed the lives of)\s+(?:at least\s+)?\d[\d,]*\s+(?:people|workers|passengers)\b/i },
  // A million insects, a company's revenue, or a dollar in someone else's pocket is not a cost.
  { kind: "cost", question: "WHAT DID IT COST?", test: /^(?=.*\b(?:costs?|spent|spending|budget|price|paid|investment|invested)\b).*?(?:\$\s?\d|\b(?:\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:(?:million|billion|thousand)\s+)?(?:dollars?|euros?|pounds sterling|USD|GBP|EUR)\b)/i },
  { kind: "blame", question: "WHO WAS RESPONSIBLE?", test: /\b(?:was|were|found|held)\b[^.!?]{0,65}\b(?:responsible for (?:the (?:failure|collapse|loss|accident))|to blame|negligent|liable)|\b(?:investigators?|inquiry|court)\s+(?:found|held)\b[^.!?]{0,50}\bresponsible\b/i },
  { kind: "failure", question: "WHAT WENT WRONG?", test: /\b(gave way|collapsed|ruptured|buckled|snapped|failed|gave out|broke apart)\b/i },
  // Real discoveries, not merely a camera being lowered or a diagram shown.
  { kind: "found", question: "WHAT DID THEY FIND?", test: /\b(?:they|he|she|engineers?|investigators?|divers?|scientists?|researchers?|archaeologists?|historians?|biologists?)\s+(?:found|discovered)\s+(?:that|a|an|the|evidence|traces|signs)\b/i },
  { kind: "choice", question: "WHAT DID THEY DECIDE?", test: /\b(decided (?:to|that|not)|chose (?:to|not))\b/i },
  { kind: "answer", question: "WHAT COULD THEY DO?", test: /\b(the (?:answer|solution|fix) was|so they (?:built|drove|cut|poured|added))\b/i },
  // Non-disaster paths: mechanism/adaptation, measurable scale and an evidenced historical or human turning point.
  { kind: "adaptation", question: "HOW DOES IT SURVIVE?", test: /\b(?:survives?|survived)\b[^.!?]{0,80}\b(?:by|using|through|thanks to)\s+\S+/i },
  { kind: "adapted", question: "HOW DID IT ADAPT?", test: /\badapted\b[^.!?]{0,80}\b(?:by|using|through|thanks to)\s+\S+/i },
  { kind: "mechanism", question: "HOW DOES IT WORK?", test: /\b(?:works?|functions?|operates?)\s+by\s+\S+/i },
  { kind: "scale", question: "HOW LARGE IS IT?", test: /\b(?:measures?|spans?|extends?)\s+(?:about\s+|nearly\s+|over\s+)?(?:\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:(?:hundred|thousand|million)\s+)?(?:meters?|metres?|kilometers?|kilometres?|miles?|feet|inches?)\b/i },
  { kind: "after", question: "WHAT CHANGED AFTER?", test: /\b(since then|new (?:rules|laws|codes|standards)|changed (?:the|how)|never again|today,? (?:every|engineers|dams|bridges))\b/i },
]);

const clean = (/** @type {unknown} */ t) => String(t ?? "").replace(/\s+/g, " ").trim();

/**
 * Each scene's sentences with a time: the first word's own time when the scene has timed words, else a share of the
 * scene's length by word count.
 * @param {{ sc?: string, start: number, end: number, narration?: string, text?: string, words?: { text: string, start: number }[] }[]} scenes
 */
export function timedSentences(scenes) {
  /** @type {{ text: string, at: number, sc: string }[]} */
  const out = [];
  for (const s of scenes ?? []) {
    const text = clean(s?.narration ?? s?.text);
    if (!text) continue;
    const start = Number(s.start) || 0;
    const end = Number(s.end) || start;
    const parts = text.split(/(?<=[.!?])\s+/).filter(Boolean);
    const total = parts.reduce((n, p) => n + p.split(" ").length, 0) || 1;
    const words = Array.isArray(s.words) ? s.words : [];
    let seen = 0;
    for (const p of parts) {
      const at = words.length > seen && Number.isFinite(Number(words[seen]?.start)) ? Number(words[seen].start) : start + ((end - start) * seen) / total;
      out.push({ text: p, at: Math.round(at * 100) / 100, sc: String(s.sc ?? "") });
      seen += p.split(" ").length;
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * The questions to plant: one per kind of answer (in a long film a kind may come back, minutes apart), each asked `lead` seconds before
 * its answer, one open at a time, never over a question the voice has open.
 * @param {Parameters<typeof timedSentences>[0]} scenes
 * @param {{ duration?: number, voiceLoops?: { openedAt: number, paidAt: number | null }[], lead?: number, window?: number }} [o]
 * @returns {{ id: string, openedAt: number, openedIn: string, question: string, paidAt: number, paidIn: string, paid: true, planted: true, kind: string, answer: string }[]}
 */
export function plantQuestions(scenes, o = {}) {
  const sentences = timedSentences(scenes);
  const duration = Number(o.duration) || (sentences.length ? Math.max(...(scenes ?? []).map((s) => Number(s.end) || 0)) : 0);
  // The next question opens as soon as the last one is paid (up to `lead` before its answer), so one is always open,
  // as with the winners (93 % of windows). No question is held over more than 40 % of the film (the winners pay a reveal
  // every ~6 min of a ~15 min film), 30 s at least; a short film keeps a shorter minimum wait: a tenth of it, 8 s at least.
  const lead = Number(o.lead) || Math.min(CURIOSITY.lead, Math.max(30, duration * 0.4));
  const minLead = Math.min(CURIOSITY.minLead, Math.max(8, duration / 10));
  const last = duration - CURIOSITY.endScreenSeconds;
  const voice = (o.voiceLoops ?? []).map((l) => [Number(l.openedAt), l.paidAt === null || l.paidAt === undefined ? Number(l.openedAt) + 120 : Number(l.paidAt)]);
  const sceneAt = (/** @type {number} */ t) => { const s = (scenes ?? []).find((x) => Number(x.start) <= t && Number(x.end) > t); return String(s?.sc ?? ""); };
  /** @type {{ at: number, text: string, sc: string, kind: string, question: string }[]} */
  const answers = [];
  /** @type {Map<string, number[]>} */
  const used = new Map();
  const perKind = Math.max(1, Math.floor(duration / CURIOSITY.repeatPer));
  for (const s of sentences) {
    // The answer may come in the end-screen area; only the question card must open before it.
    if (s.at > duration - 1 || opensLoop(s.text)) continue;
    // Do not presuppose a contested, hypothetical or negated answer just to inflate attention.
    if (/\b(?:might|could have|may have|would have|unconfirmed|allegedly|hypothetically|no evidence|did not|didn't|never|not known|(?:investigators?|researchers?|scientists?) (?:think|believe|suspect)|likely|possibly)\b/i.test(s.text)) continue;
    const free = (/** @type {string} */ k) => { const at = used.get(k) ?? []; return at.length < perKind && at.every((t) => s.at - t >= CURIOSITY.repeatGap); };
    const a = ANSWERS.find((x) => free(x.kind) && x.test.test(s.text));
    if (!a) continue;
    used.set(a.kind, [...(used.get(a.kind) ?? []), s.at]);
    const subject = a.kind === "failure" ? /^the ([a-z][a-z -]{1,32}?) (?:gave way|collapsed|ruptured|buckled|snapped|failed|gave out|broke apart)\b/i.exec(s.text)?.[1] : null;
    const question = subject ? `WHAT HAPPENED TO THE ${subject.toUpperCase()}?` : a.question;
    answers.push({ at: s.at, text: s.text, sc: s.sc, kind: a.kind, question });
  }
  // Which answers to ask about: the set that keeps a question open over the most whole 5-second windows (the unit the
  // attention curve reads). Every hand-over from one question to the next costs a window, so the winners' way wins:
  // fewer questions, each held longer (they hold a stake for minutes), rather than a new card every few seconds.
  const win = Number(o.window) || 5;
  const sorted = answers.sort((x, y) => x.at - y.at);
  /** Where a question answered by `a` opens, when the one before it was paid at `prev`. @param {typeof sorted[0]} a @param {number} prev */
  const openFor = (a, prev) => {
    let open = Math.max(prev, a.at - lead);
    // Never over a question the voice has open: start after it is paid.
    for (const [from, to] of voice) if (open < to && a.at > from) open = Math.max(open, to + CURIOSITY.breath);
    return a.at - open < minLead || open > last ? null : open;
  };
  const whole = (/** @type {number} */ from, /** @type {number} */ to) => Math.max(0, Math.floor(to / win) - Math.ceil(from / win));
  // best[i]: the most windows held by a chain of questions whose last is answered by sorted[i]; ties go to more
  // questions, then to the more telling answers (ANSWERS is ordered most telling first).
  const telling = (/** @type {string} */ kind) => ANSWERS.length - ANSWERS.findIndex((x) => x.kind === kind);
  /** @typedef {{ held: number, count: number, weight: number, prev: number, open: number }} Link */
  const better = (/** @type {Link} */ x, /** @type {Link | null} */ y) => !y || x.held > y.held || (x.held === y.held && (x.count > y.count || (x.count === y.count && x.weight > y.weight)));
  /** @type {Link[]} */
  const best = [];
  sorted.forEach((a, i) => {
    /** @type {Link | null} */
    let pick = null;
    const first = openFor(a, CURIOSITY.firstAt);
    if (first !== null) pick = { held: whole(first, a.at), count: 1, weight: telling(a.kind), prev: -1, open: first };
    for (let j = 0; j < i; j++) {
      const b = best[j];
      if (!b || b.held < 0) continue;
      const open = openFor(a, sorted[j].at + CURIOSITY.breath);
      if (open === null) continue;
      /** @type {Link} */
      const link = { held: b.held + whole(open, a.at), count: b.count + 1, weight: b.weight + telling(a.kind), prev: j, open };
      if (better(link, pick)) pick = link;
    }
    best.push(pick ?? { held: -1, count: 0, weight: 0, prev: -1, open: 0 });
  });
  let end = -1;
  best.forEach((b, i) => { if (b.held >= 0 && (end < 0 || better(b, best[end]))) end = i; });
  /** @type {number[]} */
  const chain = [];
  for (let i = end; i >= 0; i = best[i].prev) chain.unshift(i);
  /** @type {ReturnType<typeof plantQuestions>} */
  const out = chain.map((i, n) => {
    const a = sorted[i];
    const open = best[i].open;
    return { id: `Q${n + 1}`, openedAt: Math.round(open * 100) / 100, openedIn: sceneAt(open), question: a.question, paidAt: a.at, paidIn: a.sc, paid: true, planted: true, kind: a.kind, answer: a.text.slice(0, 140) };
  });
  return out;
}

/**
 * The film's loops: the ones the voice opens (open-loops.mjs), then the planted ones, in time order. The one call
 * the plan, the holding rules and the renderer share, so all three see the same questions.
 * @param {Parameters<typeof timedSentences>[0]} scenes @param {{ duration?: number, planted?: boolean, voice?: ReturnType<typeof identifyLoops> }} [o] voice: the voice's loops with the
 * answers the film's reader found (loop-answers.mjs); without it the ledger's own
 */
export function filmLoops(scenes, o = {}) {
  const voice = o.voice ?? identifyLoops(scenes);
  if (o.planted === false) return voice;
  const planted = plantQuestions(scenes, { duration: o.duration, voiceLoops: voice });
  return [...voice, ...planted].sort((a, b) => a.openedAt - b.openedAt);
}
