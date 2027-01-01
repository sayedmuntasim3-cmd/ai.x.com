import assert from "node:assert/strict";
import { test } from "node:test";
import { AGENT_LIMITS, agentsOfFrames, castOf, frameDiff, isBeamFlash, inkOf, lumaStats, neonShare, onScreen, storyPlace, tiltOf, grayOfRgb } from "./film-agents.mjs";

const W = 96, H = 54;
/** A busy colour picture (deterministic texture) with a base tint. */
function picture(seed = 1, tint = [1, 1, 1], base = 60, span = 140) {
  const rgb = new Uint8Array(W * H * 3);
  let s = seed * 9301 + 49297;
  for (let i = 0; i < W * H; i += 1) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const v = base + (s % span);
    rgb[i * 3] = Math.min(255, v * tint[0]); rgb[i * 3 + 1] = Math.min(255, v * tint[1]); rgb[i * 3 + 2] = Math.min(255, v * tint[2]);
  }
  return rgb;
}
const solid = (/** @type {number} */ r, /** @type {number} */ g, /** @type {number} */ b) => { const x = new Uint8Array(W * H * 3); for (let i = 0; i < W * H; i += 1) { x[i * 3] = r; x[i * 3 + 1] = g; x[i * 3 + 2] = b; } return x; };
/** A picture rotated by `deg` on black, as a polaroid dropped on a table. */
function tilted(deg, seed = 3) {
  const src = picture(seed);
  const out = new Uint8Array(W * H * 3);
  const a = (deg * Math.PI) / 180, cx = W / 2, cy = H / 2, hw = 28, hh = 18;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const dx = x - cx, dy = y - cy;
    const u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(u) < hw && Math.abs(v) < hh) { const i = y * W + x; out[i * 3] = src[i * 3]; out[i * 3 + 1] = src[i * 3 + 1]; out[i * 3 + 2] = src[i * 3 + 2]; }
  }
  return out;
}

/** A film: shots of 4 s each at 2 fps, each shot's frames made by `make(shotIndex, frameIndex)`. */
function film(n, make, extra = (/** @type {number} */ i) => ({})) {
  const video = Array.from({ length: n }, (_, i) => ({ id: `S${i + 1}`, start: i * 4, end: (i + 1) * 4, type: "clip", url: `u${i}`, ...extra(i) }));
  const frames = [];
  for (let i = 0; i < n; i += 1) for (let k = 0; k < 8; k += 1) frames.push(make(i, k));
  return agentsOfFrames(video, frames.length, (i) => ({ rgb: frames[i], w: W, h: H }), 2);
}
const role = (/** @type {any} */ r, /** @type {string} */ id) => r.results.find((/** @type {any} */ x) => x.role === id);
const clean = (/** @type {number} */ i) => picture(10 + i, [1.05, 1, 0.95]);

test("a clean film passes every picture agent", () => {
  const r = film(6, (i) => clean(i));
  for (const x of r.results) assert.deepEqual(x.findings.filter((f) => f.severity === "block"), [], x.role);
});

test("a tilted polaroid on black is found by composition, with the shot number", () => {
  const r = film(6, (i) => (i === 2 ? tilted(12) : clean(i)));
  const c = role(r, "cinematography-composition");
  assert.equal(c.pass, false);
  assert.equal(c.findings[0].shot, "S3");
  assert.match(c.findings[0].reason, /tilted/);
  assert.equal(tiltOf(grayOfRgb(tilted(0)), W, H).tilted, false, "a straight picture on black is not tilted");
});

test("one steep outline on a dark ground is the subject, not a tilted picture; a steeply turned card still is", () => {
  const gray = new Uint8Array(W * H);
  // A leaf against black: only the left outline slants steeply, the other sides are ragged or reach the edge.
  for (let y = 0; y < H; y += 1) for (let x = Math.max(0, 40 - y); x < W; x += 1) gray[y * W + x] = 60 + ((x * 37 + y * 91) % 150);
  assert.equal(tiltOf(gray, W, H).tilted, false);
  assert.equal(tiltOf(grayOfRgb(tilted(30)), W, H).tilted, true);
});

