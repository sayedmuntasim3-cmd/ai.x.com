import test from "node:test";
import assert from "node:assert/strict";
import { decide, eyesGate, eyesLine, parseYesNo } from "./eyes.mjs";
import { emptyMemory, remember } from "../picture-memory.mjs";
import { parseChatReply } from "../../worker/vision-pool.mjs";

const SUBJECT = "Deepwater Horizon burning";

test("yes/no is read from the first word", () => {
  assert.equal(parseYesNo("Yes."), true);
  assert.equal(parseYesNo("no, it is a flag"), false);
  assert.equal(parseYesNo("Maybe"), null);
});

test("decide: a flag, a sunset, a politician, a book page and a logo are refused; the rig fire passes", () => {
  assert.equal(decide({ ok: true, yn: "Yes.", kind: "Fire." }, SUBJECT).ok, true);
  for (const [kind, category] of [["American flag.", "flag"], ["Sunset over sea.", "filler"], ["Portrait of a politician.", "people"], ["Book page.", "text"], ["Company logo.", "logo"], ["Blue sky with clouds", "filler"]]) {
    const v = decide({ ok: true, yn: "Yes.", kind }, SUBJECT);
    assert.equal(v.ok, false, kind);
    assert.equal(v.category, category, kind);
  }
});

test("decide: a No answer refuses; an unreadable picture is unknown, never refused", () => {
  assert.equal(decide({ ok: true, yn: "No.", kind: "Fire." }, SUBJECT).ok, false);
  assert.equal(decide({ ok: false }, SUBJECT).ok, null);
  assert.equal(decide({ ok: true, yn: "Perhaps", kind: "Fire." }, SUBJECT).ok, true, "no clear no is not a refusal");
});

test("decide: the subject can make a kind allowed (a film about a flag may show one; water with a rig on it is not filler)", () => {
  assert.equal(decide({ ok: true, yn: "Yes.", kind: "American flag." }, "the American flag raised on Iwo Jima").ok, true);
  assert.equal(decide({ ok: true, yn: "Yes.", kind: "Burning oil rig at sea." }, SUBJECT).ok, true);
  assert.equal(decide({ ok: true, yn: "Yes.", kind: "Sea waves." }, SUBJECT).ok, false);
});

/** A fake model: answers by the candidate's id. */
const fake = (table) => async (items) => new Map(items.map((i) => [i.id, table[i.id.split("|")[1]] ?? { ok: false }]));
const shot = (id, ids, extra = {}) => ({ s: { id, sentence: "line", start: 100, ...extra }, ranked: ids.map((c, k) => ({ c: { id: c, previewUrl: `https://x/${c}.jpg` }, total: 10 - k })) });

test("eyesGate: the first that passes leads; rejected ones leave; counts are kept", async () => {
  const plan = [shot("S1", ["flag", "rig", "other"]), shot("S2", ["rig2"])];
  const look = fake({ flag: { ok: true, yn: "No.", kind: "American flag." }, rig: { ok: true, yn: "Yes.", kind: "Fire." }, rig2: { ok: true, yn: "Yes.", kind: "Fire." } });
  const { stats, verdicts } = await eyesGate(plan, { subjectOf: () => SUBJECT, look });
  assert.deepEqual(plan[0].ranked.map((r) => r.c.id), ["rig", "other"]);
  assert.equal(stats.rejected, 1);
  assert.equal(stats.flags, 1);
  assert.equal(stats.checked, 3);
  assert.equal(verdicts.length, 3);
  assert.equal(plan[0].ranked[0].verified, true);
});

test("eyesGate: when every checked candidate is refused the shot keeps no unverified picture", async () => {
  const plan = [shot("S1", ["a", "b", "c", "d"])];
  const look = fake({ a: { ok: true, yn: "No.", kind: "Sunset" }, b: { ok: true, yn: "No.", kind: "Sky" }, c: { ok: true, yn: "No.", kind: "Flag" } });
  const { stats } = await eyesGate(plan, { subjectOf: () => SUBJECT, look, pool: 3 });
  assert.equal(plan[0].ranked.length, 0);
  assert.equal(stats.shotsEmptied, 1);
});

