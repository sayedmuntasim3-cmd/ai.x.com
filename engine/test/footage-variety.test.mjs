import assert from "node:assert/strict";
import { test } from "node:test";
import { REPEAT_RULE, enforceVariety, footageUse, heldFrom, poolFromCandidates, repeatsWithin, sameFootage, footageReturns } from "../src/footage-variety.mjs";
import { buildTimeline } from "../src/timeline.mjs";
import { logoSource } from "../src/logo-source.mjs";

const FPS = 30;
/** A picture shot of `seconds` at `start`. */
const seg = (id, url, start, seconds = 4, extra = {}) => ({ id, scene: id.split("-")[0], shot: 1, start, end: start + seconds, frames: seconds * FPS, type: "clip", url, sourcePageUrl: null, licence: null, motion: "none", text: "", sourceIn: 0, ...extra });
const video = (u) => ({ mediaUrl: u, kind: "video", durationSeconds: 30, title: u });
const still = (u) => ({ mediaUrl: u, kind: "image", title: u });
const run = (segs, o = {}) => enforceVariety(segs, { fps: FPS, ...o });

test("the repeat rule is one set of numbers, and the critic reads the same ones", async () => {
  assert.deepEqual({ ...REPEAT_RULE }, { limit: 3, windowSeconds: 600, floorSeconds: 60, windowMax: 3 });
  const { STANDARD } = await import("../../render/critic.mjs");
  assert.equal(STANDARD.repeatLimit, REPEAT_RULE.limit);
  assert.equal(STANDARD.repeatWindow, REPEAT_RULE.windowSeconds);
  assert.equal(STANDARD.repeatWindowMax, REPEAT_RULE.windowMax);
});

test("footageUse counts what the critic counts: most uses, distinct, returns in the window, back to back", () => {
  const u = footageUse([seg("SC1-1", "a", 0), seg("SC2-1", "a", 4), seg("SC3-1", "b", 8), seg("SC4-1", "a", 12)]);
  assert.equal(u.maxUses, 3);
  assert.equal(u.distinct, 2);
  assert.equal(u.returnsInWindow, 2);
  assert.equal(u.backToBack, 1);
});

test("rule 1: a clip is used at most 3 times; the fourth shot gets the picture its own list kept", () => {
  const segs = ["a", "b", "c", "d"].map((_, i) => seg(`SC${i + 1}-1`, i % 2 ? "x" : "y", i * 4)).concat([seg("SC5-1", "x", 16), seg("SC6-1", "y", 20), seg("SC7-1", "x", 24), seg("SC8-1", "y", 28)]);
  const byShot = new Map([["SC8-1", [video("own-8")]], ["SC7-1", [video("own-7")]]]);
  const r = run(segs, { byShot, rule: { ...REPEAT_RULE, windowSeconds: 0 } });
  assert.ok(footageUse(r.video).maxUses <= 4);
  assert.equal(r.video[6].url, "own-7", "the fourth use of x came from the shot's own list");
  assert.equal(r.video[7].url, "own-8");
  assert.equal(r.report.replaced.own, 2);
});

test("rule 2: never back to back; the second of two touching shots is changed", () => {
  const r = run([seg("SC1-1", "a", 0), seg("SC2-1", "a", 4)], { byShot: new Map([["SC2-1", [video("b")]]]) });
  assert.deepEqual(r.video.map((v) => v.url), ["a", "b"]);
  assert.equal(footageUse(r.video).backToBack, 0);
});

test("rule 3: not again inside the critic's window; a return after the window is allowed", () => {
  const near = run([seg("SC1-1", "a", 0), seg("SC2-1", "z", 4), seg("SC3-1", "a", 300)], { pool: [video("b")] });
  assert.equal(near.video[2].url, "b", "300 s later is inside the 600 s window");
  const far = run([seg("SC1-1", "a", 0), seg("SC2-1", "z", 4), seg("SC3-1", "a", 700)], { pool: [video("b")] });
  assert.equal(far.video[2].url, "a", "700 s later is outside it");
});

test("beats of one shot are one shot: the same clip may run through its own beats", () => {
  const r = run([seg("SC1-1", "a", 0, 4, { beat: 1, beats: 2 }), seg("SC1-1.2", "a", 4, 4, { beat: 2, beats: 2 })]);
  assert.deepEqual(r.video.map((v) => v.url), ["a", "a"]);
  assert.equal(r.report.changes.length, 0);
});

