import assert from "node:assert/strict";
import { test } from "node:test";
import { attentionCurve, signalShares, sceneRetention, retentionCurve, retentionRisks } from "../src/retention-proxy.mjs";

test("sceneRetention: short scene with designed moment scores high", () => {
  const score = sceneRetention({ start: 0, end: 5, hasDesigned: true, hasNumber: true }, { index: 0, totalScenes: 5 });
  assert.ok(score >= 70, `got ${score}`);
});

test("sceneRetention: long scene without designed moment scores low", () => {
  const score = sceneRetention({ start: 60, end: 90, hasDesigned: false }, { index: 2, totalScenes: 5 });
  assert.ok(score < 50, `got ${score}`);
});

test("sceneRetention: hook bonus in first 30s", () => {
  const a = sceneRetention({ start: 0, end: 5 }, { index: 0, totalScenes: 5 });
  const b = sceneRetention({ start: 60, end: 65 }, { index: 1, totalScenes: 5 });
  assert.ok(a > b);
});

test("retentionCurve: calculates average", () => {
  const scenes = [
    { start: 0, end: 5, hasDesigned: true },
    { start: 5, end: 15 },
    { start: 15, end: 25, hasNumber: true },
  ];
  const r = retentionCurve(scenes);
  assert.ok(r.avgRetention > 0);
  assert.ok(r.totalScore > 0);
});

test("retentionCurve: empty scenes", () => {
  const r = retentionCurve([]);
  assert.equal(r.avgRetention, 0);
});

test("retentionRisks: identifies low-retention scenes", () => {
  const scenes = [
    { start: 0, end: 5, hasDesigned: true },
    { start: 60, end: 95, hasDesigned: false },
  ];
  const risks = retentionRisks(scenes);
  assert.ok(risks.length >= 1);
  assert.ok(risks[0].suggestion.length > 0);
});
/* ---- BIG-8 part 3: the predicted holding curve, every 5 s, on the same module ---- */
import { HOLD_STANDARD, holdEvents, holdFindings, holdingCurve, holdingVerdict } from "../src/retention-proxy.mjs";

const busy = Array.from({ length: 24 }, (_, i) => ({ id: `s${i}`, scene: i < 2 ? "SC0001" : "SC0002", start: i * 5, end: i * 5 + 5, type: i % 2 ? "stat" : "photo-2.5D", sound: i % 3 === 0 ? "hit" : "", subject: "a picture" }));
const quiet = [{ id: "s1", scene: "SC0001", start: 0, end: 120, type: "photo-2.5D", sound: "", subject: "a wall" }];

test("the curve has one point every 5 s for the whole film", () => {
  const c = holdingCurve({ shots: busy, durationSeconds: 120 });
  assert.equal(c.windowSeconds, 5);
  assert.equal(c.points.length, 24);
  assert.equal(c.points[c.points.length - 1].at, 120);
  assert.equal(holdingCurve({ shots: [], durationSeconds: 0 }).points.length, 0, "no film, no curve");
});

test("a film that keeps a fact and a cut in every window holds above one long quiet picture", () => {
  const c = holdingCurve({ shots: busy, durationSeconds: 120 });
  const q = holdingCurve({ shots: quiet, durationSeconds: 120 });
  assert.ok(c.first30 > q.first30, `${c.first30} > ${q.first30}`);
  assert.ok(c.midpoint > q.midpoint);
  assert.ok(c.min >= q.min, "the quiet film is the one that bleeds");
  assert.ok(q.points.some((p) => p.delta < -1), "a window with nothing new loses viewers");
});

test("the verdict fails a film below the floor and passes one above it, with its numbers", () => {
  const ok = holdingVerdict(holdingCurve({ shots: busy, durationSeconds: 120 }));
  const bad = holdingVerdict(holdingCurve({ shots: quiet, durationSeconds: 120 }));
  assert.equal(ok.ok, true);
  assert.equal(bad.ok, false);
  assert.equal(bad.reason.code, "hold.below");
  assert.equal(bad.target.first30, HOLD_STANDARD.first30);
  assert.equal(ok.reason.code, "hold.pass");
  assert.ok(bad.below.length >= 1, "the failing windows are named");
});

