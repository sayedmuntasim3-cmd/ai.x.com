import { test } from "node:test";
import assert from "node:assert/strict";
import { SCENES, EXPLAIN_SCENE } from "./explain-scenes.mjs";
import { SEQUENCE, actionsIn, applySequences, cameras, planSequences } from "./explain-sequences.mjs";
import { wordSentences } from "../engine/src/screen-beats.mjs";
import { MOTION_TEMPLATES } from "./graphics/motion-kit.mjs";
import { templateVariety } from "./film-laws.mjs";
import { sameLookRuns } from "../engine/src/footage-variety.mjs";

/** Words at 2.5 a second from `at`. @param {string} text @param {number} [at] */
const say = (text, at = 0) => text.split(/\s+/).map((w, i) => ({ text: w, start: at + i * 0.4, end: at + i * 0.4 + 0.36 }));
const UPLIFT = "The dam was full of people who trusted the dam. When a reservoir is full, water does not just push sideways on a dam. It also seeps into the tiny cracks in the rock below it and presses up against the dam's base. And a gravity dam depends entirely on its weight. If the water under the dam pushes up, the dam is lighter, and it can slide or tip.";
const REPLAY = "This is the story of a dam. The old dam stood in a canyon. When the reservoir was full, water pressed into the canyon walls. On the east side, the rock soaked up the water. The dam sat against that old landslide. Part of the old landslide began to move and pushed on the east end of the dam. Once that end gave way, the water rushed through and attacked the weak west side. The whole dam came apart in moments.";
/** A film of 4 s pictures. @param {number} seconds */
const film = (seconds) => Array.from({ length: Math.ceil(seconds / 4) }, (_, i) => ({ id: `S${i}`, scene: `SC${i}`, type: "clip", url: `u${i}`, start: i * 4, end: Math.min(seconds, i * 4 + 4) }));
const whole = (/** @type {any[]} */ video, /** @type {number} */ end) => { let e = 0; for (const v of video) { assert.ok(Math.abs(v.start - e) < 0.002, `${v.id} starts at ${v.start}, not ${e}`); e = v.end; } assert.ok(Math.abs(e - end) < 0.002); };

test("every scene is registered, and every action has a caption short enough to read", () => {
  assert.equal(MOTION_TEMPLATES.explainScene, EXPLAIN_SCENE);
  for (const s of Object.values(SCENES)) for (const a of Object.values(s.actions)) assert.ok(a.say.split(" ").length <= 7, a.say);
});

test("a thing is drawn on the word that says it, a possibility only as a possibility, a denial never", () => {
  const dam = SCENES.gravityDam, read = (/** @type {string} */ t) => actionsIn(wordSentences(say(t))[0], dam);
  assert.deepEqual(read("The dam slid downhill.").map((x) => x.a), []); // "slid" is no action of this scene
  assert.equal(read("It can slide or tip.").every((x) => /** @type {any} */ (x).ghost), true);
  assert.deepEqual(read("The dam did not tip over."), []);
  assert.deepEqual(read("Would the dam tip over?"), []);
});

test("what is said of a comparison is not said of the dam", () => {
  const q = planSequences(say("A dam is heavy. The dam is a dam of a dam. Picture a heavy book on a table. Water pushes on one side. Because of its weight it stays. It can tip. It can slide. It can tip over again and again and again and again.", 40), { topic: "dam" });
  assert.deepEqual(q, []);
});

test("an explanation takes the film's pictures without a gap, and is one card to every law", () => {
  const words = say(UPLIFT, 40), q = planSequences(words, { topic: "St. Francis Dam" });
  assert.equal(q.length, 1);
  const base = film(120), r = applySequences(base, q, { fps: 30, duration: 120 });
  assert.equal(r.placed.length, 1);
  whole(r.video, 120);
  assert.equal(base.length, 30, "the film's own list is not changed");
  const cards = r.video.filter((v) => v.sequence);
  assert.ok(cards.length > 2 && cards.every((v) => v.end - v.start <= 8));
  // The law reads a card's template from `moment`: give it one, as the renderer does for a drawing over a picture.
  assert.deepEqual(templateVariety(r.video.map((v) => (v.sequence ? { ...v, moment: v.graphic } : v))), { back: [], crowded: [], darkRun: [], designed: 1 });
  assert.equal(sameLookRuns(cards).longest, 1);
  assert.equal(new Set(cards.map((v) => v.graphic.data.offset)).size, cards.length, "each shot goes on where the last stopped");
});

