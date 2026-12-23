// What a 35-minute script exposed in the middle of the film: fake paid questions, chapter names that are fragments,
// a disaster tagged a biography, one thumbnail line said twice, a reactor suggested after a river.
import assert from "node:assert/strict";
import { test } from "node:test";
import { identifyLoops, opensLoop } from "../src/open-loops.mjs";
import { storyChapters } from "../src/story-packaging.mjs";
import { filmGenre } from "../src/shot-plan.mjs";
import { filmThumbWords } from "../src/packaging.mjs";
import { endScreen } from "../src/packaging-plus.mjs";

const scene = (/** @type {number} */ start, /** @type {string} */ narration) => ({ sc: `S${start}`, start, end: start + 10, narration });

test("a relative clause asks nothing; an indirect question does", () => {
  assert.equal(opensLoop("It was built by people who had seen the hole."), false);
  assert.equal(opensLoop("When it does, it is telling you something."), false);
  assert.equal(opensLoop("They did not know how deep the hole was."), true);
  assert.equal(opensLoop("The report asked what would happen on the day after."), true);
});

test("a 'because' ten minutes later answers nothing", () => {
  const [loop] = identifyLoops([scene(0, "How does moving water carry sand?"), scene(600, "He stayed because a river has more time than a government.")]);
  assert.equal(loop.paid, false);
});

test("a denial is answered by the affirmation straight after it", () => {
  const [loop] = identifyLoops([scene(0, "It was not a prophecy."), scene(10, "It was a bill.")]);
  assert.equal(loop.paidAt, 10);
});

test("chapter names stand on their own, and another year's dead are dated", () => {
  const scenes = [
    scene(0, "In April of 1973 a wall fell. The dam shook."),
    ...Array.from({ length: 29 }, (_, i) => scene((i + 1) * 30, "The water kept coming down the valley toward the gates all week.")),
  ];
  scenes[10] = scene(300, "The engineers had expected that. A bridge can be completed.");
  scenes[20] = scene(600, "In 1927 the levees broke. About 500 people died.");
  const titles = storyChapters(scenes, 900).map((c) => c.title);
  assert.ok(!titles.some((t) => /Expected That|Can Be Completed/.test(t)), titles.join(" | "));
  assert.ok(titles.includes("1927: About 500 People Died"), titles.join(" | "));
});

test("a river and an engineer's name do not make a disaster film a biography", () => {
  const structure = /** @type {any} */ ({ entities: [{ name: "Mississippi", place: false, n: 30 }], topicWords: [{ word: "river" }] });
  assert.notEqual(filmGenre(/** @type {any} */ ({ era: "1970s" }), structure, "Old River Control Structure and the Mississippi River"), "biography");
});

test("two thumbnail lines never say the same thing", () => {
  const lines = filmThumbWords("No people died. No person died. The deck twisted apart. The wind was light.", "Tacoma Narrows Bridge");
  assert.equal(lines.filter((l) => /NO (PEOPLE|PERSON) DIED/.test(l)).length, 1, lines.join(" | "));
});

test("the next film is the one closest to this one's words", () => {
  const market = { topics: [{ id: "a", title: "Chernobyl reactor 4", measured: true }, { id: "b", title: "New Orleans levee failures", angle: "a flood wall", measured: false }] };
  const r = endScreen({ durationSeconds: 900, topic: "Old River Control", narration: "New Orleans sits behind a levee. The levee held. New Orleans drinks the river.", market });
  assert.equal(r.next?.id, "b");
});
