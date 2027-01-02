import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { CUTAWAYS, CUTAWAY_EVENT, cutawayClock, withCutaways } from "./cutaway-clips.mjs";
import { FAILURES, failureFilter, whyNoFailure } from "./failure-clips.mjs";
import { replay } from "../scripts/check-visuals.mjs";

const spec = (/** @type {string} */ id) => JSON.parse(readFileSync(new URL(`./cinema/failures/${id}.json`, import.meta.url), "utf8"));

test("eight cutaways: every row has its spec, its shots and the same clock as the renderer", () => {
  assert.equal(Object.keys(CUTAWAYS).length, 8);
  for (const [id, r] of Object.entries(CUTAWAYS)) {
    assert.deepEqual(spec(id).shots.map((/** @type {any} */ s) => s.id).sort(), Object.keys(r.shots).map((s) => (id === "cut-oil-well" && s === "layers" ? "layers" : s)).sort(), id);
    for (const s of spec(id).shots) assert.equal(s.seconds, r.seconds, id);
    assert.equal(/** @type {any} */ (FAILURES)[id], r);
  }
  assert.match(readFileSync(new URL("./cinema/cutaway.py", import.meta.url), "utf8"), new RegExp(`EVENT = ${CUTAWAY_EVENT}\\b`));
});

const one = (/** @type {string} */ scene, /** @type {string} */ text, /** @type {string} */ story) => withCutaways([{ scene }], [{ text }], `${story} ${text}`)[0].failure;

test("an unseen story of the same kind takes a cutaway by itself; another kind does not", () => {
  const line = "The water pushes on one side of it.";
  assert.deepEqual(one("gLevel", line, "The Vega Dam was a concrete gravity dam."), { sequence: "cut-concrete-dam", shot: "push" });
  assert.equal(one("gLevel", line, "The Vega Dam was an earth dam."), undefined);
  // a chain of eyebars is not a wire cable
  assert.equal(one("gHang", "The cables held the deck.", "It was an eyebar suspension bridge."), undefined);
  // the Deepwater film is left to its own pictures
  assert.equal(one("gWell", "They pumped cement around the casing.", "Deepwater Horizon drilled an oil well offshore."), undefined);
});

test("a moment of failure keeps its own drawing, and a shot is used once", () => {
  assert.equal(one("gHang", "Suspender cables snap one after another.", "A suspension bridge."), undefined);
  const told = [{ scene: "gHang" }, null, null, null, { scene: "gHang" }];
  const S = told.map(() => ({ text: "The main cables carry the deck." }));
  assert.equal(withCutaways(told, S, "A suspension bridge.").filter((t) => t?.failure).length, 1);
});

test("the change starts on the spoken word", () => {
  // a word 3 s into an 8 s drawing: the clip's 1.5 s lead-in takes 3 s
  assert.match(cutawayClock(3, 8, 6), /\*2\.00000,3\.000\/TB/);
  const f = failureFilter({ frames: 90, fps: 30, width: 1920, height: 1080 }, { span: 8, offset: 0, failure: { sequence: "cut-earth-dam" }, cues: [{ at: 3 }] }, 6);
  assert.match(f, /^setpts='if\(lt/);
});

test("seven scripts place cutaways, and no named one is refused", () => {
  let scripts = 0;
  for (const f of ["v5/22-old-river-control-v7", "v5/23-teton-dam-v7", "v5/24-johnstown-flood-v7", "v5/25-st-francis-dam-v7", "v6/13-oroville-dam-v7", "v6/16-i35w-bridge-v7", "v6/20-tacoma-narrows-v7"]) {
    const url = (/** @type {string} */ end) => new URL(`../docs/voices/${f}${end}`, import.meta.url);
    const plan = JSON.parse(readFileSync(url(".visuals.json"), "utf8"));
    const r = replay(readFileSync(url(".txt"), "utf8"), { never: plan.never, drawings: plan.drawings, facts: existsSync(url(".facts.md")) ? readFileSync(url(".facts.md"), "utf8") : "" });
    assert.deepEqual(r.refused, [], f);
    if (r.video.some((v) => String(v.graphic?.data?.failure?.sequence).startsWith("cut-"))) scripts += 1;
  }
  assert.equal(scripts, 7);
});

test("a cutaway named for a story of another kind is refused", () => {
  assert.match(whyNoFailure({ sequence: "cut-suspension-bridge", shot: "cable" }, "The cables held.", "", "It was an eyebar suspension bridge."), /suspension bridge/);
});
