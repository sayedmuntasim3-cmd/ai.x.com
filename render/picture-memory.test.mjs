import test from "node:test";
import assert from "node:assert/strict";
import { GOOD_BEAT_BONUS, GOOD_BONUS, emptyMemory, findingsToPictures, goodBonus, isKnownBad, isKnownGood, mergeMemory, normalizeMemory, pictureKey, refuseKnownBad, remember, topicSlug } from "./picture-memory.mjs";

test("topic slug and picture key ignore noise", () => {
  assert.equal(topicSlug("Deepwater Horizon (2010)!"), "deepwater-horizon-2010");
  assert.equal(pictureKey("https://x/a.jpg?token=1#f"), "https://x/a.jpg");
  assert.equal(pictureKey("data:image/png;base64,AAA"), "");
});

test("a bad verdict refuses the url before download; a good one never does", () => {
  const mem = emptyMemory("t");
  remember(mem, { url: "https://x/flag.jpg?a=1", yes: false, reason: "flag" });
  remember(mem, { url: "https://x/rig.jpg", yes: true, beat: "the rig burned for two days" });
  assert.equal(isKnownBad(mem, "https://x/flag.jpg?other=2"), true);
  assert.equal(isKnownGood(mem, "https://x/rig.jpg"), true);
  const { kept, refused } = refuseKnownBad(mem, [{ previewUrl: "https://x/flag.jpg" }, { previewUrl: "https://x/rig.jpg" }, { previewUrl: "https://x/new.jpg" }]);
  assert.equal(refused, 1);
  assert.equal(kept.length, 2);
});

test("a critic finding makes a picture bad unless the eyes verified it twice", () => {
  const mem = emptyMemory("t");
  remember(mem, { url: "https://x/a.jpg", yes: true });
  remember(mem, { url: "https://x/a.jpg", finding: "critic.pictureOutOfPlace: shows another place" });
  assert.equal(isKnownBad(mem, "https://x/a.jpg"), true);
  remember(mem, { url: "https://x/a.jpg", yes: true });
  assert.equal(isKnownBad(mem, "https://x/a.jpg"), false);
  assert.equal(isKnownGood(mem, "https://x/a.jpg"), false, "a finding stops it being preferred");
});

test("known-good gets a small bonus, more for matching beat words, nothing for unknowns", () => {
  const mem = emptyMemory("t");
  remember(mem, { url: "https://x/rig.jpg", yes: true, beat: "the platform exploded at night" });
  assert.equal(goodBonus(mem, { previewUrl: "https://x/rig.jpg" }, "an explosion on the platform"), GOOD_BONUS + GOOD_BEAT_BONUS);
  assert.equal(goodBonus(mem, { previewUrl: "https://x/rig.jpg" }, "the inquiry findings"), GOOD_BONUS);
  assert.equal(goodBonus(mem, { previewUrl: "https://x/none.jpg" }, "x"), 0);
});

test("memory loads from anything and merges without counts going down", () => {
  assert.deepEqual(normalizeMemory("nonsense", "t").pictures, {});
  const a = emptyMemory("t"); remember(a, { url: "https://x/a.jpg", yes: false });
  const b = emptyMemory("t"); remember(b, { url: "https://x/a.jpg", yes: false }); remember(b, { url: "https://x/b.jpg", yes: true });
  const m = mergeMemory(a, b);
  assert.equal(m.pictures["https://x/a.jpg"].no, 1);
  assert.equal(Object.keys(m.pictures).length, 2);
});

test("findings are turned into the pictures that were on the shots", () => {
  const media = { shots: [{ id: "S1", sentence: "the fire", pick: { previewUrl: "https://x/a.jpg" } }, { id: "S2", pick: { previewUrl: "https://x/b.jpg" } }] };
  const out = findingsToPictures(media, [{ findings: [{ shot: "S1", code: "x", severity: "block", reason: "blurred" }, { shot: "S2", severity: "warn", reason: "minor" }, { shot: "S9", severity: "block" }] }]);
  assert.equal(out.length, 1);
  assert.equal(out[0].url, "https://x/a.jpg");
  assert.equal(out[0].beat, "the fire");
});