test("the failure replay shows the side the voice names, and is left out when it names none", () => {
  const q = planSequences(say(REPLAY, 40), { topic: "dam" }).find((x) => x.scene === "damAcrossValley");
  assert.deepEqual([q.flip, q.sides, q.slide], [false, ["West side", "East side"], true]);
  const west = planSequences(say(REPLAY.replaceAll("east", "EAST").replaceAll("west", "east").replaceAll("EAST", "west"), 40), { topic: "dam" }).find((x) => x.scene === "damAcrossValley");
  assert.equal(west.flip, true);
});

test("where nothing new happens the film's own pictures come back", () => {
  const rest = "The men in charge talked about it for many years after that night in offices and in court. ".repeat(2);
  const text = UPLIFT.replace("And a gravity dam", `${rest}And a gravity dam`);
  const q = planSequences(say(text, 40), { topic: "dam" })[0];
  assert.equal(q.holes.length, 1);
  const r = applySequences(film(160), [q], { fps: 30, duration: 160 });
  whole(r.video, 160);
  const [a, b] = q.holes[0];
  assert.ok(r.video.some((v) => !v.sequence && v.start >= a - 0.1 && v.end <= b + 0.1));
});

test("the opening, a title and the owner's own picture are never covered", () => {
  const words = say(UPLIFT, 2);
  assert.equal(applySequences(film(80), planSequences(words, { topic: "dam" }), { duration: 80 }).placed.length, 0);
  const q = planSequences(say(UPLIFT, 40), { topic: "dam" }), video = film(120).map((v) => (v.start === 60 ? { ...v, end: 64.01, owner: true } : v.start === 64 ? { ...v, start: 64.01 } : v));
  const r = applySequences(video, q, { fps: 30, duration: 120 });
  whole(r.video, 120);
  assert.ok(r.video.some((v) => v.owner && v.start === 60 && v.end === 64.01));
  // The words "owner's decision" in a share-alike licence do not make a Commons picture the owner's.
  const licensed = film(120).map((v) => ({ ...v, licence: "Share-alike licence: shown whole (owner's 28 Dec decision)" }));
  assert.equal(applySequences(licensed, q, { fps: 30, duration: 120 }).placed.length, 1);
});

test("a scene's page holds one script that parses, whatever is said in it", () => {
  for (const [scene, s] of Object.entries(SCENES)) {
    const cues = Object.keys(s.actions).map((a, i, all) => ({ a, at: i * Math.min(1, 29 / all.length) }));
    const html = EXPLAIN_SCENE.html({ scene, sequence: "EX1", span: 30, offset: 0, cues, shots: [{ from: 0, to: 30, x: 800, y: 450, z: 1 }], sides: ["West side", "East side"], slide: true }, { width: 1280, height: 720, seconds: 5, fps: 30 });
    for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Function(m[1]), scene);
  }
});

test("a spillway and its hillside are drawn from the words of a film never seen", () => {
  const text = "The dam has a spillway, a long concrete chute. The operators sent the flood down the main chute. Fast water finds a crack in the floor of the chute. Some of it gets under the slab. There the pressure can build up. The pressure lifts the slab. Then the water tears it away and dug the crater. That night the lake kept rising. Water flowed over the emergency spillway. The erosion at the base of the weir was fast. If the headcut undermined the weir, the weir could collapse. The weir is a low wall, and the emergency spillway held.";
  const q = planSequences(say(text), { topic: "A spillway" });
  assert.deepEqual(q.map((x) => x.scene), ["spillChute", "weirHeadcut"]);
  assert.ok(["flow", "joint", "under", "press", "lift", "torn", "crater"].every((a) => q[0].cues.some((/** @type {any} */ c) => c.a === a)));
  assert.equal(q[1].cues.find((/** @type {any} */ c) => c.a === "fails")?.ghost, true); // it could collapse; it did not
});

test("the ropes that tied a deck down are not its hangers, and what comes after the fall is a new drawing", () => {
  assert.deepEqual(actionsIn(wordSentences(say("They attached tie-down cables. Those cables snapped."))[1], SCENES.windDeck), []);
  const q = planSequences(say("The truss bridge had gusset plates. The truss carried the road. At that joint the plates began to buckle under the weight. The gusset plates at that joint tore. Then the whole bridge fell. For years the added concrete increased the loads on the bridge. The undersized plates had little margin."), { topic: "truss" });
  for (const x of q) { const end = x.cues.findIndex((/** @type {any} */ c) => c.a === "falls"); assert.ok(end < 0 || end === x.cues.length - 1, JSON.stringify(x.cues)); }
});

