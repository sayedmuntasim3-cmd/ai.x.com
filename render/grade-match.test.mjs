import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { AGENT_LIMITS } from "./film-agents.mjs";
import { EXPOSURE } from "./look.mjs";
import { GRADE_MATCH, castsAway, curved, lit, matchGrades, planCasts, planExposure, samplesOf } from "./grade-match.mjs";
import { matchFilter } from "./white-balance.mjs";

let ffmpeg = true;
try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); } catch { ffmpeg = false; }

/** @param {number} at @param {number} y @param {object} [more] */
const flat = (at, y, more = {}) => ({ at, first: y, mid: y, last: y, ...more });
const edge = (/** @type {any[]} */ s, /** @type {number[]} */ g, /** @type {number} */ k) => Math.abs(curved(s[k - 1].last, g[k - 1]) - curved(s[k].first, g[k]));

test("a run of pictures already on one grade is left as drawn", () => {
  assert.deepEqual(planExposure([flat(0, 110), flat(1, 118), flat(2, 104), flat(3, 121)]), [1, 1, 1, 1]);
});

test("a harsh cut (Challenger SC0022-2 -> SC0023-1, 87 levels) ends under the critic's limit, the night shot moving least", () => {
  const shots = [flat(0, 112), flat(1, 38), flat(2, 125), flat(3, 116)];
  const g = planExposure(shots);
  assert.ok(Math.abs(shots[1].mid - shots[2].mid) >= AGENT_LIMITS.gradeLumaJump);
  assert.ok(edge(shots, g, 2) < AGENT_LIMITS.gradeLumaJump, `cut left at ${edge(shots, g, 2).toFixed(1)}`);
  // A night picture is only nudged (look.mjs MATCH keeps night as night).
  assert.ok(Math.abs(curved(38, g[1]) - 38) <= GRADE_MATCH.held + 0.5);
  for (const [k, y] of shots.entries()) assert.ok(Math.abs(curved(y.mid, g[k]) - y.mid) <= GRADE_MATCH.most + 0.5, "no shot moves past the house limit");
});

test("the finish card's 18-level jumps between ordinary pictures are closed where the house limits allow", () => {
  const shots = [flat(0, 95), flat(1, 140), flat(2, 100), flat(3, 150), flat(4, 105)];
  const g = planExposure(shots);
  const before = shots.slice(1).filter((s, k) => Math.abs(s.mid - shots[k].mid) >= EXPOSURE.jump).length;
  const after = shots.slice(1).filter((s, k) => Math.abs(curved(s.mid, g[k + 1]) - curved(shots[k].mid, g[k])) >= EXPOSURE.jump).length;
  assert.equal(before, 4);
  assert.ok(after < before, `${before} -> ${after}`);
});

test("the finish card's own reading is what the 18-level term counts", () => {
  // Rendered light is level, but the readings the finish card counts are 40 apart: the plan closes the readings' gap.
  const g = planExposure([flat(0, 120, { reading: 100 }), flat(1, 120, { reading: 140 })]);
  assert.ok(g[0] < 1 && g[1] > 1, `gammas ${g}`);
});

test("a dip through black, a fixed neighbour and a shot that is not next in the film are never pulled", () => {
  assert.deepEqual(planExposure([flat(0, 30), flat(1, 200, { dipIn: true })]), [1, 1]);
  assert.deepEqual(planExposure([flat(0, 30), flat(2, 200)]), [1, 1]);
  const g = planExposure([flat(0, 30, { fixed: true }), flat(1, 150)]);
  assert.equal(g[0], 1);
  assert.ok(g[1] > 1, "only the shot this render owns moves");
});

test("the plan is the same on every machine (deterministic)", () => {
  const shots = Array.from({ length: 40 }, (_, k) => flat(k, 40 + ((k * 73) % 170)));
  assert.deepEqual(planExposure(shots), planExposure(shots));
});

test("the critic's frames of a shot: the first clear one after a flash or a fade, the middle, the last before the cut", () => {
  assert.deepEqual(samplesOf({ frames: 150 }, 30), { first: 12, mid: 75, last: 137 });
  assert.equal(samplesOf({ frames: 150, transition: "flash" }, 30).first, 17);
  assert.equal(samplesOf({ frames: 150, fadeIn: 1 }, 30).first, 38);
  assert.deepEqual(samplesOf({ frames: 3 }, 30), { first: 2, mid: 1, last: 0 });
});

