import { test } from "node:test";
import assert from "node:assert/strict";
import { DOCTOR_MAX_RETRIES, planDoctor, runFilmDoctor, STATE_KEY } from "./film-doctor.mjs";

const T0 = Date.parse("2026-12-11T12:00:00Z");
const min = (/** @type {number} */ m) => new Date(T0 - m * 60_000).toISOString();
const failed = (/** @type {string} */ id, /** @type {number} */ agoMin, en = "Stage failed: render crashed") => ({ id, status: "failed", progress: [{ stage: "queued", ok: true, at: min(agoMin + 30) }, { stage: "render", ok: false, at: min(agoMin), message: { en, bn: "x" } }] });
const fixture = () => [failed("fail-old", 120), failed("fail-new", 1), failed("quota", 10, "Gemini quota 429"), { id: "stuck-running", status: "running", progress: [] }, { id: "done", status: "done", progress: [] }, { id: "draft", status: "draft", progress: [] }, { id: "quran", status: "awaiting-review", progress: [] }, { id: "up", status: "uploading", progress: [] }];

test("plan: only failed films that waited long enough are retried; the rest are left alone", () => {
  const p = planDoctor(fixture(), {}, T0);
  assert.deepEqual(p.retry.map((r) => r.id), ["fail-old"]);
  assert.ok(p.skipped.some((s) => s.id === "fail-new" && /waiting/.test(s.why)));
  assert.ok(p.skipped.some((s) => s.id === "quota" && /waiting 20/.test(s.why)), "quota failures wait at least 30 min");
  for (const id of ["stuck-running", "done", "draft", "quran", "up"]) assert.ok(!p.retry.some((r) => r.id === id) && p.skipped.some((s) => s.id === id), id);
});

test("waits grow: the 2nd retry needs 20 min, the 3rd 60 min; after the 3rd fails it gives up", () => {
  assert.equal(planDoctor([failed("a", 10)], { a: { attempts: 1 } }, T0).retry.length, 0);
  assert.equal(planDoctor([failed("a", 25)], { a: { attempts: 1 } }, T0).retry[0]?.attempt, 2);
  assert.equal(planDoctor([failed("a", 30)], { a: { attempts: 2 } }, T0).retry.length, 0);
  assert.equal(planDoctor([failed("a", 61)], { a: { attempts: 2 } }, T0).retry[0]?.attempt, 3);
  const g = planDoctor([failed("a", 1)], { a: { attempts: DOCTOR_MAX_RETRIES } }, T0);
  assert.deepEqual(g.giveUp.map((x) => x.id), ["a"]);
  assert.equal(g.retry.length, 0);
});

test("a film that already carries the doctor's last word is not retried again", () => {
  const f = failed("a", 500); f.progress.push({ stage: "doctor", ok: false, at: min(400), message: { en: "gave up", bn: "x" } });
  const p = planDoctor([f], { a: { attempts: 3 } }, T0);
  assert.equal(p.retry.length, 0); assert.equal(p.giveUp.length, 0);
});

test("a film whose run is in flight keeps its retry count; a finished film forgets it", () => {
  const p = planDoctor([{ id: "r", status: "running", progress: [] }, { id: "d", status: "done", progress: [] }], { r: { attempts: 2 }, d: { attempts: 2 } }, T0);
  assert.deepEqual(Object.keys(p.state), ["r"]);
});

/** @param {any} [list] */
function bucket(list) {
  /** @type {Map<string, string>} */
  const f = new Map();
  return { f, async get(/** @type {string} */ k) { const v = f.get(k); return v === undefined ? null : { size: v.length, text: async () => v }; }, async put(/** @type {string} */ k, /** @type {any} */ v) { f.set(k, typeof v === "string" ? v : ""); }, async delete() {}, async list(/** @type {any} */ o) { if (!o?.delimiter) return { objects: [...f.keys()].filter((k) => k.startsWith(o?.prefix ?? "")).map((key) => ({ key, uploaded: new Date(8.64e15) })), delimitedPrefixes: [] }; return { objects: [], delimitedPrefixes: [...f.keys()].filter((k) => k.endsWith("/voice.json")).map((k) => k.replace("voice.json", "")) }; } };
}
const rec = (/** @type {string} */ id, /** @type {any[]} */ progress) => JSON.stringify({ id, kind: "narration", ext: "mp3", fileName: "s.mp3", bytes: 5000, topic: "", surah: null, ayat: "", reciter: "", audioKey: `voice/${id}/audio.mp3`, uploaded: true, createdAt: "2026-12-11T00:00:00Z", progress });
const E = (/** @type {string} */ stage, /** @type {boolean} */ ok, /** @type {number} */ ago) => ({ at: new Date(T0 - ago * 60_000).toISOString(), stage, ok, message: { en: ok ? stage : "Stage failed: Gemini quota 429", bn: "ব্যর্থ" } });
const FAIL = "aaaaaaaa-0000-0000-0000-000000000001", STUCK = "aaaaaaaa-0000-0000-0000-000000000002", DONE = "aaaaaaaa-0000-0000-0000-000000000003";

