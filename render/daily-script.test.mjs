import { test } from "node:test";
// The own brain (Workers AI through the Worker) is tested on its own below; the older tests talk to Groq lanes only.
process.env.BRAIN_OWN = "off";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brainCall, chapterSources, cleanNarration, parseOutline, splitSections, wordCount, writeScript } from "./daily-script.mjs";
import { concatList, scriptLines } from "./daily-voice.mjs";
import { DAILY_TOPICS, dailyTopic, nextDailyTopic } from "../worker/daily-film.mjs";

// A film the owner wrote (docs/first-film/<id>/script.json) is never rewritten by a brain: the daily
// writer's promise is that nobody generates a second version of words a person wrote.
test("a written film is copied into the run as written, with no brain call and no source fetch", async () => {
  const dir = mkdtempSync(join(tmpdir(), "written-film-"));
  const topic = dailyTopic("deepwater-horizon");
  assert.ok(topic?.written, "the first film is a written film");
  let calls = 0;
  const no = async () => { calls += 1; throw new Error("a written film must not call out"); };
  const s = await writeScript({ c: { site: "https://s", id: "i", ticket: "t", fetch: no }, topic, out: dir, get: no, sleep: async () => {}, log: () => {} });
  assert.equal(calls, 0, "no brain call, no Wikipedia fetch");
  assert.equal(s.written, true);
  const owner = JSON.parse(readFileSync(/** @type {string} */ (topic.written), "utf8"));
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "script.json"), "utf8")), owner, "the owner's file is copied byte for byte in meaning");
  assert.equal(s.words, owner.chapters.reduce((n, ch) => n + wordCount(ch.text), 0));
  assert.match(readFileSync(join(dir, "script.md"), "utf8"), /^# Deepwater Horizon/);
});

test("a written film with nothing to narrate is refused, not half-filmed", async () => {
  const dir = mkdtempSync(join(tmpdir(), "written-bad-"));
  const empty = join(dir, "empty.json");
  writeFileSync(empty, JSON.stringify({ title: "x", chapters: [{ title: "a", text: "   " }] }));
  await assert.rejects(writeScript({ c: /** @type {any} */ ({}), topic: { id: "x", written: empty }, out: dir, log: () => {} }), /no chapters to narrate/);
  const short = join(dir, "short.json");
  writeFileSync(short, JSON.stringify({ title: "x", chapters: [{ title: "a", text: "Two short parts only." }, { title: "b", text: "And one more line here." }] }));
  await assert.rejects(writeScript({ c: /** @type {any} */ ({}), topic: { id: "x", written: short }, out: dir, log: () => {} }), /too short to be a documentary/);
});

test("the topic queue: fifteen engineering topics, never repeated", () => {
  assert.equal(DAILY_TOPICS.length, 15);
  assert.equal(new Set(DAILY_TOPICS.map((t) => t.id)).size, 15);
  for (const t of DAILY_TOPICS) assert.ok(t.wiki.length && t.question.endsWith("?"), t.id);
  assert.equal(nextDailyTopic([])?.id, "tacoma-narrows-1940");
  assert.equal(nextDailyTopic(["tacoma-narrows-1940"])?.id, "st-francis-dam");
  assert.equal(nextDailyTopic(DAILY_TOPICS.map((t) => t.id)), null);
});

test("the source: reference lists dropped, sections split across the parts", () => {
  const text = `Lead text about the bridge. `.repeat(20) + `\n\n== Design ==\n${"Design facts. ".repeat(900)}\n\n=== Deck ===\n${"Deck facts. ".repeat(900)}\n\n== Collapse ==\n${"Collapse facts. ".repeat(900)}\n\n== References ==\nA ref line that is long enough to keep around here.\n\n=== Sub ===\nMore refs that should go away entirely, too.`;
  const s = splitSections(text);
  assert.deepEqual(s.map((x) => x.heading), ["Introduction", "Design", "Deck", "Collapse"]);
  const parts = chapterSources(s, 4);
  assert.equal(parts.length, 4);
  for (const p of parts) assert.match(p, /Lead text/);
  assert.match(parts[0], /Design facts/);
  assert.match(parts[3], /Collapse facts/);
  // A short source is shown whole to every part.
  const short = chapterSources(splitSections(`Lead text, long enough to keep as a section.\n== A ==\nOnly a little here, but enough to keep it.`), 3);
  assert.equal(new Set(short).size, 1);
});