test("eyesGate: a shot the model could not read keeps its list (never starved on a guess)", async () => {
  const plan = [shot("S1", ["a", "b"])];
  const { stats } = await eyesGate(plan, { subjectOf: () => SUBJECT, look: fake({}) });
  assert.equal(plan[0].ranked.length, 2);
  assert.equal(stats.unread > 0, true);
  assert.equal(stats.checked, 0);
});

test("eyesGate: a known-good picture needs no look; the verdicts are written to memory", async () => {
  const memory = emptyMemory("deepwater");
  remember(memory, { url: "https://x/good.jpg", yes: true, beat: "the rig burned" });
  const plan = [shot("S1", ["good"]), shot("S2", ["new"])];
  let asked = 0;
  const look = async (items) => { asked += items.length; return new Map(items.map((i) => [i.id, { ok: true, yn: "Yes.", kind: "Fire." }])); };
  const { stats } = await eyesGate(plan, { subjectOf: () => SUBJECT, look, memory, topic: "deepwater" });
  assert.equal(asked, 1);
  assert.equal(stats.goodReused, 1);
  assert.equal(memory.pictures["https://x/new.jpg"].yes, 1);
});

test("eyesGate: the remote eyes are only a second opinion on the hook, and can overrule", async () => {
  const hook = shot("S1", ["rig", "alt"], { start: 10 });
  const later = shot("S2", ["rig2"], { start: 300 });
  const plan = [hook, later];
  const look = async (items) => new Map(items.map((i) => [i.id, { ok: true, yn: "Yes.", kind: "Fire." }]));
  const asked = [];
  const second = async (q, url) => { asked.push(url); return "No, it is a different rig."; };
  const { stats } = await eyesGate(plan, { subjectOf: () => SUBJECT, look, second });
  assert.deepEqual(asked, ["https://x/rig.jpg"], "only the hook shot");
  assert.equal(stats.remote, 1);
  assert.equal(hook.ranked.some((r) => r.c.id === "rig"), false);
  assert.equal(later.ranked.length, 1);
});

test("eyesLine names every number", () => {
  const line = eyesLine({ checked: 10, rejected: 4, flags: 1, filler: 2, people: 1, text: 0, remote: 3, goodReused: 2 }, { refused: 5 });
  assert.equal(line, "eyes: 10 checked locally, 4 rejected (flags 1, filler 2, people 1, text 0), 3 remote second opinions; memory: 5 known-bad refused, 2 known-good reused");
});

test("GitHub Models answering plain OK is a dead model said in words, a chat reply is read", () => {
  assert.throws(() => parseChatReply("OK ", "GitHub Models"), (e) => e.status === 404 && /plain text "OK"/.test(e.message) && !/Unexpected token/.test(e.message));
  assert.equal(parseChatReply(JSON.stringify({ choices: [{ message: { content: "A burning rig." } }] })), "A burning rig.");
  assert.throws(() => parseChatReply(JSON.stringify({ choices: [] })), (e) => e.status === 502);
});

test("eyesGate: a trusted candidate is verified without a look; the model is never asked about it", async () => {
  const { eyesGate: gate } = await import("./eyes.mjs");
  const asked = [];
  const plan = [{ s: { id: "SC1-1", sentence: "They came to dance." }, ranked: [{ c: { id: "bank1", source: "topic-bank", previewUrl: "u1" }, total: 1 }, { c: { id: "w", source: "wikimedia", previewUrl: "u2" }, total: 2 }] }];
  plan[0].ranked.sort((a, b) => b.total - a.total);
  const r = await gate(plan, { subjectOf: () => "Hyatt", trusted: (c) => c.source === "topic-bank", look: async (items) => { asked.push(...items); return new Map(items.map((i) => [i.id, { yn: "No.", kind: "City.", ok: true }])); }, pool: 3 });
  assert.equal(plan[0].ranked[0].c.id, "bank1", "the trusted bank picture leads");
  assert.equal(r.stats.trusted, 1);
  assert.ok(!asked.some((i) => i.id.includes("bank1")));
});