test("round, end to end: failed film retried, stuck film stopped then retried, done film untouched, 3rd failure leaves en+bn words", async () => {
  let t = T0;
  const b = bucket();
  b.f.set(`voice/${FAIL}/voice.json`, rec(FAIL, [E("queued", true, 200), E("render", false, 120)]));
  b.f.set(`voice/${STUCK}/voice.json`, JSON.stringify({ ...JSON.parse(rec(STUCK, [E("queued", true, 400), E("pictures", true, 300)])), beatAt: new Date(T0 - 290 * 60_000).toISOString() }));
  b.f.set(`voice/${DONE}/voice.json`, rec(DONE, [E("queued", true, 400), E("done", true, 300)]));
  const env = { FILMS: b, STUDIO_TOKEN: "t", GITHUB_TOKEN: "g", GITHUB_REPO: "o/r", SITE_URL: "https://x.test" };
  /** @type {string[]} */ const asked = [];
  const gh = async (/** @type {string} */ u, /** @type {any} */ init) => { asked.push(`${init?.method ?? "GET"} ${u}`); return new Response(null, { status: u.endsWith("/cancel") ? 202 : 204 }); };
  const round = () => runFilmDoctor(env, { now: () => t, fetch: gh });
  const dispatches = () => asked.filter((u) => u.includes("dispatches")).length;
  const r1 = await round();
  assert.deepEqual(r1.retried, [FAIL], "round 1: the failed film only (the stuck one was only just marked stopped)");
  assert.equal(dispatches(), 1);
  assert.ok(JSON.parse(/** @type {string} */ (b.f.get(`voice/${DONE}/voice.json`))).progress.length === 2, "the done film is untouched");
  t += 35 * 60_000; // a film that went quiet waits 30 min, like a quota failure
  const r2 = await round();
  assert.deepEqual(r2.retried, [STUCK], "round 2: the stopped film, after its wait; the film already running is not started twice");
  // Both runs fail again and again: the 3rd retry fails -> one en + bn line, nothing more is started.
  for (let n = 0; n < 3; n += 1) {
    for (const id of [FAIL, STUCK]) { const r = JSON.parse(/** @type {string} */ (b.f.get(`voice/${id}/voice.json`))); r.progress.push({ ...E("render", false, 0), at: new Date(t).toISOString() }); b.f.set(`voice/${id}/voice.json`, JSON.stringify(r)); }
    t += 70 * 60_000;
    await round();
  }
  const before = dispatches();
  for (const id of [FAIL, STUCK]) { const r = JSON.parse(/** @type {string} */ (b.f.get(`voice/${id}/voice.json`))); r.progress.push({ ...E("render", false, 0), at: new Date(t).toISOString() }); b.f.set(`voice/${id}/voice.json`, JSON.stringify(r)); }
  t += 70 * 60_000;
  const last = await round();
  assert.deepEqual(last.gaveUp.sort(), [FAIL, STUCK].sort());
  assert.equal(dispatches(), before, "no 4th retry");
  const rf = JSON.parse(/** @type {string} */ (b.f.get(`voice/${FAIL}/voice.json`)));
  const word = rf.progress.at(-1);
  assert.equal(word.stage, "doctor");
  assert.match(word.message.en, /3 times/); assert.match(word.message.bn, /ফিল্ম ডাক্তার/);
  const again = await round();
  assert.deepEqual([again.retried, again.gaveUp], [[], []], "and it stays quiet afterwards");
  assert.ok(STATE_KEY.startsWith("voice-doctor/"));
});

import { causeOf } from "./film-doctor.mjs";

const WORDS = 'Stopped at "words": The film machine stopped at stage words: - 48 scenes cut on the voice\'s own word times. - Every spoken word is in the plan, unchanged and in order. ! The scenes end at 386.69, the recording at 376.87. . If no reason is given, a step passed its time limit. Details: https://github.com/x/y/actions/runs/1';

