import assert from "node:assert/strict";
import { test } from "node:test";
import { archiveGrade, gradeAsArchive, isArchiveUrl, pictureCraft, providerCoverage, shotMix, shotSize } from "../src/picture-craft.mjs";
import { REPEAT_RULE } from "../src/footage-variety.mjs";

const clip = (id, start, seconds, subject = "") => ({ id, scene: "SC0001", start, end: start + seconds, seconds, type: "clip", url: `https://example.org/${id}.jpg`, still: true, subject });

// The real plan (engine/src/shot-plan.mjs SHOT_TYPES) never says "clip": a voice film's shots are
// live-video, archival-video, photo-2.5D or photo-designed. This fixture is the production shape.
const picture = (id, start, seconds, type = "photo-2.5D") => ({ id, scene: "SC0001", start, end: start + seconds, seconds, type, url: `https://example.org/${id}.jpg`, still: true });

test("shotMix: the real shot types are measured, not only the old \"clip\" name", () => {
  const plan = [picture("a", 0, 6), picture("b", 6, 2), picture("c", 8, 1), picture("d", 9, 5, "live-video"), picture("e", 14, 2), picture("f", 16, 6)];
  const mix = shotMix(plan);
  assert.equal(mix.measured, 6, `measured ${mix.measured} of ${mix.counts.wide + mix.counts.medium + mix.counts.close} sized shots`);
  assert.deepEqual(mix.counts, { wide: 3, medium: 0, close: 3 });
  assert.equal(mix.findings.filter((f) => f.code === "shot-size-unmeasured").length, 0);
});

test("shotMix: a designed card is not a picture, and a plan with no picture type is reported unmeasured", () => {
  const cards = [{ ...picture("k", 0, 4), type: "kinetic-type" }, { ...picture("q", 4, 4), type: "quote" }];
  const none = shotMix(cards);
  assert.equal(none.measured, 0);
  assert.equal(none.ok, false, "nothing measured must not be a pass");
  assert.match(none.findings[0].detail, /0 of 2 shots/);
  assert.match(none.findings[0].detail, /kinetic-type/);
});

test("shotMix: an empty plan is not a finding (no shots, nothing to measure)", () => {
  const mix = shotMix([]);
  assert.equal(mix.measured, 0);
  assert.equal(mix.ok, true);
});

test("shotSize: a long shot is wide, a short one is close, and a size already set is kept", () => {
  assert.equal(shotSize({ seconds: 6 }), "wide");
  assert.equal(shotSize({ seconds: 5 }), "wide");
  assert.equal(shotSize({ seconds: 4 }), "medium");
  assert.equal(shotSize({ seconds: 3 }), "medium");
  assert.equal(shotSize({ seconds: 1 }), "close");
  assert.equal(shotSize({ size: "close", seconds: 8 }), "close");
});

test("shotMix: wide, medium and close together pass; one size over 70 % is a finding", () => {
  const mixed = [clip("a", 0, 6), clip("b", 6, 2), clip("c", 8, 1), clip("d", 9, 5), clip("e", 14, 2), clip("f", 16, 6)];
  const ok = shotMix(mixed);
  assert.equal(ok.ok, true, ok.findings.map((f) => f.detail).join("; "));
  assert.deepEqual(ok.counts, { wide: 3, medium: 0, close: 3 });
  const one = shotMix(Array.from({ length: 6 }, (_, k) => clip(`x${k}`, k * 6, 6)));
  assert.equal(one.ok, false);
  assert.match(one.findings[0].detail, /wide/);
});

test("environmentOpenings: each part must open on a place, a map or a wide frame", () => {
  const sections = [{ start: 0 }, { start: 20 }];
  const shots = [clip("a", 0, 1, "a valve on a pipe"), { ...clip("b", 20, 6, "an aerial view of the plant") }];
  const r = environmentOpeningsOf(sections, shots);
  assert.equal(r.parts.length, 2);
  assert.equal(r.parts[0].ok, false, "the first part opens on a close picture");
  assert.equal(r.parts[1].ok, true, "the second part opens on an aerial view");
  assert.equal(r.findings.length, 1);
  assert.equal(r.findings[0].code, "chapter-no-establishing-shot");
});

function environmentOpeningsOf(sections, shots) {
  return pictureCraft({ shots, sections }).openings;
}

test("providerCoverage: pictures per source, with the archive share", () => {
  const picks = [
    { mediaUrl: "https://upload.wikimedia.org/a.jpg", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:a.jpg" },
    { mediaUrl: "https://upload.wikimedia.org/b.jpg", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:b.jpg" },
    { mediaUrl: "https://images.pexels.com/c.jpg", sourcePageUrl: "https://www.pexels.com/photo/c" },
  ];
  const r = providerCoverage(picks);
  assert.equal(r.total, 3);
  assert.equal(r.archive, 2);
  assert.ok(r.sources.some((s) => s.source.startsWith("commons.wikimedia.org") && s.pictures === 2));
  assert.ok(r.sources.some((s) => /pexels/.test(s.source) && !s.archive));
});

test("archiveGrade: denoise, deband and sharpen on archive only, with a clean upscale of a small still", () => {
  const grade = archiveGrade({ width: 480, height: 360 });
  assert.match(grade, /^hqdn3d=/);
  assert.match(grade, /deband=/);
  assert.match(grade, /unsharp=/);
  assert.match(grade, /scale=iw\*2:-2:flags=lanczos/);
  assert.ok(!archiveGrade({ width: 1280 }).includes("scale="));
  assert.equal(gradeAsArchive({ still: true, mediaUrl: "https://commons.wikimedia.org/wiki/File:a.jpg" }), true);
  assert.equal(gradeAsArchive({ still: true, mediaUrl: "https://images.pexels.com/a.jpg" }), false);
  assert.equal(gradeAsArchive({ still: false, mediaUrl: "https://commons.wikimedia.org/a.jpg" }), false, "a video clip is never graded as archive");
  assert.equal(isArchiveUrl("https://archive.org/details/x"), true);
});

test("pictureCraft: the report names the rule it never changes and the roles that ran", () => {
  const r = pictureCraft({ shots: [clip("a", 0, 6), clip("b", 6, 1), clip("c", 7, 1), clip("d", 8, 1), clip("e", 9, 6), { ...clip("f", 15, 1, "a map of the valley") }], sections: [{ start: 0 }] });
  assert.deepEqual(r.repeatRule, REPEAT_RULE);
  assert.ok(r.roles.some((x) => x.role === "cinematography-shot-variety"));
  assert.ok(r.roles.some((x) => x.role === "footage-provider-coverage"));
  assert.ok(r.roles.some((x) => x.role === "color-archive-grade"));
  assert.equal(r.findings.every((f) => typeof f.role === "string"), true);
});