test("the events are the pictures the film really has, and the worst windows map to their scene", () => {
  const events = holdEvents(busy);
  assert.ok(events.some((e) => e.kind === "designed"));
  assert.ok(events.some((e) => e.kind === "sound"));
  assert.ok(events.some((e) => e.kind === "new-picture"));
  const scenes = [{ sc: "SC0001", start: 0, end: 60 }, { sc: "SC0002", start: 60, end: 120 }];
  const findings = holdFindings(holdingCurve({ shots: quiet, durationSeconds: 120 }), scenes);
  assert.ok(findings.length >= 1);
  assert.equal(findings[0].code, "holding-gap");
  assert.ok(["SC0001", "SC0002"].includes(findings[0].scene));
});

/* ---- W6: long films (23-45 min). The curve decays in proportion, per minute, and the midpoint floor follows length ---- */
import { HOLD_DECAY, midpointFloor, plainHold } from "../src/retention-proxy.mjs";

/**
 * A well-edited plan of this length: a shot every 3.7 s, a designed moment every ~27 s, a sound hit every ~40 s, a
 * chapter card every ~2.5 min. `dead` removes every shot that starts in the first `dead` seconds of each minute
 * after the opening (a held picture: windows with nothing new on screen).
 * @param {number} minutes @param {{ dead?: number, deadOpening?: number }} [o]
 */
function edited(minutes, o = {}) {
  const duration = minutes * 60;
  /** @type {any[]} */
  const shots = [];
  for (let i = 0, t = 0; t < duration; i += 1, t = Math.round(i * 3.7 * 10) / 10) {
    const prev = (i - 1) * 3.7;
    const s = { id: `s${i}`, scene: `SC${String(Math.floor(t / 60) + 1).padStart(4, "0")}`, start: t, end: Math.min(duration, t + 3.7), type: "photo-2.5D", sound: "", subject: "a picture" };
    if (i > 0 && Math.floor(t / 150) !== Math.floor(prev / 150)) Object.assign(s, { type: "title", boss: "hold-chapter", sound: "boom" });
    else if (i > 0 && Math.floor(t / 27) !== Math.floor(prev / 27)) s.type = "stat";
    else if (i === 0 || Math.floor(t / 40) !== Math.floor(prev / 40)) s.sound = "hit";
    shots.push(s);
  }
  const kept = shots.filter((s) => {
    if (s.start > 0 && s.start < (o.deadOpening ?? 0)) return false;
    return !(o.dead && s.start >= 30 && s.start % 60 < o.dead);
  });
  return { shots: kept, durationSeconds: duration };
}

test("a well-edited 25 and 45 minute film passes, and lands in a realistic range (not the old floor of 5)", () => {
  for (const minutes of [25, 45]) {
    const c = holdingCurve(edited(minutes));
    const v = holdingVerdict(c);
    assert.equal(v.ok, true, `${minutes} min: ${c.first30} at 0:30, ${c.midpoint} at the middle (floor ${v.target.midpoint})`);
    assert.ok(c.first30 >= 75 && c.first30 <= 85, `${minutes} min first30 ${c.first30}`);
    assert.ok(c.midpoint >= 35 && c.midpoint <= 60, `${minutes} min midpoint ${c.midpoint}`);
    assert.ok(c.end >= 20, `${minutes} min end ${c.end}: a long film tapers, it does not collapse`);
    assert.equal(v.below.length, 0, "no slow window in a film with a change in every window");
  }
  // The longer film holds fewer at its middle than the shorter one: the curve keeps tapering.
  assert.ok(holdingCurve(edited(45)).midpoint < holdingCurve(edited(25)).midpoint);
});

