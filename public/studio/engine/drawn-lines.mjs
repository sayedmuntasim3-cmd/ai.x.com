// Which lines could a camera show, and which must be drawn? Rules on the words alone, so the planner has the answer before any picture is chosen
// and without a model. A must-be-drawn line wants a drawing first; where there is none, the best picture of the story, never a wrong one.
// Measured on 81 hand-marked lines of three films (engine/test/drawn-lines.test.mjs and docs/WORK-LOG.md).

import { sentencesOf } from "./named-people.mjs";

/** Why no camera could have taken it, first match wins. The names are the `why` written into the timeline. */
const CUES = /** @type {[string, RegExp][]} */ ([
  ["comparison", /\b(think of|imagine|(is|are|it'?s) like|like (a|an|that|the)\b|the same (way|thing))\b/i],
  ["inside", /\b(inside|underground|out of sight|cannot see|can'?t see|hidden|deep (in|under|below)|in the rock|beneath the (surface|ground|floor|seabed)|below the (surface|ground|seabed)|(connection|seam|weld|nut|rod|stringer|beam|slab|cement|barrier|seal|mud|reinforcement|rebar)s?\b)/i],
  ["load", /\b(load(s|ed|ing)?|weight|pressure|stress(es)?|strength|weak(er|est)?|capacity|force(s)?|pounds|per (square|cubic)|carr(y|ies|ied))\b/i],
  ["number", /\b(dollars|cost(s|ing)?|budget|percent|per cent|half|twice|times the|million|billion|days? and|allowed [a-z-]+ days)\b/i],
  ["cause", /\b(because|why|caus(e|ed|es)|means? (that|more|the)?|which is (how|why)|feeds itself|led to|result(s|ed)?)\b/i],
  ["idea", /\b(decision|decid(e|ed|ing)|disagree(d)?|risk(s|y)?|money|plan(s|ned)?|code|rule|law|must|should|would|could|if|idea|question|story is|nobody|no one|never|sure|certif(y|ied|ication)|found that)\b/i],
]);

/**
 * @param {string} line the words spoken under the shot
 * @returns {{ drawn: boolean, why: string }} `why` is "inside" | "load" | "number" | "cause" | "comparison" | "idea", or "" when a camera could show it
 */
export function lineKind(line) {
  const text = String(line ?? "");
  const hit = CUES.find(([, re]) => re.test(text));
  return hit ? { drawn: true, why: hit[0] } : { drawn: false, why: "" };
}

/**
 * `timeline.lineKinds`: every spoken sentence with its own time and its kind, for the animation planner and the picture choice.
 * @param {any[]} captions @returns {{ start: number, end: number, line: string, drawn: boolean, why: string }[]}
 */
export const lineKinds = (captions) => sentencesOf(captions).map((s) => ({ start: s.start, end: s.end, line: s.text, ...lineKind(s.text) }));
