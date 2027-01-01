import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { SCENES, EXPLAIN_SCENE } from "./explain-scenes.mjs";
import { planSequences } from "./explain-sequences.mjs";

const VOICES = new URL("../docs/voices/", import.meta.url).pathname;
const files = (/** @type {string} */ dir) => /** @type {string[]} */ (readdirSync(dir, { recursive: true })).filter((f) => f.endsWith(".txt")).map((f) => join(dir, f));
/** A script as spoken words. @param {string} text */
const spoken = (text) => { let t = 40; return text.replace(/^#.*$/gm, "").replace(/\[[^\]]*\]/g, "").split(/\s+/).filter(Boolean).map((w) => { const start = t; t += 0.36 + (/[.!?]$/.test(w) ? 0.5 : 0); return { text: w, start, end: start + 0.34 }; }); };
const plan = (/** @type {string} */ text) => planSequences(spoken(text), { topic: "" });
const cues = (/** @type {any[]} */ q, /** @type {string} */ scene) => q.filter((x) => x.scene === scene).flatMap((x) => x.cues.map((/** @type {any} */ c) => c.a));

// Which stories may be drawn by which new scene. A script of any other story must never get it.
/** @type {Record<string, RegExp>} */
const STORY = {
  cantileverBridge: /skyway/i, greenConcrete: /willow/i, wasteDam: /buffalo/i, deckTower: /surfside|champlain/i,
  pluggedArch: /johnstown/i, damCrest: /johnstown/i, shearRam: /deepwater/i, crackedRock: /teton/i,
  riverRoads: /old-river/i, guideWall: /old-river/i, saltWedge: /old-river/i,
};
const NEW = Object.fromEntries(Object.keys(STORY).map((k) => [k, SCENES[k]]));
const LONG = /30-length|31-length/; // one story told at two lengths

/** Our own Buffalo Creek narration, from the waste pile to the breach: longer than one drawing may last. */
const WASTE = "Above Saunders, a coal company was washing coal. Washing leaves waste behind. Some of it is rock and shale. Some of it is fine coal, mixed with water into a black sludge. Every day, trucks dumped about one thousand tons of that waste across a side valley called Middle Fork. At first it was only a pile. So how did a pile become a dam? Then water collected behind the pile, and the company began to use it. The sludge settled in the pool, and the clear water went back to the plant. So the workers built a second bank farther up the valley, and then a third. They called the third one Dam Number Three. Keep your eye on what was under it. Dam Number Three did not stand on rock. Its two ends touched the hillsides, but its middle stood on old sludge. The United States Geological Survey later estimated that the sludge beneath it was about fifty feet deep. Someone had already seen the danger. In nineteen sixty-six, a government geologist inspected the first waste bank at Saunders. He found it was stable against a large slide. But he warned that the lake behind it could overflow and wash part of it away. After that, the banks kept growing. A safe dam needs a way to let water out. That is called a spillway. Dam Number Three had no real spillway. It had one pipe, twenty-four inches wide, set high in the dam. Then it rained. From February twenty-fourth to February twenty-sixth, nineteen seventy-two, about three point seven inches fell. That was not a record storm. In that part of West Virginia, rain like that comes about once every two years. Behind the dam the water rose. Early that Saturday it was within one foot of the top. What was happening inside the dam? Water was soaking into the coal waste. The wet waste became heavier and weaker. Underneath, water was also moving through the sludge, and it was carrying material away. The front of the dam began to slump. The top sank, the water found the low place, and the dam opened.";

test("every new scene is registered and every action has a place to look at", () => {
  for (const [k, s] of Object.entries(NEW)) {
    assert.ok(s, `${k} is not registered`);
    for (const [a, x] of Object.entries(s.actions)) {
      const [cx, cy, z] = x.focus;
      assert.ok(cx >= 0 && cx <= 1600 && cy >= 0 && cy <= 900 && z >= 1 && z <= 2.5, `${k}.${a} looks off the drawing`);
    }
  }
});

test("a new scene is drawn only for the story that says its mechanism", () => {
  const seen = new Set();
  for (const f of files(VOICES)) for (const q of plan(readFileSync(f, "utf8"))) {
    if (!STORY[q.scene]) continue;
    seen.add(q.scene);
    assert.ok(STORY[q.scene].test(basename(f)) || LONG.test(f), `${q.scene} was drawn in ${basename(f)}`);
  }
  assert.ok(seen.size >= 7, [...seen].join(" "));
});

test("a story longer than one drawing keeps its climax: the breach is drawn, not cut off by the limit", () => {
  const q = plan(WASTE).filter((x) => x.scene === "wasteDam");
  assert.ok(q.every((x) => x.end - x.start <= 60));
  assert.equal(cues(q, "wasteDam").at(-1), "breach");
});

test("the side a block broke from is the side that goes, in the valley view", () => {
  const text = (/** @type {string} */ side) => `This is the story of a dam in a canyon. When the reservoir was full, water pressed into the canyon walls. On the east side, the rock soaked up the water. The dam sat against an old landslide. Part of the old landslide began to move. Then a great block broke from the ${side} end of the dam. The water blasted through. The whole dam came apart in moments.`;
  const east = plan(text("east")).find((x) => x.scene === "damAcrossValley"), west = plan(text("west")).find((x) => x.scene === "damAcrossValley");
  assert.ok(east && west);
  assert.notEqual(Boolean(east.flip), Boolean(west.flip));
});

test("a new scene's page is one script that parses", () => {
  for (const [k, s] of Object.entries(NEW)) {
    const A = Object.keys(s.actions);
    const html = EXPLAIN_SCENE.html({ scene: k, sequence: "EX1", span: A.length * 4, offset: 0, cues: A.map((a, i) => ({ a, at: i * 4 })), shots: [{ from: 0, to: A.length * 4, x: 800, y: 450, z: 1 }], sides: ["West side", "East side"] }, { width: 960, height: 540, seconds: 8, fps: 30 });
    const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.ok(js.length >= 1, k);
    for (const x of js) assert.doesNotThrow(() => new Function(x), k);
  }
});