test("a burnt-out shot fails exposure", () => {
  const r = film(6, (i) => (i === 4 ? solid(252, 252, 252) : clean(i)));
  const e = role(r, "color-exposure");
  assert.equal(e.pass, false);
  assert.equal(e.findings[0].shot, "S5");
});

test("a shot with another colour cast than the film fails white balance", () => {
  const r = film(7, (i) => (i === 3 ? picture(50, [0.5, 1, 1.6]) : clean(i)));
  const w = role(r, "color-white-balance");
  assert.ok(w.findings.some((f) => f.shot === "S4"), JSON.stringify(w.findings));
  assert.equal(castOf(solid(5, 5, 5)), null);
});

test("neon over-saturation and posterised pictures fail the artifact check", () => {
  const neon = new Uint8Array(W * H * 3); for (let i = 0; i < W * H; i += 1) { neon[i * 3] = i % 2 ? 255 : 0; neon[i * 3 + 1] = 0; neon[i * 3 + 2] = i % 2 ? 0 : 255; }
  assert.ok(neonShare(neon) > AGENT_LIMITS.neonShare);
  const r = film(6, (i) => (i === 1 ? neon : clean(i)));
  assert.ok(role(r, "color-artifact-check").findings.some((f) => f.shot === "S2" && f.severity === "block"));
  const poster = picture(8); for (let i = 0; i < poster.length; i += 1) poster[i] = Math.round(poster[i] / 64) * 64;
  assert.ok(lumaStats(poster).levels < AGENT_LIMITS.posterLevels);
});

test("a one-frame glitch inside a shot is found by the artifact QC", () => {
  const base = picture(30);
  const r = film(5, (i, k) => (i === 2 && k === 4 ? solid(255, 255, 255) : i === 2 ? base : clean(i)));
  const q = role(r, "quality-artifact-qc");
  assert.equal(q.pass, false);
  assert.equal(q.findings[0].shot, "S3");
  assert.ok(frameDiff(base, solid(255, 255, 255)) > 40);
});

test("one still held far too long, and a harsh cut, fail continuity", () => {
  const r = film(5, (i) => (i === 1 ? picture(60, [1, 1, 1], 0, 40) : i === 2 ? picture(61, [1, 1, 1], 180, 70) : clean(i)), (i) => (i === 3 ? { still: true, end: 4 * 3 + 14 } : {}));
  const c = role(r, "editing-continuity-match");
  assert.ok(c.findings.some((f) => f.code === "critic.hold" && f.shot === "S4"), JSON.stringify(c.findings));
  assert.ok(c.findings.some((f) => f.code === "critic.gradeJump" && f.shot === "S3"), JSON.stringify(c.findings));
});

test("a flash into the next picture is not a grade jump; two pictures that still differ after it are", () => {
  const white = solid(255, 255, 255);
  const flashed = (after) => film(5, (i, k) => (i === 2 ? (k === 0 ? white : after) : clean(i)), (i) => (i === 2 ? { transition: "flash" } : {}));
  const jumps = (r) => role(r, "editing-continuity-match").findings.filter((f) => f.code === "critic.gradeJump" && f.shot === "S3");
  assert.equal(jumps(flashed(clean(2))).length, 0);
  assert.equal(jumps(flashed(solid(4, 4, 4))).length, 1);
});

test("an opening on black fails intro/outro", () => {
  const r = film(5, (i) => (i === 0 ? solid(2, 2, 2) : clean(i)));
  const o = role(r, "editing-intro-outro");
  assert.equal(o.pass, false);
  assert.equal(o.findings[0].shot, "S1");
});

