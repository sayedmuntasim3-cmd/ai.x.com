import test from "node:test";
import assert from "node:assert/strict";

test("a plain card has a slow light moving behind its words, a different one for each card", async () => {
  const { livingCard } = await import("./render-film.mjs");
  const a = livingCard("S012", 1920, 1080, 30);
  const b = livingCard("S013", 1920, 1080, 30);
  assert.equal(a.input[3].startsWith("gradients=s=192x108:r=30:"), true, "drawn small, so it costs about what the flat card did");
  assert.notEqual(a.input[3], b.input[3], "two cards in a row do not share one pattern");
  assert.deepEqual(livingCard("S012", 1920, 1080, 30), a, "the same card draws the same way every render");
  assert.ok(a.filters.includes("scale=1920:1080:flags=bicubic"), "blown up to the film's size");
});

test("the real cold-open step persists unresolved source-phase evidence for the critic and clears repaired shots",async()=>{
  const {applyColdOpen}=await import("./render-film.mjs");
  const t={fps:30,video:[{id:"SC004-1",start:28.9,end:34.5,frames:168,type:"clip",url:"https://upload.wikimedia.org/prado.jpg",sourceTitle:"Prado Dam",sourcePageUrl:"https://loc.gov/item/prado",licence:"PD",still:true}],captions:[{start:0,end:4,text:"In April 1973, a wall fell."},{start:28.8,end:34.8,text:"The dam shook; the foreman felt the vibration."}]};
  await applyColdOpen(t,{topic:"old-river-control",bank:[]},()=>{});
  assert.equal(t.hookPhaseUnverified.length,1);
  assert.equal(t.hookPhaseUnverified[0].id,"SC004-1");
  assert.ok(t.notes.some(s=>s.includes("remain unverified")));
  const evidence={id:"actual-shaking",title:"Engineers recording the shaking of the Old River Low Sill structure from inside a van, April 1973",url:"https://upload.wikimedia.org/shaking.jpg",kind:"photo",licence:"Public domain",sourcePageUrl:"https://erdc-library.erdc.dren.mil/items/81b728f7-8821-4ef8-e053-411ac80adeb3"};
  await applyColdOpen(t,{topic:"old-river-control",bank:[evidence]},()=>{});
  assert.deepEqual(t.hookPhaseUnverified,[]);
  assert.equal(t.video[0].url,evidence.url);
});
