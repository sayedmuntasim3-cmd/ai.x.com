import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { whyRefused } from "../../render/named-drawings.mjs";
import { replay } from "../../scripts/check-visuals.mjs";

const level = (/** @type {any} */ g, word = "rose") => ({ scene: "gLevel", actions: [{ a: "up", word }], g });

test("a named drawing shows only what the sentence or the facts say", () => {
  const s = "The river rose fourteen feet in one night.";
  assert.equal(whyRefused(level({ value: "fourteen feet", water: "River" }), s, ""), "");
  assert.match(whyRefused(level({ value: "forty feet" }), s, ""), /not in the sentence or the facts/);
  assert.equal(whyRefused(level({ value: "forty feet" }), s, "Crest: forty feet."), "");
  assert.match(whyRefused(level({}, "climbed"), s, ""), /not in the sentence/);
  assert.match(whyRefused(level({}), "The river never rose.", ""), /denied/);
  assert.match(whyRefused(level({}), "Imagine the river rose in one night.", ""), /comparison/);
  assert.match(whyRefused({ scene: "gSize", actions: [{ a: "show", word: "tall" }], g: { value: "fifty feet", feet: 80 } }, "The tank was fifty feet tall.", ""), /number 80/);
  assert.match(whyRefused({ scene: "riverRoads", actions: [{ a: "x", word: "river" }] }, s, ""), /no general scene/);
});

test("the film draws the named line, and a film without a list is unchanged", () => {
  const script = `${"The crew waited by the old stone house all morning. ".repeat(12)}The river rose fourteen feet in one night. ${"They went home and slept. ".repeat(8)}`;
  const plain = replay(script), named = replay(script, { drawings: [{ quote: "The river rose fourteen feet", ...level({ value: "fourteen feet" }) }] });
  assert.equal(named.refused.length, 0);
  assert.ok(named.general.some((g) => g.scene === "gLevel" && g.facts.g.value === "fourteen feet"));
  assert.deepEqual(replay(script, { drawings: [] }).general, plain.general);
});

test("every saved visuals file's drawings pass the check", () => {
  for (const dir of ["v5", "v6"]) {
    const root = new URL(`../../docs/voices/${dir}/`, import.meta.url);
    for (const f of readdirSync(root).filter((x) => x.endsWith(".visuals.json"))) {
      const base = f.replace(".visuals.json", ""), plan = JSON.parse(readFileSync(new URL(f, root), "utf8"));
      if (!plan.drawings) continue;
      const facts = (() => { try { return readFileSync(new URL(`${base}.facts.md`, root), "utf8"); } catch { return ""; } })();
      const r = replay(readFileSync(new URL(`${base}.txt`, root), "utf8"), { never: plan.never, drawings: plan.drawings, facts });
      assert.deepEqual(r.refused, [], f);
    }
  }
});