test("a designed card with nothing drawn fails the diagram builder; real text passes", () => {
  const text = solid(10, 10, 10); for (let y = 20; y < 30; y += 1) for (let x = 20; x < 76; x += 1) { const i = (y * W + x) * 3; text[i] = text[i + 1] = text[i + 2] = 240; }
  const r = film(5, (i) => (i === 1 ? solid(10, 10, 10) : i === 2 ? text : clean(i)), (i) => (i === 1 || i === 2 ? { kinetic: true } : {}));
  const d = role(r, "animation-diagram-builder");
  assert.deepEqual(d.findings.map((f) => f.shot), ["S2"]);
  assert.ok(inkOf(text, W, H).ink > 0.05);
});

test("a flying map is read once its pin has landed; one that never draws anything still fails", () => {
  const dark = solid(10, 10, 10), pin = solid(10, 10, 10);
  for (let y = 20; y < 26; y += 1) for (let x = 20; x < 50; x += 1) { const i = (y * W + x) * 3; pin[i] = pin[i + 1] = pin[i + 2] = 240; }
  const r = film(5, (i, k) => (i === 1 ? (k >= 5 ? pin : dark) : i === 2 ? dark : clean(i)), (i) => (i === 1 || i === 2 ? { type: "card", url: null, graphic: { template: "geomap", data: {} } } : {}));
  assert.deepEqual(role(r, "animation-diagram-builder").findings.map((f) => f.shot), ["S3"]);
});

test("storyPlace: a Moon picture on the launch lines belongs to the landing", () => {
  const lines = [
    { start: 0, end: 30, narration: "The Saturn V stood on the pad. Ignition. The engines lit and the rocket began to rise." },
    { start: 30, end: 120, narration: "Four days later the lander touched down. The astronauts walked on the Moon and left their footprints in the lunar dust." },
  ];
  const shots = [
    { id: "S1", start: 5, end: 15, subject: "Moon surface crater", type: "clip", rung: "R3" },
    { id: "S2", start: 15, end: 25, subject: "Saturn V rocket launch", type: "clip", rung: "R2" },
    { id: "S3", start: 90, end: 100, subject: "Moon surface crater", type: "clip", rung: "R3" },
  ];
  const far = lines.concat([{ start: 400, end: 430, narration: "Years later the Moon was visited again." }]);
  const r = storyPlace(shots, far, { far: 60, near: 5 });
  assert.deepEqual(r.findings.map((f) => f.shot), ["S1"]);
  assert.equal(r.pass, false);
});

test("storyPlace: the film's own subject fits every shot (its topic, or a word said across the film)", () => {
  const lines = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ start: i * 100, end: i * 100 + 30, narration: i % 2 ? "The water kept rising behind the wall." : "Teton Dam was the pride of the valley." }));
  const shots = [{ id: "T1", start: 140, end: 150, subject: "Teton dam crest", type: "clip", rung: "R3" }, { id: "M1", start: 140, end: 150, subject: "Moon crater", type: "clip", rung: "R3" }];
  const moon = lines.concat([{ start: 900, end: 930, narration: "Far away, the Moon rose over the crater." }]);
  assert.deepEqual(storyPlace(shots, moon, { far: 60, near: 5 }).findings.map((f) => f.shot), ["M1"], "Teton is said in every quarter: never out of place; the Moon still is");
  const once = [{ start: 0, end: 30, narration: "The valley slept." }, { start: 30, end: 60, narration: "Water rose." }, { start: 700, end: 730, narration: "Teton was gone." }];
  const t1 = [{ id: "T1", start: 5, end: 15, subject: "Teton dam crest", type: "clip", rung: "R3" }];
  assert.equal(storyPlace(t1, once, { far: 60, near: 5 }).findings.length, 1, "said once, far away: out of place");
  assert.equal(storyPlace(t1, once, { far: 60, near: 5, topic: "Teton Dam collapse" }).findings.length, 0, "the topic's own words fit every shot");
});