test("fill order: own list, then another part of a long clip, the chapter's moving clip, then a still with motion, then a graphic, then other chapter pictures", () => {
  const base = () => [seg("SC1-1", "a", 0, 4), seg("SC2-1", "z", 4, 4), seg("SC3-1", "a", 8, 4)];
  // 1. own
  assert.equal(run(base(), { byShot: new Map([["SC3-1", [video("own")]]]), pool: [still("s")] }).report.changes[0].how, "own");
  // 2. a different part of the same 30 s clip (a small budget, and only when the clip merely returned inside the window)
  const part = run(base(), { durations: new Map([["a", 30]]), pool: [still("s")] });
  assert.equal(part.report.changes[0].how, "part");
  assert.equal(part.video[2].url, "a");
  assert.ok(part.video[2].sourceIn >= 7, "the second use starts after the first one's seconds, with a gap");
  // 3. T2: the chapter's moving clip comes before a still; a still only when no footage is free, and it moves
  const st = run(base(), { pool: [video("v"), still("s")] });
  assert.equal(st.video[2].url, "v", "a moving clip beats an archive still");
  assert.equal(st.report.changes[0].how, "moving");
  const stillOnly = run(base(), { pool: [still("s")] });
  assert.equal(stillOnly.video[2].url, "s");
  assert.equal(stillOnly.video[2].still, true);
  assert.ok(stillOnly.video[2].move && stillOnly.video[2].move.kind !== "hold", "a stand-in still always moves");
  // 4. a graphic only where the line supports it (and only when no real footage of the chapter is free)
  const g = run(base(), { pool: [], fillGraphic: () => ({ template: "mechanism", data: { x: 1 } }) });
  assert.equal(g.video[2].type, "card");
  assert.equal(g.video[2].graphic.template, "mechanism");
  const noG = run(base(), { pool: [], fillGraphic: () => null });
  assert.deepEqual(noG.report.unresolved, [], "no graphic and nothing else free: the picture comes back from another framing (F1 floor), never the same frame");
  const noG2 = run(base(), { pool: [video("v")], fillGraphic: () => null });
  assert.equal(noG2.video[2].url, "v", "no supported graphic: another picture of the chapter");
  assert.equal(noG2.report.changes[0].how, "moving");
  assert.equal(noG.video[2].url, "a");
});

test("a moving clip shorter than the shot is never used (it would loop)", () => {
  const r = run([seg("SC1-1", "a", 0, 6), seg("SC2-1", "z", 6, 6), seg("SC3-1", "a", 12, 6)], { pool: [{ mediaUrl: "short", kind: "video", durationSeconds: 3 }, video("long")] });
  assert.equal(r.video[2].url, "long");
});

test("the graphic share is capped, and a designed shot is never turned into a card", () => {
  const segs = [seg("SC1-1", "a", 0), seg("SC2-1", "z", 4)];
  for (let i = 3; i <= 12; i += 1) segs.push(seg(`SC${i}-1`, i % 2 ? "a" : "z", i * 4));
  const r = run(segs, { fillGraphic: () => ({ template: "callout", data: {} }) });
  assert.ok(r.report.replaced.graphic <= Math.floor(12 * 0.25));
  const d = run([seg("SC1-1", "a", 0), seg("SC2-1", "a", 4, 4, { counter: true })], { fillGraphic: () => ({ template: "callout", data: {} }) });
  assert.equal(d.video[1].type, "clip");
});

test("when the film truly has few pictures the uses are spread, one picture never carries it", () => {
  const segs = [];
  for (let i = 0; i < 20; i += 1) segs.push(seg(`SC${i + 1}-1`, i % 2 ? "a" : "b", i * 4));
  segs.push(...[20, 21, 22, 23].map((i) => seg(`SC${i + 1}-1`, "a", i * 4 + (i % 2) * 0)));
  const r = run(segs, { pool: [video("c"), video("d"), still("e")] });
  const u = footageUse(r.video);
  assert.ok(u.maxUses <= 6, `no picture carries the film (most used ${u.maxUses})`);
  assert.equal(u.backToBack, 0);
  assert.equal(u.distinct, 5);
});

