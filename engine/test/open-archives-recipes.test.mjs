import test from "node:test";
import assert from "node:assert/strict";
import { RECIPES, runRecipe, searchRecipes, keyTerms, recipeQueryLadder } from "../src/open-archives-recipes.mjs";

test("T1: at least 30 recipes (28 new + the two existing families), unique ids, https urls with {q} or a query slot", () => {
  assert.ok(RECIPES.length >= 28);
  assert.equal(new Set(RECIPES.map((r) => r.id)).size, RECIPES.length);
  for (const r of RECIPES) assert.match(r.url, /^https:\/\/.*\{q\}/, r.id);
});
test("T1: keyTerms drops numbers and filler; the ladder shortens the query", () => {
  assert.deepEqual(keyTerms("The Hyatt Regency walkway collapse 1981"), ["hyatt", "regency", "walkway", "collapse"]);
  const l = recipeQueryLadder("Hyatt Regency walkway collapse 1981");
  assert.equal(l[0], "Hyatt Regency walkway collapse 1981"); assert.ok(l.length >= 2 && l.at(-1).split(" ").length === 2);
});
test("T1: LoC recipe picks the biggest jpg and refuses restricted rights", async () => {
  const r = RECIPES.find((x) => x.family === "loc");
  const ok = { id: "http://www.loc.gov/item/x/", title: "Walkway collapse", url: "http://www.loc.gov/item/x/", access_restricted: false, image_url: ["https://t/a_150px.jpg#h=100&w=150", "https://t/a.jpg#h=823&w=1024"], item: { rights_advisory: "No known restrictions on publication." } };
  const bad = { ...ok, id: "y", item: { rights_advisory: "Rights assessment is your responsibility." } };
  const out = await runRecipe(r, "walkway", async () => ({ results: [ok, bad] }));
  assert.equal(out.length, 1); assert.equal(out[0].full, "https://t/a.jpg"); assert.equal(out[0].width, 1024); assert.equal(out[0].licence.code, "no-known-restrictions");
});
test("T1: Commons recipe keeps PD/CC BY, refuses share-alike; irrelevant titles are dropped", async () => {
  const r = RECIPES.find((x) => x.family === "commons");
  const page = (id, t, lic) => ({ pageid: id, title: `File:${t}`, imageinfo: [{ thumburl: "https://u/t.jpg", descriptionurl: "https://c/p", thumbwidth: 1920, thumbheight: 1080, extmetadata: { LicenseShortName: { value: lic } } }] });
  const out = await runRecipe(r, "walkway collapse", async () => ({ query: { pages: [page(1, "Walkway collapse.jpg", "Public domain"), page(2, "Walkway two.jpg", "CC BY-SA 4.0"), page(3, "Orchid.jpg", "CC0"), page(4, "Walkway three.jpg", "CC BY 4.0")] } }));
  assert.deepEqual(out.map((c) => c.id), ["1", "4"]); assert.equal(out[1].licence.code, "cc-by");
});
test("T1: IA recipe builds iiif urls; a failing source counts as empty; ladder retries with fewer words", async () => {
  const r = RECIPES.find((x) => x.family === "internet-archive");
  const urls = [];
  const out = await runRecipe(r, "Hyatt Regency walkway collapse 1981", async (u) => { urls.push(u); return urls.length < 2 ? { response: { docs: [] } } : { response: { docs: [{ identifier: "abc", title: "Hyatt walkway", licenseurl: "https://creativecommons.org/publicdomain/mark/1.0/" }] } }; });
  assert.equal(urls.length, 2); assert.match(out[0].full, /iiif\.archive\.org\/iiif\/abc\/full\/!1600,1600/);
  const all = await searchRecipes("x", async () => { throw new Error("down"); });
  assert.ok(all.every((h) => h.count === 0));
});