test("narration is only what the narrator says: no headings, markdown or quotation marks", () => {
  const t = cleanNarration(`# Part 1\n**Chapter 1: The fall**\n\nOn November seventh the deck began to "twist".\n- A list line\n[Music swells]\n\nNarrator: The end.`);
  assert.equal(t, "On November seventh the deck began to twist.\n\nA list line\n\nThe end.");
  assert.equal(wordCount("Forty-two miles an hour, it's said."), 6);
});

test("the fact pass cuts the sentences it listed, unless it would cut most of the part", async () => {
  const { cutSentences } = await import("./daily-script.mjs");
  const text = "The deck twisted. Within seconds it fell into the water below.\n\nTubby the dog died. Nobody else did. The bridge was new.";
  const r = cutSentences(text, "- Within seconds, it fell into the water below\n");
  assert.equal(r.text, "The deck twisted.\n\nTubby the dog died. Nobody else did. The bridge was new.");
  assert.equal(r.removed.length, 1);
  assert.equal(cutSentences(text, "NONE").text, text);
  assert.equal(cutSentences(text, "The deck twisted.\nWithin seconds it fell into the water below.\nTubby the dog died.").removed.length, 0);
});

test("the outline's lines are read, else a plain escalating arc", () => {
  const o = parseOutline("1. The fall: the deck twists\n2. **The need**: a bridge for Tacoma\n3. The answer - what changed", 3);
  assert.deepEqual(o.map((x) => x.title), ["The fall", "The need", "The answer"]);
  assert.equal(o[0].beat, "the deck twists");
  assert.equal(parseOutline("nonsense", 8).length, 8);
});

test("a used-up day stops the script with the brain's reason; a busy minute is tried again", async () => {
  let n = 0;
  const busy = { site: "https://s", id: "i", ticket: "t", fetch: /** @type {any} */ (async () => (++n < 2 ? new Response('{"error":"Groq: no model took the request; tried a (busy)"}', { status: 429 }) : new Response('{"text":"ok words","model":"m"}'))) };
  const state = { calls: [], last: 0, sleep: async () => {}, gapMs: 0 };
  assert.equal((await brainCall(busy, { system: "", prompt: "p", maxTokens: 10 }, state)).text, "ok words");
  const spent = { ...busy, fetch: /** @type {any} */ (async () => new Response('{"error":"Groq: tried a (day used up); Gemini 429 GenerateRequestsPerDayPerProjectPerModel-FreeTier"}', { status: 429 })) };
  await assert.rejects(brainCall(spent, { system: "", prompt: "p", maxTokens: 10 }, state), /daily limit is used up/);
});