test("known-bad: the small model's identity doubt alone never refuses a picture; a hard finding or remote no still does", async () => {
  const { emptyMemory, remember, isKnownBad } = await import("./picture-memory.mjs");
  const mem = emptyMemory("hyatt");
  remember(mem, { url: "https://x/fig5.jpg", yes: false, reason: "does not show the subject; it shows a steel beam" });
  remember(mem, { url: "https://x/fig5.jpg", yes: false, reason: "does not show the subject; it shows a drawing" });
  assert.equal(isKnownBad(mem, "https://x/fig5.jpg"), false);
  remember(mem, { url: "https://x/flag.jpg", yes: false, reason: "shows a flag (flag)" });
  assert.equal(isKnownBad(mem, "https://x/flag.jpg"), true);
  remember(mem, { url: "https://x/r.jpg", yes: false, reason: "remote second opinion: no" });
  assert.equal(isKnownBad(mem, "https://x/r.jpg"), true);
});

test("T7: a fault seen in film 1 is refused in film 2 (reappearing faults: 1 -> 0)", async () => {
  const { faultsOfFilm, refuseKnownBad, emptyMemory, remember } = await import("./picture-memory.mjs");
  const film1 = [
    { start: 0, end: 4, url: "https://p/black.jpg" }, { start: 4, end: 8, url: "https://p/ok.jpg" },
    ...Array.from({ length: 6 }, (_, i) => ({ start: 10 + i * 4, end: 14 + i * 4, url: "https://p/clip.mp4" })),
    { start: 40, end: 44, url: "https://p/thrice.jpg" }, { start: 50, end: 54, url: "https://p/thrice.jpg" }, { start: 60, end: 64, url: "https://p/thrice.jpg" },
  ];
  const faults = faultsOfFilm(film1, { master: { black: [{ start: 1, end: 2 }] } });
  assert.deepEqual(faults.map((f) => f.url).sort(), ["https://p/black.jpg", "https://p/clip.mp4"], "a black stretch and a clip that carried 6 shots; three uses alone is only counted");
  const mem = emptyMemory("hyatt");
  for (const f of faults) remember(mem, { url: f.url, finding: f.finding, beat: f.beat });
  const pool = [...film1.map((v) => ({ previewUrl: v.url })), { previewUrl: "https://p/new.jpg" }];
  const film2 = refuseKnownBad(mem, pool).kept;
  const again = faults.filter((f) => film2.some((c) => c.previewUrl === f.url)).length;
  assert.equal(faults.length, 2, "film 1 had 2 faults");
  assert.equal(again, 0, "film 2 shows none of them again");
});

