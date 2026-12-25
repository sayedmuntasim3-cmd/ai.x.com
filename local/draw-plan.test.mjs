// @ts-check
import test from "node:test";
import assert from "node:assert/strict";
import { checkDrawing, drawingLine, planDrawings, sentences } from "./draw-plan.mjs";
import { MOTION_TEMPLATES } from "../render/graphics/motion-kit.mjs";
import { spokenAt } from "../render/visual-plan.mjs";

const TEXT = "Witnesses believe a steel band on the cable had slipped. After that, the deck stops rising and falling. Instead, it begins to twist. Engineers tied the deck down with heavy cables. Those cables snapped. The steel did not fail because it was weak. The cables held for a day. If the deck had been open, the wind would have passed through. Did anyone listen? The deck was cheaper for two reasons. It used less steel. It was quicker to build.";
const S = sentences(TEXT);
const steps = (/** @type {[string, number][]} */ b) => ({ k: "steps", boxes: b.map(([t, s]) => ({ t, s })) });
const why = (/** @type {any} */ d) => { const c = checkDrawing(d, S); return typeof c === "string" ? c : `kept ${drawingLine(c)}`; };

test("a box stays only when the voice says its words in the sentence it names", () => {
  assert.equal(why(steps([["Steel band slipped", 0], ["Deck stops rising", 1], ["Deck begins to twist", 2]])), "kept Steel band slipped → Deck stops rising → Deck begins to twist");
  assert.match(why(steps([["Steel band slipped", 0], ["Deck stops rising", 1], ["Bridge collapses", 2]])), /does not say "bridge", "collapses"/);
  assert.match(why(steps([["Steel band slipped", 0], ["Cables snapped", 4], ["Steel was weak", 5]])), /drops the "not"|ends on/);
  assert.match(why(steps([["Deck stops rising", 1], ["Steel band slipped", 0], ["Cables snapped", 4]])), /order/);
  assert.match(why(steps([["Cables snapped", 4], ["Cables held a day", 6], ["Wind passed through", 7]])), /did not happen/);
  assert.match(why(steps([["Steel band slipped", 0], ["Deck stops rising", 1]])), /2 boxes/);
  assert.match(why({ k: "parts", head: { t: "Shared blame", s: 9 }, boxes: [{ t: "Less steel", s: 10 }, { t: "Quicker to build", s: 11 }] }), /not said there/);
});

test("a safeguard is struck out only when it is said to fail, and a list of ticks is no drawing", () => {
  const of = (/** @type {any[]} */ boxes) => why({ k: "barriers", boxes });
  assert.equal(of([{ t: "Steel band", s: 0, held: false }, { t: "Heavy cables", s: 3, held: false }]), "kept Steel band ✗ ; Heavy cables ✗");
  assert.match(of([{ t: "Heavy cables", s: 3, held: false }, { t: "Less steel", s: 10, held: false }]), /not said to fail/);
  assert.match(of([{ t: "Heavy cables", s: 3, held: true }, { t: "Less steel", s: 10, held: true }]), /no safeguard failed/);
});

test("refused once is mended, judged false or not judged is not shown, and what is kept can be placed and drawn", async () => {
  const good = steps([["Steel band slipped", 0], ["Deck stops rising", 1], ["Deck begins to twist", 2]]);
  const parts = { k: "parts", head: { t: "Why the deck was cheaper", s: 9 }, boxes: [{ t: "Less steel", s: 10 }, { t: "Quicker to build", s: 11 }] };
  const asked = /** @type {string[]} */ ([]);
  const brain = (/** @type {any} */ verdicts) => async (/** @type {string} */ sys) => {
    const kind = sys.startsWith("You plan") ? "plan" : sys.startsWith("You mend") ? "mend" : "judge"; asked.push(kind);
    return kind === "plan" ? "Here: " + JSON.stringify({ d: [good, { ...parts, head: { t: "Money", s: 9 } }, null] }) : kind === "mend" ? JSON.stringify({ d: [parts] }) : JSON.stringify({ v: verdicts });
  };
  const all = await planDrawings(TEXT, brain([{ i: 0, ok: true }, { i: 1, ok: true }]));
  assert.deepEqual(asked, ["plan", "mend", "judge"]);
  assert.equal(all.moments.length, 2);
  const said = TEXT.split(" ").map((text, i) => ({ text, start: i * 0.4 }));
  for (const m of all.moments) {
    assert.notEqual(spokenAt(said, m.quote), null, m.quote);
    assert.match(MOTION_TEMPLATES[/** @type {keyof typeof MOTION_TEMPLATES} */ (m.graphic.template)].html(m.graphic.data, { width: 1280, height: 720, fps: 30, seconds: m.seconds }), /slipped|cheaper/);
  }
  assert.equal((await planDrawings(TEXT, brain([{ i: 0, ok: false, why: "no" }]))).moments.length, 0);
  assert.equal((await planDrawings(TEXT, async () => "sorry")).moments.length, 0);
});