test("the whole script: outline, eight parts from the source, a short part continued once", async () => {
  const article = { query: { pages: [{ title: "Test Bridge", extract: `Lead about the bridge. `.repeat(40) + ["Design", "Building", "Wind", "Collapse", "Inquiry", "Cause", "Legacy", "Today"].map((h) => `\n== ${h} ==\n${`${h} facts in detail. `.repeat(300)}`).join("") }] } };
  /** @type {any[]} */
  const prompts = [];
  const fetchBrain = /** @type {any} */ (async (/** @type {string} */ u, /** @type {any} */ init) => {
    if (u.includes("/progress")) return new Response("{}");
    const b = JSON.parse(init.body);
    prompts.push(b.prompt);
    if (/List every sentence/.test(b.prompt)) return new Response(JSON.stringify({ text: /Write part|SOURCE:\n## Introduction[\s\S]*Design facts/.test(b.prompt) ? "Some drivers were thrown into the water." : "NONE", model: "groq-a" }));
    if (/Plan the film/.test(b.prompt)) return new Response(JSON.stringify({ text: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `${i}. Title ${i}: beat ${i}`).join("\n"), model: "groq-a" }));
    // Part 3 comes back short the first time: the next call continues it.
    const short = /Write part 3 of/.test(b.prompt);
    return new Response(JSON.stringify({ text: `${/Write part 1 of/.test(b.prompt) ? "Some drivers were thrown into the water. " : ""}${"The deck moved in the wind. ".repeat(short ? 30 : 130)}`, model: "groq-a" }));
  });
  const topic = { ...DAILY_TOPICS[0], wiki: ["Test Bridge"] };
  const dir = (await import("node:fs")).mkdtempSync((await import("node:path")).join((await import("node:os")).tmpdir(), "daily-"));
  const s = await writeScript({ c: { site: "https://s", id: "i", ticket: "t", fetch: fetchBrain }, topic, out: dir, get: /** @type {any} */ (async () => new Response(JSON.stringify(article))), sleep: async () => {}, gapMs: 0, log: () => {}, critic: false });
  assert.equal(s.chapters.length, 8);
  // 18 writing calls and one pre-voice opening rewrite (the fake opening has no number); the fake's rewrite is far too long, so the opening is kept.
  assert.equal(prompts.length, 19);
  assert.equal(s.patterns.opening, "kept");
  assert.deepEqual(s.patterns.findings.map((/** @type {any} */ f) => f.id), ["hook.firstNumber", "hook.rehook"]);
  assert.deepEqual(s.factCheck.cut, ["Some drivers were thrown into the water."]);
  assert.doesNotMatch(s.chapters[0].text, /thrown/);
  assert.ok(prompts.some((p) => /Continue this part seamlessly/.test(p)));
  assert.ok(s.words > 5000);
  assert.equal(s.sources[0].url, "https://en.wikipedia.org/wiki/Test_Bridge");
  const lines = scriptLines(s);
  assert.equal(lines[0].scene, "SC0001");
  assert.equal(lines.filter((l) => l.partStart).length, 8);
  const list = concatList([{ scene: "SC0001", partStart: true }, { scene: "SC0002", partStart: false }, { scene: "SC0003", partStart: true }], "/n", new Set(["SC0001", "SC0003"]));
  assert.equal(list, "file '/n/SC0001.wav'\nfile '/n/gap-part.wav'\nfile '/n/SC0003.wav'\n");
});

test("the Worker's free brain as a model: text only, a busy minute waited out, a used-up day stops", async () => {
  const { workerBrain } = await import("./voice-runner.mjs");
  let n = 0;
  const c = { site: "https://s", id: "i", ticket: "t", fetch: /** @type {any} */ (async (/** @type {string} */ u, /** @type {any} */ init) => {
    assert.match(u, /\/brain\?ticket=t$/);
    assert.equal(JSON.parse(init.body).req.stage, "voice-director");
    return ++n < 2 ? new Response('{"error":"Groq: tried a (busy)"}', { status: 429 }) : new Response('{"text":"beats","model":"openai/gpt-oss-120b"}');
  }) };
  const m = workerBrain(c, { sleep: async () => {}, waitMs: 0 });
  assert.deepEqual(m.capabilities, { vision: false, webSearch: false });
  const r = await m.call({ stage: "voice-director", system: [{ text: "s" }], messages: [{ role: "user", content: [{ text: "p" }] }], maxTokens: 100 });
  assert.equal(r.text, "beats");
  assert.equal(m.calls.length, 1);
  const spent = workerBrain({ ...c, fetch: /** @type {any} */ (async () => new Response('{"error":"Groq: tried a (day used up); Gemini RESOURCE_EXHAUSTED"}', { status: 429 })) }, { sleep: async () => {}, waitMs: 0 });
  await assert.rejects(spent.call({ stage: "x", system: [], messages: [], maxTokens: 10 }), /daily limit is used up/);
});

test("the story critic before narration: a padded, question-less script is sent back with its findings, and stops the film when the rewrites do not fix it", async () => {
  const article = { query: { pages: [{ title: "Test Bridge", extract: `Lead about the bridge. `.repeat(40) + ["Design", "Building", "Wind", "Collapse", "Inquiry", "Cause", "Legacy", "Today"].map((h) => `\n== ${h} ==\n${`${h} facts in detail. `.repeat(300)}`).join("") }] } };
  const make = (/** @type {(b: any) => string | null} */ rewrite) => {
    /** @type {any[]} */
    const prompts = [];
    const fetch = /** @type {any} */ (async (/** @type {string} */ u, /** @type {any} */ init) => {
      if (u.includes("/progress")) return new Response("{}");
      const b = JSON.parse(init.body);
      prompts.push(b.prompt);
      const reply = (/** @type {string} */ text) => new Response(JSON.stringify({ text, model: "groq-a" }));
      if (/List every sentence/.test(b.prompt)) return reply("NONE");
      if (/Plan the film/.test(b.prompt)) return reply([1, 2, 3, 4, 5, 6, 7, 8].map((i) => `${i}. Title ${i}: beat ${i}`).join("\n"));
      if (/strict story editor/.test(b.system ?? "") || /copy the exact sentence/.test(b.prompt)) return reply('{"chapters":[],"answer":null}');
      if (/A story editor sent this part back/.test(b.prompt)) return reply(rewrite(b) ?? "The deck moved in the wind. ".repeat(130));
      return reply("The deck moved in the wind. ".repeat(130));
    });
    return { prompts, fetch };
  };
  const topic = { ...DAILY_TOPICS[0], wiki: ["Test Bridge"] };
  const fs = await import("node:fs");
  const dir = fs.mkdtempSync((await import("node:path")).join((await import("node:os")).tmpdir(), "daily-"));
  const bad = make(() => null);
  await assert.rejects(writeScript({ c: { site: "https://s", id: "i", ticket: "t", fetch: bad.fetch }, topic, out: dir, get: /** @type {any} */ (async () => new Response(JSON.stringify(article))), sleep: async () => {}, gapMs: 0, log: () => {}, maxRounds: 1 }), /still fails the story critic after 1 rewrite.*(repetition|noQuestion)/);
  // The rewrite request carried the findings; nothing was narrated (no script.json), and every round is kept.
  assert.ok(bad.prompts.some((p) => /A story editor sent this part back[\s\S]*repeats itself/.test(p)));
  assert.ok(!fs.existsSync(`${dir}/script.json`));
  const critic = JSON.parse(fs.readFileSync(`${dir}/critic.json`, "utf8"));
  assert.equal(critic.ok, false);
  assert.equal(critic.rounds.length, 2);
  assert.ok(critic.rounds[0].findings.some((/** @type {any} */ f) => f.code === "critique.noQuestion" && f.message.bn));
  assert.ok(fs.existsSync(`${dir}/script-rejected.md`));
});

import { makeLanes } from "./daily-script.mjs";

test("three models take three big calls at once; the fourth waits for a minute to slide out", async () => {
  let t = 0;
  const slept = [];
  const lanes = makeLanes({ models: ["a", "b", "c"], now: () => t, sleep: async (ms) => { slept.push(ms); t += ms; } });
  const got = [await lanes.acquire(6500), await lanes.acquire(6500), await lanes.acquire(6500)];
  assert.deepEqual([...got].sort(), ["a", "b", "c"]);
  assert.equal(slept.length, 0);
  const fourth = await lanes.acquire(6500);
  assert.ok(slept.length >= 1 && t >= 60_000, "the fourth call waited for the first minute to end");
  assert.ok(["a", "b", "c"].includes(fourth));
});

test("a busy model rests and a spent model is out", async () => {
  let t = 0;
  const lanes = makeLanes({ models: ["a", "b"], now: () => t, sleep: async (ms) => { t += ms; } });
  lanes.rest("a", 30_000);
  assert.equal(await lanes.acquire(1000), "b");
  lanes.spend("b");
  t += 31_000;
  assert.equal(await lanes.acquire(1000), "a");
  lanes.spend("a");
  await assert.rejects(lanes.acquire(1000), /day is used up/);
});

import { brainCall as brainCallX } from "./daily-script.mjs";

test("a model whose daily tokens ran out rests and comes back; the film is not stopped", async () => {
  let t = 0;
  const lanes = makeLanes({ models: ["a", "b"], now: () => t, sleep: async (ms) => { t += ms; } });
  let aCalls = 0;
  const fetchBrain = async (_url, init) => {
    const body = JSON.parse(String(init.body));
    if (body.model === "a" && aCalls++ < 1) return new Response(JSON.stringify({ error: 'Groq: no model took the request; tried a (day used up)' }), { status: 429 });
    return new Response(JSON.stringify({ text: `from ${body.model}`, model: body.model }), { status: 200 });
  };
  const state = { calls: [], lanes };
  // "a" is the emptier model first; its day-used-up answer rests it and the call goes to "b".
  const r = await brainCallX({ site: "https://s", id: "i", ticket: "t", fetch: fetchBrain }, { system: "", prompt: "p", maxTokens: 100 }, state);
  assert.equal(r.model, "b");
  assert.ok(!lanes.spent.has("a"), "rested, not out for good");
});

test("a tooLarge 413 is never retried unchanged: the source is cut, then the step stops with the reason (lanes and plain)", async () => {
  const tooBig = () => new Response('{"error":"Groq: the prompt (about 7214 tokens) leaves no room","tooLarge":true,"limit":7200}', { status: 413 });
  for (const withLanes of [true, false]) {
    let t = 0;
    const lanes = makeLanes({ models: ["a", "b"], now: () => t, sleep: async (ms) => { t += ms; } });
    const fresh = () => (withLanes ? { calls: [], lanes } : { calls: [], last: 0, sleep: async () => {}, gapMs: 0 });
    /** @type {number[]} */
    const sizes = [];
    const c = { site: "https://s", id: "i", ticket: "t", fetch: /** @type {any} */ (async (_u, init) => { sizes.push(JSON.parse(String(init.body)).prompt.length); return sizes.length >= 3 ? new Response('{"text":"fits now","model":"m"}') : tooBig(); }) };
    const r = await brainCallX(c, { system: "", prompt: "x".repeat(20000), maxTokens: 100 }, fresh());
    assert.equal(r.text, "fits now");
    assert.ok(sizes[1] < sizes[0] && sizes[2] < sizes[1], `each try is smaller: ${sizes}`);
    // Always too big: stops after the cuts, never 40 identical tries.
    sizes.length = 0;
    const never = { ...c, fetch: /** @type {any} */ (async (_u, init) => { sizes.push(JSON.parse(String(init.body)).prompt.length); return tooBig(); }) };
    await assert.rejects(brainCallX(never, { system: "", prompt: "x".repeat(20000), maxTokens: 100 }, fresh()), /too big for every free brain/);
    assert.equal(sizes.length, 3);
    // A prompt too short to cut stops at once.
    sizes.length = 0;
    await assert.rejects(brainCallX(never, { system: "", prompt: "p", maxTokens: 100 }, fresh()), /too big/);
    assert.equal(sizes.length, 1);
  }
});

import { namedWaitSeconds } from "./daily-script.mjs";

test("a day limit that names a reset hours away stops the call at once, not after hours of rests", async () => {
  assert.equal(namedWaitSeconds("Gemini 429: quota ...PerDay...; retry in 63960s"), 63960);
  assert.equal(namedWaitSeconds("try again in 20m3.5s"), 1203.5);
  assert.equal(namedWaitSeconds("busy"), 0);
  let t = 0, asked = 0;
  const lanes = makeLanes({ models: ["a", "b", "c"], now: () => t, sleep: async (ms) => { t += ms; } });
  const far = async () => { asked += 1; return new Response('{"error":"Gemini 429: quota GenerateRequestsPerDayPerProjectPerModel-FreeTier = 20; retry in 63960s"}', { status: 429 }); };
  await assert.rejects(brainCallX({ site: "https://s", id: "i", ticket: "t", fetch: far }, { system: "", prompt: "p", maxTokens: 100 }, { calls: [], lanes, now: () => t }), /daily limit is used up \(the next try is 18 h away\)/);
  assert.equal(asked, 1);
  assert.equal(t, 0, "no rest was waited");
});

test("a short day-limit rest is kept, but one call never waits longer than the cap in all", async () => {
  let t = 0, asked = 0;
  const lanes = makeLanes({ models: ["a"], now: () => t, sleep: async (ms) => { t += ms; } });
  const spentDay = async () => { asked += 1; return new Response('{"error":"Groq: a (day used up) try again in 20m"}', { status: 429 }); };
  await assert.rejects(brainCallX({ site: "https://s", id: "i", ticket: "t", fetch: spentDay }, { system: "", prompt: "p", maxTokens: 100 }, { calls: [], lanes, now: () => t, waitCapMs: 15 * 60_000 }), /did not answer within 15 minutes/);
  assert.ok(t <= 16 * 60_000, `waited ${t} ms`);
  assert.ok(asked >= 2 && asked < 10);
});

test("a spent brain never stops the film: parts are written in code from their own source", async () => {
  const { codeNarration, brainSpent } = await import("./daily-script.mjs");
  const src = "## A\nThe walkway fell on a Friday evening in July of 1981 at the hotel. Two suspended walkways crowded with dancers dropped into the lobby below. [3] More than a hundred people died in the collapse that night.";
  const t = codeNarration(src, 20);
  assert.match(t, /walkway fell/);
  assert.doesNotMatch(t, /##|\[3\]/);
  assert.ok(brainSpent(new Error("The free brain did not answer within 15 minutes: 429")));
  assert.ok(!brainSpent(new Error("The brain refused the request: 400")));
});

test("the own brain is asked first; once its free share is spent the run moves to the free keys for good", async () => {
  const prev = process.env.BRAIN_OWN;
  delete process.env.BRAIN_OWN;
  try {
    /** @type {any[]} */
    const bodies = [];
    let ownLeft = 1;
    const c = { site: "https://s", id: "i", ticket: "t", fetch: /** @type {any} */ (async (/** @type {string} */ _u, /** @type {any} */ init) => {
      const b = JSON.parse(init.body);
      bodies.push(b);
      if (b.own) return ownLeft-- > 0 ? new Response('{"text":"own words","model":"@cf/openai/gpt-oss-120b","own":true}') : new Response('{"error":"own brain: Workers AI: the brain\'s free share is used","own":"spent","daily":true}', { status: 429 });
      return new Response('{"text":"key words","model":"groq-a"}');
    }) };
    const state = { calls: [], last: 0, sleep: async () => {}, gapMs: 0 };
    assert.equal((await brainCall(c, { system: "", prompt: "p", maxTokens: 10 }, state)).text, "own words");
    assert.equal((await brainCall(c, { system: "", prompt: "p", maxTokens: 10 }, state)).text, "key words");
    assert.equal((await brainCall(c, { system: "", prompt: "p", maxTokens: 10 }, state)).text, "key words");
    assert.deepEqual(bodies.map((b) => Boolean(b.own)), [true, true, false, false], "after the spent answer the own brain is not asked again");
  } finally { process.env.BRAIN_OWN = prev; }
});

test("the opening check holds a strong opening and flags a slow one", async () => {
  const { openingCheck, scriptBrief } = await import("../engine/src/viral-patterns.mjs");
  assert.deepEqual(openingCheck("At 11:02 on November 7, 1940, the bridge began to twist. But nobody on the deck knew why."), []);
  assert.deepEqual(openingCheck("The bridge stood over the water and the wind moved along it slowly ".repeat(6)).map((f) => f.id), ["hook.firstNumber", "hook.rehook"]);
  assert.match(scriptBrief(), /first hard number or date .* within the first \d+ words/);
});