test("F1: no picture twice within 60 s — a 30-shot fixture goes from 15 returns to 0", () => {
  // 30 shots of 4 s (120 s), 6 pictures picked by the picture step and 9 more the chapter kept: 15 distinct for 30 shots.
  const segs = Array.from({ length: 30 }, (_, i) => seg(`SC${i + 1}-1`, `p${i % 6}`, i * 4));
  const pool = Array.from({ length: 9 }, (_, i) => video(`q${i + 1}`));
  // floorSeconds: 0 is exactly what the builder did before F1 (the long window was relaxed to nothing).
  const before = run(segs, { pool, rule: { ...REPEAT_RULE, floorSeconds: 0 } });
  const after = run(segs, { pool });
  assert.equal(repeatsWithin(segs), 24, "the picture plan itself shows 6 pictures again and again");
  assert.equal(repeatsWithin(before.video), 15, "what the builder allowed before F1");
  assert.equal(repeatsWithin(after.video), 0, "nothing comes back inside 60 s when the film has enough pictures");
  assert.equal(after.report.windowRepeats.before, 24);
  assert.equal(after.report.windowRepeats.after, 0);
  assert.equal(after.report.windowRepeats.seconds, 60);
  assert.equal(after.report.unresolved.length, 0);
  // The long window may still be relaxed, but only for a picture that has been off screen for 60 s.
  for (const v of after.video) {
    const earlier = after.video.filter((x) => x.url === v.url && Number(x.start) < Number(v.start));
    for (const x of earlier) assert.ok(Number(v.start) - Number(x.start) >= 60, `${v.url} returns ${Number(v.start) - Number(x.start)} s after ${x.start} s`);
  }
});

test("F1: when a picture must come back, it comes back from another framing, never the same frames", () => {
  // Two 60 s clips carry 10 shots: the rule allows 3 uses each, so two shots per clip must return inside 60 s.
  const segs = Array.from({ length: 10 }, (_, i) => seg(`SC${i + 1}-1`, i % 2 ? "b" : "a", i * 4, 4));
  const durations = new Map([["a", 60], ["b", 60]]);
  const before = run(segs, { durations, rule: { ...REPEAT_RULE, floorSeconds: 0 } });
  const after = run(segs, { durations });
  assert.equal(after.report.replaced.reframe >= 4, true, `reframed ${after.report.replaced.reframe} returning shots`);
  assert.ok(before.report.replaced.reframe === 0);
  // Every showing of a clip starts at its own window: no two uses share the same frames.
  /** @type {Map<string, [number, number][]>} */
  const windows = new Map();
  for (const v of after.video) {
    const at = Number(v.sourceIn ?? 0);
    const made = windows.get(v.url) ?? [];
    assert.equal(made.some(([a, b]) => at < b && at + 4 > a), false, `${v.url} at ${v.start} s repeats frames ${at}-${at + 4}`);
    made.push([at, at + 4]);
    windows.set(v.url, made);
  }
  assert.equal(repeatsWithin(after.video), 8, "with two clips and ten shots the repeats cannot be zero; they are reframed, and the number stays honest");
});

test("heldFrom: the pick the rule allows beats the nearest; then the least used; then the nearest", () => {
  const strong = [{ id: "near", start: 10 }, { id: "far", start: 500 }, { id: "mid", start: 200 }];
  const uses = { near: 3, far: 1, mid: 1 };
  const got = heldFrom(strong, 11, { uses: (id) => uses[id], blocked: (id) => id === "mid" });
  assert.equal(got?.id, "far", "near is at its limit, mid is inside its window");
  assert.equal(heldFrom(strong, 11, { uses: () => 0, blocked: () => false })?.id, "near");
});

test("the candidate list becomes a per-shot list and a chapter pool, without broadcaster footage", () => {
  const cand = { shots: [{ id: "SC1-1", ranked: [{ id: "a", pick: { mediaUrl: "u/a", title: "Hyatt lobby" } }, { id: "b", pick: { mediaUrl: "u/b", title: "CNN report on the collapse" } }] }, { id: "SC2-1", ranked: [{ id: "a", pick: { mediaUrl: "u/a", title: "Hyatt lobby" } }] }] };
  const { byShot, pool } = poolFromCandidates(cand, (p) => Boolean(logoSource(p)));
  assert.deepEqual(byShot.get("SC1-1")?.map((p) => p.mediaUrl), ["u/a"]);
  assert.deepEqual(pool.map((p) => p.mediaUrl), ["u/a"]);
  assert.equal(logoSource({ title: "Evening News 1981" }) !== "", true);
});