test("the real cause is pulled out of the film machine's log tail", () => {
  assert.equal(causeOf(WORDS), "The scenes end at 386.69, the recording at 376.87.");
  assert.equal(causeOf("plain failure text"), "plain failure text");
});

test("the same failure twice at the same stage ends the retries early, with the cause in en + bn", async () => {
  const same = (/** @type {number} */ ago) => ({ stage: "words", ok: false, at: min(ago), message: { en: WORDS, bn: "x" } });
  const f = { id: "t", status: "failed", progress: [{ stage: "queued", ok: true, at: min(400) }, same(300), { stage: "queued", ok: true, at: min(200) }, same(100)] };
  const p = planDoctor([f], { t: { attempts: 1 } }, T0);
  assert.equal(p.retry.length, 0);
  assert.deepEqual(p.giveUp.map((g) => [g.id, g.same, g.stage, g.reason]), [["t", true, "words", "The scenes end at 386.69, the recording at 376.87."]]);
  // A different failure, a quota failure, or no retry yet: still retried.
  const other = { ...f, progress: [...f.progress.slice(0, 1), { ...same(300), message: { en: "Stopped at \"words\": ! another thing", bn: "x" } }, ...f.progress.slice(2)] };
  assert.equal(planDoctor([other], { t: { attempts: 1 } }, T0).retry.length, 1);
  assert.equal(planDoctor([f], { t: { attempts: 0 } }, T0).retry.length, 1, "the first retry is always tried");
  const q = (/** @type {number} */ ago) => ({ stage: "words", ok: false, at: min(ago), message: { en: "Gemini quota 429", bn: "x" } });
  assert.equal(planDoctor([{ id: "t", status: "failed", progress: [{ stage: "queued", ok: true, at: min(400) }, q(300), q(100)] }], { t: { attempts: 1 } }, T0).retry.length, 1, "quota is transient, not deterministic");
});

test("end to end: the early give-up leaves the stage and the cause on the film in en + bn", async () => {
  const b = bucket();
  const id = "bbbbbbbb-0000-0000-0000-000000000001";
  const ent = (/** @type {string} */ stage, /** @type {boolean} */ ok, /** @type {number} */ ago) => ({ at: new Date(T0 - ago * 60_000).toISOString(), stage, ok, message: { en: ok ? stage : WORDS, bn: "ব্যর্থ" } });
  b.f.set(`voice/${id}/voice.json`, rec(id, [ent("queued", true, 400), ent("words", false, 300), ent("queued", true, 200), ent("words", false, 100)]));
  b.f.set("voice-doctor/state.json", JSON.stringify({ [id]: { attempts: 1, lastAt: new Date(T0 - 200 * 60_000).toISOString() } }));
  const env = { FILMS: b, STUDIO_TOKEN: "t", GITHUB_TOKEN: "g", GITHUB_REPO: "o/r", SITE_URL: "https://x.test" };
  const out = await runFilmDoctor(env, { now: () => T0, fetch: async () => new Response(null, { status: 204 }) });
  assert.deepEqual([out.retried, out.gaveUp], [[], [id]]);
  const last = JSON.parse(/** @type {string} */ (b.f.get(`voice/${id}/voice.json`))).progress.at(-1);
  assert.equal(last.stage, "doctor");
  assert.match(last.message.en, /same way at "words"/); assert.match(last.message.en, /scenes end at 386\.69/); assert.match(last.message.bn, /ফিল্ম ডাক্তার/);
});

test("a failed re-make of a film already delivered (a draft or a released film) is not made again as a whole new film", () => {
  // 19-20 Dec: a566fb73 and aa3a82ed each ran 3 times: draft -> the frame judge's re-make failed at the join -> a whole new run.
  const remake = { ...failed("remade", 120), film: { bytes: 1, seconds: 1380 } };
  const p = planDoctor([remake, failed("first", 120)], {}, T0);
  assert.deepEqual(p.retry.map((r) => r.id), ["first"]);
  assert.ok(p.skipped.some((s) => s.id === "remade" && /delivered film stays/.test(s.why)));
});

test("a self-test film is never started again by the doctor (it has no recording)", () => {
  const plan = planDoctor([{ id: "a", status: "failed", selftest: true, progress: [{ stage: "render", ok: false }] }], {}, Date.parse("2026-12-28T18:00:00Z"));
  assert.equal(plan.retry.length, 0);
  assert.equal(plan.skipped[0].id, "a");
});