test("the critic blocks on a crew finding, and the auto-fix loop re-picks exactly that shot", async () => {
  const { critique } = await import("./critic.mjs");
  const { failingShots, shotLevelOnly } = await import("./autofix.mjs");
  const r = film(6, (i) => (i === 2 ? tilted(12) : clean(i)));
  const video = Array.from({ length: 6 }, (_, i) => ({ id: `S${i + 1}`, start: i * 4, end: (i + 1) * 4, type: "clip", url: `u${i}` }));
  const timeline = { video, durationSeconds: 24, fps: 30, width: 1920, height: 1080, narration: [], captions: [], music: [], sfx: [] };
  const plan = [{ role: "cinematography-visual-metaphor", shot: "S5", code: "critic.pictureOutOfPlace", severity: "block", reason: "the Moon picture sits on the launch lines" }];
  const c = critique(timeline, { durationSeconds: 24 }, { voiceFilm: true, agents: { results: r.results, plan } });
  const codes = c.findings.filter((f) => f.severity === "block").map((f) => f.code);
  assert.ok(codes.includes("critic.tilted") && codes.includes("critic.pictureOutOfPlace"), codes.join(","));
  const failing = failingShots({ shots: video, agents: { results: r.results, plan } });
  assert.deepEqual([...failing.get("S3") ?? []], ["critic.tilted"]);
  assert.deepEqual([...failing.get("S5") ?? []], ["critic.pictureOutOfPlace"]);
  assert.equal(shotLevelOnly([{ severity: "block", code: "critic.tilted" }, { severity: "block", code: "critic.unfilled" }]), true);
  // taste blocks (#123) are re-picked too now
  assert.deepEqual([...failingShots({ shots: video, taste: { unfilled: [{ id: "S1", filled: 0.4 }], logos: [{ id: "S2" }], repeats: [{ a: "S3", b: "S4" }] } }).keys()].sort(), ["S1", "S2", "S4"]);
});

test("W3: a lighthouse beam in a night shot is not a glitch; a blown-out frame in the same shot still is", () => {
  const night = picture(40, [1, 1, 1], 5, 30);
  const beam = new Uint8Array(night);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < 30; x += 1) { const i = (y * W + x) * 3; beam[i] = beam[i + 1] = beam[i + 2] = 250; }
  assert.ok(frameDiff(night, beam) >= AGENT_LIMITS.glitchMin, "the flash is big enough to have been called a glitch before");
  assert.equal(isBeamFlash(night, beam), true);
  assert.equal(isBeamFlash(night, solid(255, 255, 255)), false, "a whole-frame blow-out is a glitch");
  assert.equal(isBeamFlash(picture(41), beam), false, "a day shot is not excused");
  const r = film(5, (i, k) => (i === 2 && k === 4 ? beam : i === 2 ? night : clean(i)));
  assert.equal(role(r, "quality-artifact-qc").findings.length, 0, JSON.stringify(role(r, "quality-artifact-qc").findings));
});

test("W3: archive stills with the period grade are judged against each other, not against the modern shots", () => {
  const warm = (/** @type {number} */ i) => picture(70 + i, [1.5, 1, 0.55]);
  const r = film(7, (i) => (i === 3 || i === 4 ? warm(i) : picture(10 + i, [1, 1, 1])), (i) => (i === 3 || i === 4 ? { still: true, sourcePageUrl: "https://archive.org/details/x" } : {}));
  assert.equal(role(r, "color-white-balance").findings.length, 0, JSON.stringify(role(r, "color-white-balance").findings));
  const odd = film(7, (i) => (i === 3 || i === 4 ? warm(i) : picture(10 + i, [1, 1, 1])));
  assert.ok(role(odd, "color-white-balance").findings.length >= 1, "the same warm pictures that are not archive are still a cast");
});