test("buildTimeline keeps the rule: a film whose every shot picked one clip comes out varied", () => {
  const line = (n, t) => `**SC000${n}** | 0:00:${String(t).padStart(2, "0")}-0:00:${String(t + 6).padStart(2, "0")} | C1 | b | E | C01 | NARR: Line number ${n} of the story. | W 6/6 | ANCHOR: x | SHOTS: (1) R3 site | MOTION: hold | LOOK: L`;
  const md = [1, 2, 3, 4, 5, 6].map((n) => line(n, (n - 1) * 6)).join("\n");
  const pick = (id, url) => ({ id, source: "pexels", kind: "video", mediaUrl: url, previewUrl: null, sourcePageUrl: "https://p", creator: null, durationSeconds: 30, width: 1920, height: 1080, licence: { licenseId: "PEXELS", name: "Pexels License", licenseUrl: null, attributionRequired: false, creator: null, sourcePageUrl: "https://p" } });
  const media = { chapter: "C1", providers: [], repeatWindowSeconds: 600, stats: { shots: 6, found: 6, missing: 0, noQuery: 0 }, shots: [1, 2, 3, 4, 5, 6].map((n) => ({ scene: `SC000${n}`, shot: 1, id: `SC000${n}-1`, start: (n - 1) * 6, end: n * 6, rung: "R3", description: "", queries: [], status: "found", query: "x", alternates: [], trace: [], pick: pick("one", "https://v/one.mp4") })) };
  const candidates = { shots: [1, 2, 3, 4, 5, 6].map((n) => ({ id: `SC000${n}-1`, ranked: [2, 3, 4, 5, 6, 7].map((k) => ({ id: `v${k}`, pick: pick(`v${k}`, `https://v/${k}.mp4`) })) })) };
  const before = buildTimeline({ chapters: [{ id: "C1", markdown: md, media: /** @type {any} */ (media) }], variety: false, pacing: false });
  assert.equal(footageUse(before.video).maxUses >= 6, true, "without the rule every shot shows the one clip");
  const t = buildTimeline({ chapters: [{ id: "C1", markdown: md, media: /** @type {any} */ (media), candidates }], pacing: false });
  const u = footageUse(t.video);
  assert.ok(u.maxUses <= REPEAT_RULE.limit, `most used ${u.maxUses}`);
  assert.equal(u.backToBack, 0);
  assert.equal(u.returnsInWindow, 0, "six distinct pictures were on offer, so none had to come back");
  assert.ok(t.notes.some((n) => n.startsWith("variety:")));
  assert.ok(t.variety && t.variety.after.maxUses <= REPEAT_RULE.limit);
});

// --- selection time: no broadcaster footage, and a held shot does not always take the nearest clip ---
import { chapterMedia, createUseHistory } from "../src/film-media.mjs";
import { namedQueries } from "../src/picture-ladder.mjs";

const row = (id, from, to, q) => `**${id}** | 0:00:${String(from).padStart(2, "0")}-0:00:${String(to).padStart(2, "0")} | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R3 ${q} | SRC: Pixabay · Q1 "${q}" | LOOK: L`;
const item = (id, title, url) => ({ id, source: "pexels", mediaType: "video", title, previewUrl: null, mediaUrl: url, sourcePageUrl: "https://www.pexels.com/video/1/", creator: "Ana", license: "Pexels License", licenseUrl: null, durationSeconds: 8, width: 1920, height: 1080, attributionRequired: false });
const providerOf = (/** @type {(q: string) => any[]} */ f) => ({ id: "pexels", layer: 2, kinds: ["video"], cacheTtlSeconds: 0, rate: { capacity: 100, windowSeconds: 60 }, async search(/** @type {string} */ q) { return f(q); } });

test("a record that names a broadcaster is refused at selection, the plain one is taken", async () => {
  const p = providerOf(() => [item("pexels:video:1", "CNN news report bridge collapse", "https://v/cnn.mp4"), item("pexels:video:2", "Bridge collapse in the wind", "https://v/plain.mp4")]);
  const r = await chapterMedia({ chapter: "C1", markdown: row("SC0001", 0, 8, "bridge collapse"), providers: [p], history: createUseHistory() });
  assert.equal(r.shots[0].pick?.mediaUrl, "https://v/plain.mp4");
});