test("a ship that has struck does not leave port again, and gas burns only when it is said", () => {
  const q = planSequences(say("The ship struck a pier of the bridge. Minutes earlier, the ship lost power. The ship suffered two outages as it left port. The main span of the bridge collapsed into the river in seconds. The bridge had stood for years and the ship had passed the bridge before."), { topic: "bridge" });
  assert.deepEqual(q.map((x) => [x.scene, x.cues.map((/** @type {any} */ c) => c.a)]), [["shipPier", ["dark", "comes", "falls"]]]);
  const r = planSequences(say("Rubber O-rings close each joint of the booster. In freezing temperatures the O-rings stiffened. Hot gas burned past the joint and the O-ring failed. A flame came out of the booster joint."), { topic: "booster" });
  assert.equal(r[0]?.scene, "ringJoint");
});

test("no half sentence is left on a card of words beside an explanation: the picture or the drawing takes its seconds", () => {
  const q = planSequences(say(UPLIFT, 40), { topic: "St. Francis Dam" })[0];
  for (const next of ["clip", "card"]) {
    // A card of words that ends 1.3 s after the explanation does, then a picture (or another card of words, too long to be cut).
    const end = q.end + 1.3, base = [...film(120).filter((v) => v.end <= q.end - 1), { id: "W", scene: "W", type: "card", shotType: "kinetic-type", text: "It expands. Think of a pipe that freezes", start: 0, end }, { id: "N", scene: "N", type: next, ...(next === "clip" ? { url: "n", still: true } : { shotType: "kinetic-type", text: "words" }), start: end, end: end + 4 }];
    base.at(-2).start = base.at(-3).end;
    const r = applySequences(base, [q], { fps: 30, duration: 600 });
    assert.equal(r.placed.length, 1, JSON.stringify(r.left));
    whole(r.video, end + 4);
    assert.ok(!r.video.some((v) => v.id.startsWith("W") && v.start > q.end - 0.1), next);
  }
});

import { readFileSync } from "node:fs";
import { loadPlaywright } from "./graphics/render-graphic.mjs";

// Only graphic specs and frame counts, from the final timelines of runs
// 53097949687, 53096661503, 53096633338 and 53096631216. 53099089402 had
// neither template. No film-specific conditions in the planner or renderer.
const layouts = JSON.parse(readFileSync(new URL("./explain-layout-fixtures.json", import.meta.url), "utf8"));

// Keep the recorded cut boundaries and the spoken cues, but exercise the
// current return camera too. The first visit remains the recorded regression.
const visits = new Map();
for (const [, , template, data] of layouts) {
  if (template !== "explainScene") continue;
  const ids = visits.get(data.scene) ?? new Set();
  ids.add(data.sequence);
  visits.set(data.scene, ids);
  if (ids.size > 1) {
    const cuts = [0, ...data.shots.map((/** @type {any} */ s) => s.to)];
    data.shots = cameras({ ...data, start: 0 }, cuts, ids.size - 1);
  }
}

test("salt air alone does not paint rain or standing water on a deck", () => {
  const read = (/** @type {string} */ line) => actionsIn(wordSentences(say(line))[0], SCENES.concreteSlab);
  assert.deepEqual(read("Salt air reached the deck."), []);
  assert.equal(read("The deck was soaked by rain.")[0].standing, false);
  assert.equal(read("Standing water covered the deck.")[0].rain, false);
});

test("repeat visits change the framing without changing the cut or cue clock", () => {
  for (const scene of ["deepWell", "hungWalkway"]) {
    const a = scene === "deepWell" ? "cement" : "nut";
    const q = { scene, start: 40, cues: [{ a, at: 41 }] };
    const visits = [0, 1, 2].map(n => cameras(q, [40, 44, 48], n));
    assert.equal(new Set(visits.map(v => v[0].z)).size, 3);
    for (const v of visits) assert.deepEqual(v.map(s => [s.from, s.to]), [[0, 4], [4, 8]]);
    assert.deepEqual(q.cues, [{ a, at: 41 }]);
  }
});

test("all saved explanation and mechanism shots compile with their actual offsets", () => {
  let count = 0;
  for (const [id, frames, template, data] of layouts) {
    const html = /** @type {any} */ (MOTION_TEMPLATES)[template].html(data, { width: 1920, height: 1080, seconds: frames / 30, fps: 30 });
    const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
    assert.match(script, /fitLabels/, id);
    assert.doesNotThrow(() => new Function(script), id);
    count += frames;
  }
  assert.equal(count, 5267);
});