test("W3 r2: a jump the edit drew on purpose (a shake, a flash into the next shot) is not a glitch", () => {
  const base = picture(30);
  const mk = (/** @type {any} */ extra) => film(5, (i, k) => (i === 2 && k === 4 ? solid(255, 255, 255) : i === 2 ? base : clean(i)), (i) => (i === 2 ? extra : {}));
  assert.equal(role(mk({}), "quality-artifact-qc").pass, false, "the same frame with no event is a glitch");
  assert.equal(role(mk({ shakes: [2] }), "quality-artifact-qc").pass, true, "a shake at 10 s");
});

test("a satellite map fills its frame and is not an empty card; an empty map card still blocks", () => {
  const map = { lat: 43.9, lon: -111.5, label: "Teton Dam" };
  const block = (/** @type {any} */ r) => role(r, "animation-diagram-builder").findings.filter((/** @type {any} */ f) => f.severity === "block").map((/** @type {any} */ f) => f.shot);
  const on = (/** @type {number} */ i) => (i === 2 ? { type: "card", url: null, map } : {});
  assert.deepEqual(block(film(5, (i) => clean(i), on)), []);
  assert.deepEqual(block(film(5, (i) => (i === 2 ? solid(20, 30, 40) : clean(i)), on)), ["S3"]);
});

test("a photograph on a kinetic-flagged clip is not read as a drawn card; an empty one still blocks", () => {
  const on = (/** @type {number} */ i) => (i === 1 || i === 2 ? { kinetic: true } : {});
  const busy = solid(10, 10, 10); for (let i = 0; i < W * H; i += 1) { const v = (i % 2) * 200 + 20; busy[i * 3] = busy[i * 3 + 1] = busy[i * 3 + 2] = v; }
  const r = film(5, (i) => (i === 1 ? solid(10, 10, 10) : i === 2 ? busy : clean(i)), on);
  assert.deepEqual(role(r, "animation-diagram-builder").findings.map((/** @type {any} */ f) => f.shot), ["S2"]);
});

test("a plan's out-of-place finding holds only while a picture is on screen for that shot; posture words name nothing", () => {
  const f = (shot) => ({ shot, code: "critic.pictureOutOfPlace", severity: "block" });
  const video = [{ id: "S1-1.2", url: "https://x.example.org/a.jpg" }, { id: "S2-1", url: null, type: "card" }, { id: "S3-1-V4", url: null }];
  assert.deepEqual(onScreen([f("S1-1"), f("S2-1"), f("S3-1"), f("S4-1"), { shot: "S4-1", code: "critic.tilted" }], video).map((x) => `${x.shot} ${x.code}`), ["S1-1 critic.pictureOutOfPlace", "S4-1 critic.tilted"]);
  const lines = [{ start: 0, end: 10, narration: "The oil had stopped." }, { start: 200, end: 210, narration: "He was standing beside the astronaut." }];
  const at = (subject) => storyPlace([{ id: "A", start: 0, end: 5, subject, type: "live-video" }], lines, { far: 60, near: 5 }).findings.length;
  assert.equal(at("oil rig standing beside"), 0);
  assert.equal(at("astronaut standing beside"), 1, "a word that names something, said only far away, still blocks");
});

test("a filmed reconstruction is read across its move, not at one instant; an empty one still fails", () => {
  const W2 = 96, H2 = 54;
  const plain = new Uint8Array(W2 * H2 * 3).fill(60);
  const seen = plain.slice(); seen.fill(220, 0, W2 * 12 * 3);
  const v = { id: "C1", type: "card", start: 0, end: 10, graphic: { template: "mechanism", data: { cinema: { url: "x.mp4" } } } };
  const blocks = (/** @type {(i: number) => Uint8Array} */ at) => role(agentsOfFrames([v], 20, (i) => ({ rgb: at(i), w: W2, h: H2 }), 2), "animation-diagram-builder")
    .findings.filter((/** @type {any} */ f) => f.severity === "block");
  assert.equal(blocks((i) => (i < 4 ? seen : plain)).length, 0);
  assert.equal(blocks(() => plain).length, 1);
});
