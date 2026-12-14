import test from "node:test";
import assert from "node:assert/strict";
import { loopReminders, questionLine, longestWithoutQuestion } from "../src/loop-reminders.mjs";

test("a question line is the narration's own words, a real question only", () => {
  assert.equal(questionLine("The question remains, how did a neglected dam owned by a club of wealthy men unleash such destruction"), "How did a neglected dam owned by a club of wealthy men unleash such destruction?");
  assert.equal(questionLine("Why did this happen?"), "Why did this happen?");
  assert.equal(questionLine("The surge entered the Conamore River"), null);
  assert.equal(questionLine("The flood was not just weather."), null);
});

test("a film with a 10 minute hole between questions gets reminders about every 2.5 minutes inside it", () => {
  const loops = [
    { id: "L1", openedAt: 60, question: "Why did the dam fail?", paid: true, paidAt: 2000 },
    { id: "L2", openedAt: 700, question: "How many warnings were ignored?", paid: true, paidAt: 760 },
    { id: "L3", openedAt: 1500, question: "Who was responsible?", paid: false, paidAt: null },
  ];
  const before = longestWithoutQuestion(loops.map((l) => l.openedAt), 1800);
  const r = loopReminders({ loops, duration: 1800 });
  const after = longestWithoutQuestion([...loops.map((l) => l.openedAt), ...r.map((x) => x.at)], 1800);
  console.log(`longest without a question ${before} s -> ${after} s, ${r.length} reminders`);
  assert.ok(after <= 190 && after < before);
  assert.ok(r.every((x) => x.at < 1780 && /\?$/.test(x.text)));
  assert.ok(r.some((x) => x.loop === "L1"), "the unpaid central question comes back");
  assert.ok(!r.some((x) => x.loop === "L2" && x.at > 800), "a question the narration already paid is not asked again");
});

test("no real question asked yet means no reminder, and nothing in the end-screen area", () => {
  assert.deepEqual(loopReminders({ loops: [{ id: "L1", openedAt: 30, question: "The dam was old" }], duration: 1200 }), []);
  const r = loopReminders({ loops: [{ id: "L1", openedAt: 10, question: "Why did it fail?", paid: false }], duration: 400 });
  assert.ok(r.every((x) => x.at < 380));
});