test("T3: a model No does not overrule a record that names the subject; a hard finding still refuses", () => {
  const rec = { title: "Hyatt Regency walkway collapse", caption: "Kansas City", year: "1981" };
  assert.equal(decide({ ok: true, yn: "No.", kind: "A hotel lobby." }, "the Hyatt Regency walkway", rec).ok, true);
  assert.equal(decide({ ok: true, yn: "No.", kind: "A hotel lobby." }, "the Hyatt Regency walkway", rec).category, "record");
  assert.equal(decide({ ok: true, yn: "No.", kind: "A hotel lobby." }, "the Hyatt Regency walkway", { title: "Orchid specimen" }).ok, false, "a record that does not name it changes nothing");
  assert.equal(decide({ ok: true, yn: "No.", kind: "Logo." }, "the Hyatt Regency walkway", rec).ok, false, "a logo is still refused");
});

test("T4: the small model's bare No only lowers a picture; the shot keeps it, and a hard finding still refuses", async () => {
  const plan = [shot("S1", ["a", "b", "c"])];
  const look = fake({ a: { ok: true, yn: "No.", kind: "Photograph." }, b: { ok: true, yn: "No.", kind: "Lens" }, c: { ok: true, yn: "No.", kind: "American flag" } });
  const { stats } = await eyesGate(plan, { subjectOf: () => "lighthouse lens", look, pool: 3 });
  assert.deepEqual(plan[0].ranked.map((r) => r.c.id).sort(), ["a", "b"]);
  assert.equal(stats.shotsEmptied, 0);
  assert.equal(stats.doubted, 2);
  assert.equal(stats.flags, 1);
  assert.equal(plan[0].ranked.find((r) => r.c.id === "a").total < 10, true);
  assert.match(eyesLine(stats), /2 doubted by the small model and only lowered/);
});

test("runLocalEyes keeps the verdicts written before the model was stopped", async () => {
  const { runLocalEyes } = await import("./eyes.mjs");
  const { writeFile } = await import("node:fs/promises");
  const runner = /** @type {any} */ (async (_py, args) => {
    const req = JSON.parse(await (await import("node:fs/promises")).readFile(args[args.indexOf("--req") + 1], "utf8"));
    assert.ok(req.deadline > Date.now() / 1000);
    await writeFile(args[args.indexOf("--out") + 1], JSON.stringify({ items: [{ id: "x", yn: "Yes.", kind: "Lens", ok: true }] }));
    throw new Error("Command failed: killed");
  });
  const got = await runLocalEyes([{ id: "x", url: "https://x/x.jpg", subject: "lens" }, { id: "y", url: "https://x/y.jpg", subject: "lens" }], { runner, timeoutSeconds: 120 });
  assert.equal(got.get("x")?.yn, "Yes.");
  assert.equal(got.has("y"), false);
  await assert.rejects(runLocalEyes([{ id: "z", url: "u", subject: "s" }], { runner: /** @type {any} */ (async () => { throw new Error("no python"); }) }), /no python/);
});

test("eyesGate: one budget for all rounds; with no time left the next round does not start and the shot keeps its list", async () => {
  let t = 0;
  const plan = [{ s: { id: "s1", sentence: "x" }, ranked: [{ c: { id: "c1", previewUrl: "p1" }, total: 1 }, { c: { id: "c2", previewUrl: "p2" }, total: 0.5 }] }];
  let looks = 0;
  await eyesGate(plan, { subjectOf: () => "bridge", pool: 3, budgetSeconds: 100, now: () => t,
    look: async (_items, seconds) => { looks += 1; assert.ok(Number(seconds) <= 100); t += 90_000; return new Map(); } });
  assert.equal(looks, 1, "round 2 does not start with 10 s left");
  assert.equal(plan[0].ranked.length, 2);
});

test("filler is a picture that is mostly sky: a landscape listed with its sky is not (selftest=teton: 142 of 182 refused)", async () => {
  const { decide } = await import("./eyes.mjs");
  assert.equal(decide({ yn: "Yes", kind: "River, trees, mountains, sky." }, "Teton Dam").ok, true);
  assert.equal(decide({ yn: "Yes", kind: "Dam and reservoir under a cloudy sky" }, "Teton Dam").ok, true);
  assert.equal(decide({ yn: "Yes", kind: "Sunset over clouds" }, "Teton Dam").category, "filler");
  assert.equal(decide({ yn: "Yes", kind: "A blue sky with white clouds" }, "Teton Dam").category, "filler");
});