test("a long film with dead stretches still fails, and its slow windows reach the Boss", () => {
  for (const minutes of [25, 45]) {
    const c = holdingCurve(edited(minutes, { dead: 20 }));
    const v = holdingVerdict(c);
    assert.equal(v.ok, false, `${minutes} min with 20 s of nothing each minute: midpoint ${c.midpoint} (floor ${v.target.midpoint})`);
    assert.equal(v.reason.code, "hold.below");
    assert.ok(c.midpoint < holdingCurve(edited(minutes)).midpoint - 10, "the dead stretches cost far more than a plain edit");
    assert.ok(v.below.length >= minutes * 2, "the slow windows are named");
    const scenes = Array.from({ length: minutes }, (_, i) => ({ sc: `SC${String(i + 1).padStart(4, "0")}`, start: i * 60, end: i * 60 + 60 }));
    const findings = holdFindings(c, scenes);
    assert.equal(findings.length, 3);
    assert.ok(findings.every((f) => f.code === "holding-gap" && f.scene));
  }
});

test("the first-30 rule still holds for a long film: a slow opening fails even when the middle is fine", () => {
  const c = holdingCurve(edited(25, { deadOpening: 12 }));
  const v = holdingVerdict(c);
  assert.ok(c.first30 < HOLD_STANDARD.first30, `first30 ${c.first30}`);
  assert.ok(c.midpoint >= v.target.midpoint, `midpoint ${c.midpoint} clears its floor ${v.target.midpoint}`);
  assert.equal(v.ok, false);
  assert.ok(v.below.some((at) => at <= 15), "the empty opening window is named");
});

test("the midpoint floor is 50 for a short film and follows length for a long one, never above 50", () => {
  assert.equal(midpointFloor(120), HOLD_STANDARD.midpoint);
  assert.equal(midpointFloor(0), HOLD_STANDARD.midpoint);
  const floors = [10, 23, 25, 45, 60].map((m) => midpointFloor(m * 60));
  for (const f of floors) assert.ok(f <= HOLD_STANDARD.midpoint && f > 0);
  for (let i = 1; i < floors.length; i += 1) assert.ok(floors[i] <= floors[i - 1], `floors fall with length: ${floors}`);
  // The same bar at every length: nine tenths of what one plain cut in every window keeps at the middle.
  assert.equal(midpointFloor(45 * 60), Math.round(HOLD_DECAY.floorShareOfPlain * plainHold(45 * 60 / 2)));
  // A caller's own midpoint floor still wins.
  const v = holdingVerdict(holdingCurve(edited(45)), { midpoint: 50 });
  assert.equal(v.target.midpoint, 50);
  assert.equal(v.ok, false);
});

test("the curve decays in proportion: it never rises, never goes below zero, and a slow zone compounds", () => {
  const c = holdingCurve(edited(45));
  for (let i = 1; i < c.points.length; i += 1) assert.ok(c.points[i].hold <= c.points[i - 1].hold);
  assert.ok(c.min > 0);
  // One empty window loses less than the third empty window in a row (both measured late, at a similar hold).
  const held = [{ start: 0, type: "photo-2.5D" }, ...Array.from({ length: 200 }, (_, i) => ({ start: 5 * (i + 1), type: "photo-2.5D" })).filter((s) => !(s.start > 600 && s.start < 620) && s.start !== 800)];
  const h = holdingCurve({ shots: held, durationSeconds: 1000 });
  const loss = (/** @type {number} */ at) => { const p = h.points.find((x) => x.at === at); return p ? -p.delta / (p.hold - p.delta) : 0; };
  assert.ok(loss(620) > loss(805) * 1.5, `third empty window ${loss(620)} vs a lone one ${loss(805)}`);
});

test("another moment of one archive film is a new picture; the same clip playing on is not", () => {
  const film = (/** @type {number[]} */ ins) => ({ durationSeconds: ins.length * 5, video: ins.map((sourceIn, i) => ({ id: `S${i}`, type: "clip", url: "https://a/film.mp4", sourceIn, start: i * 5, end: i * 5 + 5 })) });
  assert.equal(signalShares(attentionCurve(film([652, 484, 1282, 90]))).change, 1);
  assert.equal(signalShares(attentionCurve(film([652, 657, 662, 667]))).change, 0.25);
  assert.equal(signalShares(attentionCurve(film([0, 0, 0, 0]))).change, 0.25, "a photograph or the same seconds again");
});
