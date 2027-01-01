/**
 * Where does the voice answer its own question? (31 Dec 2026, lane C)
 *
 * The loop ledger (open-loops.mjs) proves an answer by its wording ("because", "the answer was"), so a story that answers in plain
 * narrative counts as never answering: Johnstown 808 asked "how did a dam built by the state end up as a lake for millionaires?", told it
 * over two minutes, and every one of its ten questions stood as unanswered. Such a question is not held on screen and its answer is never
 * shown as one. Here the film's brain reads the whole narration once and names the line that answers each question, or none.
 *
 * One request a film (about 2,000 tokens for 8 minutes, 6,000 for 25). No brain, a broken reply, a line before the question or itself a
 * question: the loop stays exactly as the ledger left it. Nothing is written: a loop only gains the time of a sentence the voice says.
 * Pure: the caller gives `ask`.
 */
import { timedSentences } from "./curiosity.mjs";

export const LOOP_STAGE = "V-LOOPS";
/** The narration sent in one request, in characters (the free brain refuses a prompt over about 7,200 tokens). */
export const LOOP_CHARS = 24000;

const isQuestion = (/** @type {unknown} */ t) => /\?["'\u201d\u2019)]*\s*$/.test(String(t ?? "").trim());

export const LOOP_SYSTEM = "You check a documentary narration. For each question the narrator asks, find the later line at which a viewer finally knows the answer. "
  + "Be strict: a line that only continues the subject is not an answer, and if the lines never really answer the question, give 0. "
  + 'Reply with JSON only: {"answers":[{"question":<line number>,"answer":<line number or 0>}]}';

/** @param {{ text: string }[]} lines @param {number[]} asked line numbers from 0 */
export const loopPrompt = (lines, asked) => `Numbered lines of the narration:\n${lines.map((x, i) => `${i + 1}. ${x.text}`).join("\n")}\n\nThe narrator's questions are at: ${asked.map((i) => `line ${i + 1}`).join(", ")}.`;

/**
 * @param {any[]} loops the voice's own loops (identifyLoops) @param {Parameters<typeof timedSentences>[0]} scenes
 * @param {(system: string, user: string) => Promise<string>} ask
 * @returns {Promise<{ loops: any[], asked: number, found: number }>}
 */
export async function answerLoops(loops, scenes, ask) {
  const all = timedSentences(scenes);
  const open = (loops ?? []).filter((l) => !l.paid && !l.planted && isQuestion(l.question));
  const lineOf = (/** @type {any} */ l) => all.findIndex((s) => Math.abs(s.at - Number(l.openedAt)) < 0.6 && isQuestion(s.text));
  /** A film too long for one request is read as far as it fits, and the questions past that point stay as they were. */
  let chars = 0;
  const lines = all.filter((s) => (chars += s.text.length + 6) <= LOOP_CHARS);
  const asked = open.map((l) => ({ l, i: lineOf(l) })).filter((x) => x.i >= 0 && x.i < lines.length - 1);
  if (!asked.length) return { loops: loops ?? [], asked: 0, found: 0 };
  const reply = await ask(LOOP_SYSTEM, loopPrompt(lines, asked.map((x) => x.i)));
  /** @type {any[]} */
  let answers = [];
  try { answers = JSON.parse(/\{[\s\S]*\}/.exec(reply)?.[0] ?? "{}").answers ?? []; } catch { answers = []; }
  /** @type {Map<any, any>} */
  const paid = new Map();
  for (const { l, i } of asked) {
    const n = Number((Array.isArray(answers) ? answers : []).find((/** @type {any} */ a) => Number(a?.question) === i + 1)?.answer);
    const line = Number.isInteger(n) && n - 1 > i ? lines[n - 1] : undefined;
    if (line && !isQuestion(line.text)) paid.set(l, { ...l, paid: true, paidAt: line.at, paidIn: line.sc, paidBy: "reader", answer: line.text.slice(0, 140) });
  }
  return { loops: (loops ?? []).map((l) => paid.get(l) ?? l), asked: asked.length, found: paid.size };
}