test("F3: every fault a film teaches is avoided in the next one (2-run fixture: 3 reappear before, 0 after)", async () => {
  const { emptyMemory, learnedFaults, rememberFaults, applyLessons, refuseKnownBad, faultsOfFilm, remember, soundTargetFor } = await import("./picture-memory.mjs");

  // --- film 1: a black stretch, a card where a picture was wanted, an off-topic picture, a sound score of 5
  const media1 = { shots: [
    { id: "S1", sentence: "the lobby fills with smoke", pick: { previewUrl: "https://p/black.jpg" } },
    { id: "S3", sentence: "the atrium falls into the street", pick: { previewUrl: "" } },
    { id: "S4", sentence: "a car crosses the bridge", pick: { previewUrl: "https://p/wrong.jpg" } },
  ] };
  const video1 = [
    { id: "S1-1", start: 0, end: 4, url: "https://p/black.jpg", type: "clip" },
    { id: "S2-1", start: 4, end: 8, url: "https://p/ok.jpg", type: "clip" },
    { id: "S3-1", start: 8, end: 12, type: "card", text: "the atrium falls" },
    { id: "S4-1", start: 12, end: 16, url: "https://p/wrong.jpg", type: "clip" },
  ];
  const report1 = {
    master: { black: [{ start: 1, end: 2 }] },
    critic: { findings: [{ shot: "S4", code: "critic.pictureOutOfPlace", severity: "block", reason: "shows another city" }] },
    judge: { checks: [{ id: "sound", earned: 5, value: -19.2 }], gaps: [{ id: "sound" }] },
  };
  const learned = learnedFaults({ video: video1, report: report1, media: media1 });
  assert.deepEqual(learned.pictures.map((p) => p.url).sort(), ["https://p/black.jpg", "https://p/wrong.jpg"], "the black-frame picture and the off-topic one");
  assert.deepEqual(learned.lessons.cards.map((c) => c.beat), ["the atrium falls into the street"], "the card learned the line it stood on");
  assert.equal(learned.lessons.sound.score, 5);

  // --- run 2: the same topic, the same pool plus one picture per learned fault
  const words = (/** @type {string} */ t) => new Set(String(t).toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const film2 = (/** @type {any} */ mem) => {
    const media2 = { shots: [
      { id: "T1", sentence: "the lobby fills with smoke", queries: ["lobby fills"] },
      { id: "T3", sentence: "the atrium falls into the street", queries: ["collapse"] },
      { id: "T4", sentence: "a car crosses the bridge", queries: ["a car crosses the bridge"] },
    ] };
    const applied = applyLessons(mem, media2);
    const pool = [
      { previewUrl: "https://p/black.jpg", words: "the lobby fills with smoke" },
      { previewUrl: "https://p/good-lobby.jpg", words: "the lobby fills with smoke" },
      { previewUrl: "https://p/wrong.jpg", words: "a car crosses the bridge" },
      { previewUrl: "https://p/right-bridge.jpg", words: "a car crosses the bridge" },
      { previewUrl: "https://p/new-atrium.jpg", words: "the atrium falls into the street" },
    ];
    const kept = refuseKnownBad(mem, pool).kept;
    const shots = media2.shots.map((s) => {
      const qs = s.queries.map((q) => String(q).toLowerCase());
      const found = kept.find((c) => [...words(c.words)].some((w) => qs.some((q) => q.split(/\s+/).includes(w))));
      return found ? { id: s.id, url: found.previewUrl } : { id: s.id, card: true };
    });
    const video = shots.map((s, i) => (s.card ? { id: s.id, start: i * 4, end: i * 4 + 4, type: "card", text: "a picture did not arrive" } : { id: s.id, start: i * 4, end: i * 4 + 4, url: s.url, type: "clip" }));
    // The mixer is a stand-in: it hits the learned target (-14 LUFS, no silence) when there is one, and repeats the old score without it.
    const sound = soundTargetFor(mem) ? 8 : 5;
    return { video, mustPicture: applied.mustPicture, sound, kept: kept.length };
  };
  /** Every fault of run 1 that run 2 shows again. */
  const reappear = (/** @type {any} */ run) => {
    const cards = run.video.filter((/** @type {any} */ v) => v.type === "card");
    const urls = new Set(run.video.map((/** @type {any} */ v) => v.url));
    return { card: cards.length, offTopic: urls.has("https://p/wrong.jpg") ? 1 : 0, sound: run.sound < 6 ? 1 : 0 };
  };

  // Before: T7's memory only (black stretches and over-used clips).
  const t7 = emptyMemory("hyatt");
  for (const f of faultsOfFilm(video1, report1)) remember(t7, { url: f.url, finding: f.finding, beat: f.beat });
  const before = reappear(film2(t7));
  // After: every fault learned, read first by the next film.
  const mem = rememberFaults(emptyMemory("hyatt"), learned);
  const after = reappear(film2(mem));
  const total = (/** @type {any} */ r) => r.card + r.offTopic + r.sound;
  assert.equal(total(before), 3, `before: ${JSON.stringify(before)}`);
  assert.equal(total(after), 0, `after: ${JSON.stringify(after)}`);
  assert.deepEqual(film2(mem).mustPicture, ["T3"], "the shot whose line once fell to a card must have a picture");
});
