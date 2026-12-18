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
  breath: 4,
});

/**
 * The kinds of answer a film gives, most telling first, and the question each one answers. The question is a
 * plain on-screen line in capitals, never a claim.
 */
export const ANSWERS = Object.freeze([
  { kind: "cause", question: "WHAT CAUSED IT?", test: /\b(because|caused by|the cause|the reason|the culprit|was due to|blamed on|traced (?:it )?to)\b/i },
  { kind: "warning", question: "DID ANYONE SEE IT COMING?", test: /\b(warn(?:ed|ing|ings)|signs? of|noticed|reported|cracks?|leak\w*|complain\w*|ignored)\b/i },
  { kind: "toll", question: "HOW MANY DIED?", test: /\b(\d[\d,]*|hundreds?|thousands?|dozens?|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b[^.]{0,30}\b(people|men|women|workers|lives|dead|died|killed|victims|passengers)\b/i },
  { kind: "cost", question: "WHAT DID IT COST?", test: /(\$\s?\d|\b\d[\d,.]*\s*(?:million|billion)\b(?! (?:people|years))|\bdollars\b)/i },
  { kind: "blame", question: "WHO WAS RESPONSIBLE?", test: /\b(to blame|responsib\w*|negligen\w*|charged with|found guilty|lawsuit|sued|court|inquiry found|investigators? found)\b/i },
  { kind: "failure", question: "WOULD IT HOLD?", test: /\b(gave way|collaps\w*|burst|ruptur\w*|buckl\w*|snapp\w*|failed|gave out|broke apart)\b/i },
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
 * @param {{ duration?: number, voiceLoops?: { openedAt: number, paidAt: number | null }[], lead?: number }} [o]
 * @returns {{ id: string, openedAt: number, openedIn: string, question: string, paidAt: number, paidIn: string, paid: true, planted: true, kind: string, answer: string }[]}
 */
export function plantQuestions(scenes, o = {}) {
  const sentences = timedSentences(scenes);
  const duration = Number(o.duration) || (sentences.length ? Math.max(...(scenes ?? []).map((s) => Number(s.end) || 0)) : 0);
  // A short film asks sooner: an eighth of its length, from 15 s up to the house lead.
  const lead = Number(o.lead) || Math.min(CURIOSITY.lead, Math.max(15, duration / 8));
  const minLead = Math.min(CURIOSITY.minLead, lead * 0.6);
  const last = duration - CURIOSITY.endScreenSeconds;
  const voice = (o.voiceLoops ?? []).map((l) => [Number(l.openedAt), l.paidAt === null || l.paidAt === undefined ? Number(l.openedAt) + 120 : Number(l.paidAt)]);
  const sceneAt = (/** @type {number} */ t) => { const s = (scenes ?? []).find((x) => Number(x.start) <= t && Number(x.end) > t); return String(s?.sc ?? ""); };
  /** @type {{ at: number, text: string, sc: string, kind: string, question: string }[]} */
  const answers = [];
  /** @type {Map<string, number[]>} */
  const used = new Map();
  const perKind = Math.max(1, Math.floor(duration / CURIOSITY.repeatPer));
  for (const s of sentences) {
    if (s.at > last || opensLoop(s.text)) continue;
    const free = (/** @type {string} */ k) => { const at = used.get(k) ?? []; return at.length < perKind && at.every((t) => s.at - t >= CURIOSITY.repeatGap); };
    const a = ANSWERS.find((x) => free(x.kind) && x.test.test(s.text));
    if (!a) continue;
    used.set(a.kind, [...(used.get(a.kind) ?? []), s.at]);
    answers.push({ at: s.at, text: s.text, sc: s.sc, kind: a.kind, question: a.question });
  }
  /** @type {ReturnType<typeof plantQuestions>} */
  const out = [];
  let free = CURIOSITY.firstAt;
  for (const a of answers.sort((x, y) => x.at - y.at)) {
    let open = Math.max(free, a.at - lead);
    // Never over a question the voice has open: start after it is paid.
    for (const [from, to] of voice) if (open < to && a.at > from) open = Math.max(open, to + CURIOSITY.breath);
    if (a.at - open < minLead) continue;
    out.push({ id: `Q${out.length + 1}`, openedAt: Math.round(open * 100) / 100, openedIn: sceneAt(open), question: a.question, paidAt: a.at, paidIn: a.sc, paid: true, planted: true, kind: a.kind, answer: a.text.slice(0, 140) });
    free = a.at + CURIOSITY.breath;
  }
  return out;
}

/**
 * The film's loops: the ones the voice opens (open-loops.mjs), then the planted ones, in time order. The one call
 * the plan, the holding rules and the renderer share, so all three see the same questions.
 * @param {Parameters<typeof timedSentences>[0]} scenes @param {{ duration?: number, planted?: boolean }} [o]
 */
export function filmLoops(scenes, o = {}) {
  const voice = identifyLoops(scenes);
  if (o.planted === false) return voice;
  const planted = plantQuestions(scenes, { duration: o.duration, voiceLoops: voice });
  return [...voice, ...planted].sort((a, b) => a.openedAt - b.openedAt);
}