test("every camera frame keeps captions and labels apart and inside title safe", { skip: !loadPlaywright(), timeout: 240000 }, async () => {
  const browser = await loadPlaywright().chromium.launch();
  try {
    for (const [id, frames, template, data] of layouts) {
      // The renderer opens a fresh realm for each shot. setContent alone leaves
      // the previous script's global lexical bindings and seek function alive.
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
      const f = { width: 1920, height: 1080, seconds: frames / 30, fps: 30 };
      await page.setContent(/** @type {any} */ (MOTION_TEMPLATES)[template].html(data, f));
      await page.evaluate(() => document.fonts.ready);
      const problem = await page.evaluate((/** @type {number} */ n) => {
        for (let i = 0; i < n; ++i) {
          /** @type {any} */ (window).__seek(i / 30);
          const seen = [];
          for (const e of document.querySelectorAll(".lb,.kk,.nt,.cap,.kick,.dg text.l,.foot>div")) {
            if (!e.textContent || !Number(getComputedStyle(e).opacity)) continue;
            const r = e.getBoundingClientRect();
            if (!r.width) continue;
            if (r.left < 96 || r.top < 54 || r.right > 1824 || r.bottom > 1026) return [i, e.textContent, "edge"];
            if (e instanceof SVGTextElement && e.matches(".lb,.l")) {
              const m = e.getScreenCTM();
              if (!m || parseFloat(getComputedStyle(e).fontSize) * Math.hypot(m.a, m.b) < 48.6) return [i, e.textContent, "small"];
            }
            for (const b of seen) if (r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top)
              return [i, e.textContent, b.text];
            seen.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, text: e.textContent });
          }
        }
        return null;
      }, frames);
      await page.close();
      assert.equal(problem, null, id + " " + JSON.stringify(problem));
    }
  } finally { await browser.close(); }
});

test("inspection, surface exposure and bond loss follow distinct spoken evidence", () => {
  const read = (/** @type {string} */ s) => actionsIn(wordSentences(say(s))[0], SCENES.concreteSlab).map(x => x.a);
  assert.deepEqual(read("The waterproofing was beyond its useful life."), ["spent"]);
  assert.deepEqual(read("The membrane had not been sloped."), ["flat"]);
  assert.deepEqual(read("Rainwater had damaged the concrete deck."), ["deterioration"]);
  assert.deepEqual(read("A crack in a wall is easy to see."), ["visibleCrack"]);
  assert.deepEqual(read("The steel inside is losing its grip."), ["bond"]);
  assert.deepEqual(read("The reinforcement never lost its grip."), []);
  assert.deepEqual(read("Did the concrete weaken?"), []);
  assert.deepEqual(read("Rust pushes outward on the concrete."), ["outward"]);
});

test("settling is distinct from the pool filling and is never inferred from a pool alone", () => {
  const read = (/** @type {string} */ s) => actionsIn(wordSentences(say(s))[0], SCENES.wasteDam).map(x => x.a);
  assert.deepEqual(read("Water collected behind the bank."), ["pool"]);
  assert.deepEqual(read("The sludge settled in the pool."), ["settle"]);
  assert.deepEqual(read("The sludge never settled in the pool."), []);
});

test("the failure gets room before an earlier overview, without moving the opening or a shot's ID", () => {
  const sequence = (/** @type {number} */ start, /** @type {string[]} */ names) => ({
    scene:"deepWell", start, end:start+28, marks:[], holes:[], text:"", cues:names.map((a,i)=>({a, at:start+1+i*6}))
  });
  const setup=sequence(40,["casing","mud","cement","oil"]);
  const failure=sequence(79,["builds","rises","vent","jet"]);
  const r=applySequences(film(120),[setup,failure],{duration:120});
  whole(r.video,120);
  assert.equal(r.placed[0].id,"EX2");
  assert.ok(r.placed[0].seconds>=20);
  const hypothetical={...failure,cues:failure.cues.map(c=>({...c,ghost:true}))};
  assert.equal(applySequences(film(120),[setup,hypothetical],{duration:120}).placed[0].id,"EX1");
});

test("blowout, mud jet and ignition need separate evidence", () => {
  const read=(/** @type {string} */ line)=>actionsIn(wordSentences(say(line))[0],SCENES.deepWell).map(c=>c.a);
  assert.deepEqual(read("The well is blown out."),["vent"]);
  assert.deepEqual(read("Mud began shooting from the rig."),["jet"]);
  assert.deepEqual(read("The gas found a spark."),["blow"]);
  assert.deepEqual(read("The gas never spread across the rig."),[]);
});

test("a condition before a comma remains attached to the well reading", () => {
  const read = (/** @type {string} */ s) => actionsIn(wordSentences(say(s))[0], SCENES.deepWell);
  const example = read("If the seal fails, oil and gas leak in, and the pressure builds up.");
  assert.ok(example.length >= 2 && example.every(c => c.conditional));
  assert.ok(read("The pressure builds up.").every(c => !c.conditional));
  assert.equal(SCENES.deepWell.actions.leak.say, "Fluid enters the well");
});