test("shots with nothing of their own are held on different strong clips, not all on the nearest", async () => {
  const strongOnly = providerOf((q) => (/^alpha|^beta|^gamma/.test(q) ? [item(`pexels:video:${q}`, `${q} footage`, `https://v/${q}.mp4`)] : []));
  const md = [row("SC0001", 0, 8, "alpha bridge"), row("SC0002", 8, 16, "beta bridge"), row("SC0003", 16, 24, "gamma bridge"), row("SC0004", 24, 32, "zzz one"), row("SC0005", 32, 40, "zzz two"), row("SC0006", 40, 48, "zzz three")].join("\n");
  const r = await chapterMedia({ chapter: "C1", markdown: md, providers: [strongOnly], history: createUseHistory(), holdWeak: true });
  const held = r.shots.filter((s) => s.reused);
  assert.equal(held.length, 3);
  assert.equal(new Set(held.map((s) => s.pick?.id)).size, 3, "three held shots, three different clips");
});

test("a sentence's own multi-word names are also searched without the film's subject in front", () => {
  const q = namedQueries({ sentence: "In 1981 the Hyatt Regency walkways fell in Kansas City.", subject: "Tacoma Narrows Bridge", queries: [] });
  assert.ok(q.queries.includes("Kansas City 1981") || q.queries.includes("Kansas City"), q.queries.join(" | "));
  assert.ok(q.queries.some((x) => /Hyatt Regency/.test(x) && !/Tacoma/.test(x)), q.queries.join(" | "));
});

test("box 8: footageUse measures moving, still, graphic seconds, the median clip and the cuts a minute exactly", async () => {
  const { clipsLine, footageUse } = await import("../src/footage-variety.mjs");
  // 60 s: three 6 s clips (moving 18 s), five 4 s stills (20 s), two 5 s graphics (10 s), a 12 s card.
  const seg = (/** @type {number} */ start, /** @type {number} */ len, /** @type {any} */ extra) => ({ id: `s${start}`, start, end: start + len, ...extra });
  const video = [
    seg(0, 6, { type: "clip", url: "a" }), seg(6, 4, { type: "clip", url: "p1", still: true }), seg(10, 6, { type: "clip", url: "b" }),
    seg(16, 4, { type: "clip", url: "p2", still: true }), seg(20, 5, { type: "card", graphic: { template: "geomap" } }), seg(25, 4, { type: "clip", url: "p3", still: true }),
    seg(29, 6, { type: "clip", url: "c" }), seg(35, 4, { type: "clip", url: "p4", still: true }), seg(39, 5, { type: "card", counter: true }),
    seg(44, 4, { type: "clip", url: "p5", still: true }), seg(48, 12, { type: "card" }),
  ];
  const u = footageUse(video);
  assert.equal(u.movingSeconds, 18);
  assert.equal(u.stillSeconds, 20);
  assert.equal(u.graphicSeconds, 10);
  assert.equal(u.cardSeconds, 12);
  assert.equal(u.movingShare, 47.4); // 18 of 38 picture seconds
  assert.equal(u.movingPct, 30);
  // T2: the owner's number is a share of SHOTS (3 clips of 8 picture shots), and it travels with the seconds.
  assert.equal(u.movingShots, 3);
  assert.equal(u.stillShots, 5);
  assert.equal(u.movingShotShare, 37.5);
  assert.equal(u.medianClipSeconds, 6);
  assert.equal(u.cutsPerMinute, 11);
  assert.equal(clipsLine(u), "clips: moving 30% still 33.3% graphic 36.7% of picture seconds (37.5% of 8 picture shots are moving footage), median clip 6 s, 11 picture changes/min");
  assert.equal(footageUse([]).movingShare, null);
});