test("casts are judged as the critic judges them: against the median, archive stills against archive stills", () => {
  const neutral = { rg: 0.02, bg: -0.1 };
  const shots = [
    { at: 0, cast: neutral }, { at: 1, cast: { rg: 0.03, bg: -0.12 } }, { at: 2, cast: { rg: 0.01, bg: -0.09 } },
    { at: 8, cast: { rg: 0.04, bg: -0.11 } }, { at: 9, cast: { rg: 0.0, bg: -0.08 } }, { at: 10, cast: neutral }, { at: 11, cast: { rg: 0.05, bg: -0.13 } },
    { at: 3, cast: { rg: -0.3, bg: -0.4 } }, // Challenger: 0.5 "cooler/greener"
    { at: 4, cast: { rg: 0.4, bg: -0.25 } }, // Key Bridge: 0.38 "warmer/redder"
    { at: 5, cast: { rg: 0.3, bg: -0.3 }, archive: true }, { at: 6, cast: { rg: 0.32, bg: -0.31 }, archive: true },
    { at: 7, cast: { rg: 0.35, bg: -0.27 }, own: true },
  ];
  const away = castsAway(shots);
  assert.ok(/** @type {any} */ (away.get(3)).away > AGENT_LIMITS.castFromFilm);
  assert.ok(/** @type {any} */ (away.get(5)).away < 0.05, "a period print is judged against the other prints");
  const plan = planCasts(shots);
  assert.deepEqual([...plan.keys()].sort(), [3, 4, 7]);
  assert.ok(!plan.has(5) && !plan.has(6));
  assert.equal(planCasts(shots.slice(0, 3)).size, 0, "under four measured casts nothing is judged");
});

test("matchFilter brings a cast to the goal around the reference and keeps the light", () => {
  const f = matchFilter({ rg: -0.3, bg: -0.4 }, { rg: 0.02, bg: -0.1 }, 0.2);
  const [rr, gg, bb] = [...f.matchAll(/(rr|gg|bb)=([\d.]+)/g)].map((m) => Number(m[2]));
  assert.ok(rr > gg && bb > gg, f);
  assert.ok(Math.abs(0.299 * rr + 0.587 * gg + 0.114 * bb - 1) < 0.01, "luma kept");
  const left = Math.hypot(-0.3 + Math.log(rr / gg) - 0.02, -0.4 + Math.log(bb / gg) + 0.1);
  assert.ok(Math.abs(left - 0.2) < 0.02, `left ${left}`);
  assert.equal(matchFilter({ rg: 0.05, bg: -0.1 }, { rg: 0.02, bg: -0.1 }, 0.2), "");
  assert.equal(matchFilter(null, { rg: 0, bg: 0 }, 0.2), "");
});

test("on drawn segments: the harsh cut, the off-grade cast and the banded picture are mended and measured again", { skip: !ffmpeg }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "grade-match-"));
  const enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-r", "30", "-an"];
  const make = (/** @type {string} */ name, /** @type {string} */ src) => {
    const file = join(dir, `${name}.mp4`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", src, "-frames:v", "30", ...enc, file]);
    return file;
  };
  const texture = (/** @type {string} */ c) => `color=${c}:s=320x180:r=30,noise=alls=14:allf=u,gblur=sigma=1`;
  const segments = [
    make("00000-a", texture("0x6a6e70")),
    make("00001-b", texture("0xe0e2e0")), // ~100 levels brighter than its neighbours
    make("00002-c", texture("0x707274")),
    make("00003-d", texture("0x4a6aa0")), // a blue cast the others do not have
    make("00004-e", texture("0x6e7072")),
    make("00005-f", "color=gray:s=320x180:r=30,format=yuv420p,geq=lum='40+floor(X*12/W)*12':cb=128:cr=128"), // banded: 12 steps
    make("00006-g", texture("0x727476")),
  ];
  const video = segments.map((_, i) => ({ id: `SC${i}`, type: "clip", url: `https://example.org/${i}.jpg`, frames: 30, start: i, end: i + 1 }));
  const original = [...segments];
  const { report, shifts } = await matchGrades({ video, segments, from: 0, to: video.length, fps: 30, enc, noteDir: dir });
  assert.equal(report.measured, 7);
  assert.ok(report.before.hard >= 1 && report.after.hard === 0, JSON.stringify(report));
  assert.ok(report.before.cast >= 1 && report.after.cast === 0, JSON.stringify(report));
  assert.ok(report.before.banding === 1 && report.after.banding === 0, JSON.stringify(report));
  // The 18-level count may rise here: the paper-white shot may drop only 14 levels, so its neighbours rise to end the harsh cut (the critic's block comes first).
  assert.equal(typeof report.after.soft, "number");
  assert.notEqual(segments[1], original[1]);
  assert.ok(shifts.get(1) !== undefined && Number(shifts.get(1)) < 0, "the bright shot was brought down");
  for (const f of original) assert.ok(existsSync(f), "the drawn shot stays (it is the cache)");
  for (const [i, f] of segments.entries()) if (f !== original[i]) assert.match(f, /[\\/]\d{5}-[0-9a-f]{16}\.mp4$/, "a matched shot is named like a drawn one, so a fix round carries it");
  // A second run reads its notes and its files: the same result, nothing encoded again.
  const again = [...original];
  const second = await matchGrades({ video, segments: again, from: 0, to: video.length, fps: 30, enc, noteDir: dir });
  assert.deepEqual(again, segments);
  assert.deepEqual(second.report, report);
});

test("a white drawing between photographs has its white taken down until the cuts stop jumping", () => {
  const shots = [flat(0, 118), flat(1, 180), flat(2, 122)];
  const p = planExposure(shots);
  assert.ok(p[1] < 0.8 && p[1] >= GRADE_MATCH.pageMin, `page ${p}`);
  const after = shots.map((s, k) => lit(s, s.mid, p[k]));
  for (let k = 1; k < 3; k += 1) assert.ok(Math.abs(after[k] - after[k - 1]) < EXPOSURE.jump, `still ${after}`);
});
