import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classifyDip, classifyDips, lessonFromDip, CLASSIFICATIONS } from "../src/retention-doctor.mjs";

describe("retention-doctor", () => {
  it("classifies picture mismatch first", () => {
    assert.equal(classifyDip({ pictureMatchesSubject: false }), "picture-mismatch");
  });

  it("classifies promise unpaid", () => {
    assert.equal(classifyDip({ openLoopUnpaid: true }), "promise-unpaid");
  });

  it("classifies text card", () => {
    assert.equal(classifyDip({ hasTextCard: true }), "text-card");
  });

  it("classifies music drop", () => {
    assert.equal(classifyDip({ musicGain: 0.05 }), "music-drop");
  });

  it("classifies long hold", () => {
    assert.equal(classifyDip({ shotSeconds: 12 }), "long-hold");
  });

  it("classifies slow line", () => {
    assert.equal(classifyDip({ narrationWordsPerSec: 1.5 }), "slow-line");
  });

  it("classifies dips in a list", () => {
    const dips = [{ scene: "S1", start: 60, lossPct: 5, perMinute: 3, said: "x", seen: "y", trans: "", fx: "" }];
    const result = classifyDips(dips, () => ({ hasTextCard: true }));
    assert.equal(result.length, 1);
    assert.equal(result[0].classification, "text-card");
    assert.ok(result[0].label.en);
    assert.ok(result[0].label.bn);
  });

  it("builds a lesson from a dip", () => {
    const lesson = lessonFromDip({ classification: "long-hold", dip: { scene: "S1", start: 60, lossPct: 5, perMinute: 3 } });
    assert.equal(lesson.type, "long-hold");
    assert.ok(lesson.lesson.en.includes("long hold"));
    assert.ok(lesson.lesson.bn.includes("দীর্ঘ"));
  });

  it("has 7 classifications including unknown", () => {
    assert.equal(Object.keys(CLASSIFICATIONS).length, 7);
  });
});

it("without shot evidence no invented picture mismatch or causal blame",()=>{
  assert.equal(classifyDip({}),"unknown");
  const lesson=lessonFromDip({classification:"unknown",dip:{scene:"S1",start:52,lossPct:2,perMinute:3}});
  assert.match(lesson.lesson.en,/not proven cause/);
});