test("T2: a moving clip the chapter found is taken before an archive still", () => {
  // Shot 2 cannot keep its own clip (back to back). A still the shot asked for itself is the better match and stays;
  // with none of its own, the chapter's moving clip beats the chapter's still: a still only stands in for footage.
  const segs = [seg("SC1-1", "x", 0), seg("SC2-1", "x", 4)];
  const pool = [video("chapter-clip"), still("chapter-still")];
  const own = run(segs, { byShot: new Map([["SC2-1", [still("own-still")]]]), pool });
  assert.equal(own.video[1].url, "own-still", "the still the shot asked for is the better match");
  const r = run(segs, { pool });
  assert.equal(r.video[1].url, "chapter-clip");
  assert.equal(r.video[1].still, undefined, "it is real footage, so it is not a still");
  assert.equal(r.report.replaced.moving, 1);
  assert.equal(r.report.replaced.still, 0);
  assert.equal(footageUse(r.video).movingShots, 2);
});

test("T2: a still that stays moves; a frame the script locked still is left alone", () => {
  const segs = [seg("SC1-1", "photo", 0, 5, { still: true }), seg("SC2-1", "locked", 5, 5, { still: true, move: { kind: "hold", amount: 0, dir: 1, ease: "linear", why: "the script asks for static", locked: true } })];
  const r = run(segs);
  assert.equal(r.report.stillMotion, 1);
  assert.notEqual(r.video[0].move?.kind, "hold");
  assert.ok(Number(r.video[0].move?.amount) > 0, "a still left frozen is a bug (motion.mjs fills its move)");
  assert.equal(r.video[1].move.kind, "hold");
  assert.equal(r.video[1].move.locked, true);
  const breath = footageUse(r.video);
  assert.equal(breath.stillShots, 2);
});

test("heldStrong returns the strong pick itself, not heldFrom's wrapper (rerank crashed on 'reading pick' of the wrapper's .s)", async () => {
  const { heldStrong } = await import("../src/footage-variety.mjs");
  const strong = [{ s: { id: "S1", start: 10, pick: { id: "p1" } }, pick: { c: { id: "p1" } } }, { s: { id: "S2", start: 40, pick: { id: "p2" } }, pick: { c: { id: "p2" } } }];
  const near = heldStrong(strong, 12, { uses: () => 0, blocked: () => false });
  assert.equal(near?.s.id, "S1");
  assert.equal(near?.s.pick.id, "p1", "near.s.pick is readable");
  assert.equal(heldStrong([], 12, { uses: () => 0, blocked: () => false }), undefined);
});

test("W8: a same-look run is measured on the picture on screen, not on the plan's TYPE", async () => {
  const { sameLookRuns, shotLook } = await import("../src/footage-variety.mjs");
  // The pr144 shape: the plan typed every shot live-video, but four of them are stills and two moving footage.
  const planned = [
    seg("S1-1", "a.jpg", 0, 3, { still: true, shotType: "live-video" }),
    seg("S1-2", "b.webm", 3, 3, { shotType: "live-video" }),
    seg("S2-1", "c.jpg", 6, 3, { still: true, shotType: "live-video" }),
    seg("S2-2", "d.webm", 9, 3, { shotType: "live-video" }),
    seg("S3-1", "e.jpg", 12, 3, { still: true, shotType: "live-video" }),
    seg("S3-2", "f.jpg", 15, 3, { still: true, shotType: "live-video" }),
  ];
  const r = sameLookRuns(planned, { limit: 1 });
  assert.equal(r.longest, 2, "still, moving, still, moving, still, still: the longest look on screen is the last two stills");
  assert.equal(r.look, "still · house");
  assert.deepEqual(r.over, ["S3-2"]);
  // Three stills in a row, the same grade: one look. A sepia picture between them is another look.
  const flat = [seg("A", "a.jpg", 0, 3, { still: true }), seg("B", "b.jpg", 3, 3, { still: true }), seg("C", "c.jpg", 6, 3, { still: true })];
  assert.equal(sameLookRuns(flat).longest, 3);
  assert.equal(sameLookRuns([flat[0], seg("Old", "o.jpg", 3, 3, { still: true, year: 1929 }), flat[2]]).longest, 1);
  // The renderer's own grade decision can be passed in.
  assert.equal(shotLook(flat[0], { gradeOf: () => "faded" }), "still · faded");
  // A designed card is its template; a picture with kinetic words over it is still a picture; black breaks a run.
  assert.equal(shotLook({ type: "card", text: "1929", shotType: "kinetic-type" }), "graphic · kinetic-type");
  assert.equal(shotLook(seg("K", "k.jpg", 0, 3, { still: true, kinetic: true })), "still · house");
  assert.equal(shotLook({ type: "black" }), null);
  assert.equal(sameLookRuns([flat[0], { id: "dip", type: "black" }, flat[1]]).longest, 1);
  // The parts of one held picture neither count nor break a run; a shot that says nothing breaks it.
  assert.equal(sameLookRuns([flat[0], { ...flat[0], id: "A.2", contiguous: true }, flat[1]]).longest, 2);
  assert.equal(sameLookRuns([flat[0], { id: "?", start: 3, end: 6 }, flat[1]]).longest, 1);
  // A shot that carries only the plan's TYPE (no picture yet) is measured on that TYPE.
  assert.equal(sameLookRuns([{ shotType: "document" }, { shotType: "document" }]).longest, 2);
});

