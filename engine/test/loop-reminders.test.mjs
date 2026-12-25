import test from "node:test";
import assert from "node:assert/strict";
import { loopReminders, questionLine, longestWithoutQuestion, reminderOverlays } from "../src/loop-reminders.mjs";

test("a question line is the narration's own words, a real question only", () => {
  assert.equal(questionLine("The question remains, how did a neglected dam owned by a club of wealthy men unleash such destruction"), null);
  assert.equal(questionLine("Why did this happen?"), "Why did this happen?");
  assert.equal(questionLine("The surge entered the Conamore River"), null);
  assert.equal(questionLine("The flood was not just weather."), null);
});

test("reminders only fill the portion of a long gap with a known later payoff", () => {
  const loops = [
    { id: "L1", openedAt: 60, question: "Why did the dam fail?", paid: true, paidAt: 650 },
    { id: "L2", openedAt: 700, question: "How many warnings were ignored?", paid: true, paidAt: 760 },
    { id: "L3", openedAt: 1500, question: "Who was responsible?", paid: false, paidAt: null },
  ];
  const before = longestWithoutQuestion(loops.map((l) => l.openedAt), 1800);
  const r = loopReminders({ loops, duration: 1800 });
  const after = longestWithoutQuestion([...loops.map((l) => l.openedAt), ...r.map((x) => x.at)], 1800);
  console.log(`longest without a question ${before} s -> ${after} s, ${r.length} reminders`);
  assert.ok(after > 190, "a gap without a real available question remains a gap");
  assert.ok(r.length >= 2, "a long active paid question can be reminded");
  assert.ok(r.every((x) => x.at < 1780 && /\?$/.test(x.text)));
  assert.ok(r.some((x) => x.loop === "L1"), "the still-open central question comes back");
  assert.ok(r.every((x) => x.at < x.paidAt && x.loop !== "L3"));
  assert.ok(!r.some((x) => x.loop === "L2" && x.at > 800), "a question the narration already paid is not asked again");
});

test("no real question asked yet means no reminder, and nothing in the end-screen area", () => {
  assert.deepEqual(loopReminders({ loops: [{ id: "L1", openedAt: 30, question: "The dam was old" }], duration: 1200 }), []);
  const r = loopReminders({ loops: [{ id: "L1", openedAt: 10, question: "Why did it fail?", paid: false }], duration: 400 });
  assert.deepEqual(r, [], "without a verified payoff no reminder can be planted");
});

test("reminders are lower-thirds over a picture: no shot added, no card made, an existing title kept", () => {
  const video = [
    { id: "a", start: 0, end: 10, type: "clip", url: "a.jpg" },
    { id: "b", start: 10, end: 20, type: "clip", url: "b.jpg", title: "Johnstown" },
    { id: "c", start: 20, end: 30, type: "card", text: "x" },
    { id: "d", start: 30, end: 40, type: "clip", url: "d.jpg" },
  ];
  const r = reminderOverlays(video, [{ at: 12, loop: "L1", text: "Why did it fail?" }, { at: 25, loop: "L1", text: "Why did it fail?" }, { at: 300, loop: "L2", text: "Who?" }]);
  assert.equal(r.video.length, 4);
  assert.equal(r.video.filter((v) => v.type === "card").length, 1, "card count unchanged");
  assert.equal(r.video[1].title, "Johnstown");
  assert.equal(r.video.find((v) => v.id === "a").title, "Why did it fail?");
  assert.equal(r.video.find((v) => v.id === "d").title, "Why did it fail?");
  assert.equal(r.skipped.length, 1);
  assert.equal(video[0].title, undefined, "input untouched");
});

test("an overlay cannot be shifted outside its paid-question window or overwrite a chapter title", () => {
  const video = [
    {id:"too-early",start:8,end:12,type:"clip",url:"a"},
    {id:"safe",start:13,end:16,type:"clip",url:"b"},
    {id:"chapter",start:16,end:19,type:"clip",url:"c",chapterTitle:"Chapter"},
    {id:"too-late",start:19,end:25,type:"clip",url:"d"},
  ];
  const r = reminderOverlays(video,[{at:15,loop:"L1",text:"Why did it fail?",openedAt:10,paidAt:20}]);
  assert.equal(r.placed[0]?.shot,"safe");
  assert.equal(r.video[0].title,undefined);
  assert.equal(r.video[2].title,undefined);
  assert.equal(r.video[3].title,undefined);
});