test("two separate windows of one long clip are different footage; a still, an overlap or a near window is the same", () => {
  const clip = (/** @type {string} */ id, /** @type {number} */ start, /** @type {number} */ sourceIn, extra = {}) => ({ id, type: "clip", url: "https://cdn.pixabay.com/video/x.mp4?utm=1", start, end: start + 4, sourceIn, ...extra });
  assert.equal(sameFootage(clip("SC1-1", 0, 0), clip("SC9-1", 200, 10)), false, "0-4 s and 10-14 s of a 30 s clip");
  assert.equal(sameFootage(clip("SC1-1", 0, 0), clip("SC9-1", 200, 5)), true, "1 s apart: the same take to a viewer");
  assert.equal(sameFootage(clip("SC1-1", 0, 0), clip("SC9-1", 200, 2)), true, "overlapping");
  assert.equal(sameFootage(clip("SC1-1", 0, 0, { still: true }), clip("SC9-1", 200, 10, { still: true })), true, "a still is one picture");
  assert.equal(sameFootage(clip("SC1-1", 0, 0), { ...clip("SC9-1", 200, 10), url: "https://cdn.pixabay.com/video/y.mp4" }), false);
  const video = [clip("SC1-1", 0, 0), clip("SC5-1", 100, 10), clip("SC9-1", 200, 1), clip("SC9-1.2", 204, 20)];
  assert.deepEqual(footageReturns(video).shots, ["SC9-1"], "only the overlap returns (1-5 s against 0-4 s); 20-24 s is fresh");
  assert.deepEqual(footageReturns([clip("SC2-1", 0, 0, { still: true }), clip("SC2-1.2", 4, 0, { still: true })]).shots, [], "a beat of one shot is one take");
});

test("repeatsWithin: a held picture (contiguous, the shot beside it shows the same file) is that shot going on, not a return", () => {
  const u = "https://x/a.jpg";
  const held = [{ start: 0, url: u }, { start: 4, url: u, contiguous: true }, { start: 8, url: "https://x/b.jpg" }];
  assert.equal(repeatsWithin(held), 0);
  // a hold before its donor (a card that takes the picture after it) is the same
  assert.equal(repeatsWithin([{ start: 0, url: u, contiguous: true }, { start: 4, url: u }]), 0);
  // a real return inside the floor still counts
  assert.equal(repeatsWithin([...held, { start: 30, url: u }]), 1);
});

test("actual 705 opening: contiguous moving source windows crossing a scene are one take, not a static replacement",()=>{
  const url="https://example.invalid/map-reveal.mp4";
  const shots=[seg("SC0001-2",url,2.55,2.7,{sourceIn:0,illustration:true}),seg("SC0002-1",url,5.25,2.85,{sourceIn:2.7,illustration:true})];
  const r=run(shots,{pool:[still("unrelated-static.jpg")]});
  assert.equal(r.video[1].url,url);
  assert.equal(r.video[1].sourceIn,2.7);
  assert.equal(r.video[1].contiguous,true);
  assert.equal(footageUse(r.video).maxUses,1);
  assert.equal(footageReturns(r.video).count,0);
  const restart=run([shots[0],{...shots[1],sourceIn:0}],{pool:[still("replacement.jpg")]});
  assert.notEqual(restart.video[1].url,url,"a restart is not continuity");
  const gap=run([shots[0],{...shots[1],start:6,end:8.85}],{pool:[still("replacement.jpg")]});
  assert.notEqual(gap.video[1].url,url,"a timeline gap is not continuity");
});
