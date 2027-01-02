import test from "node:test";
import assert from "node:assert/strict";
import { pressureWords } from "./explain-scenes-pressure.mjs";
import { passages } from "./explain-scenes-pressure-data.mjs";
import { EXPLAIN_SCENE, SCENES } from "./explain-scenes.mjs";

/** @param {string} text */
function sentence(text) {
  return { text, words: text.split(" ").map((text,i) => ({text,start:i*.37})) };
}

test("reviewed actions bind to a spoken word, including questions and the analogy", () => {
  for (const row of passages.flat()) {
    const s = sentence(String(row[0]));
    const cues = pressureWords(s);
    assert.equal(cues.length,row.length-1,s.text);
    for (const [i,c] of cues.entries()) {
      assert.equal(c.a,row[i+1][0]);
      assert.ok(Object.values(SCENES).some(scene=>scene.actions[c.a]));
      assert.equal(s.words.find(w=>w.start===c.at)?.text.replace(/[^a-z]/gi,"").toLowerCase(),row[i+1][1].toLowerCase());
    }
  }
});

test("unrelated, negated or untimed words do not trigger an incident", () => {
  for (const line of ["Gas did not reach the rig.", "The well was safe.", "No men died.", "Think of a bottle of milk."])
    assert.deepEqual(pressureWords(sentence(line)),[]);
  assert.deepEqual(pressureWords({text:"Then came gas.",words:[]}),[]);
});

test("another pressure description names the forces without case readings", () => {
  const cues = ["Oil and gas push up.", "Heavy drilling mud fills the well.", "The mud pushes back."]
    .flatMap(s=>pressureWords(sentence(s)));
  assert.deepEqual(cues.map(c=>c.a),["push","weight","counter"]);
  const html = EXPLAIN_SCENE.html({scene:"pressureSection",span:16,offset:0,cues,
    shots:[{from:0,to:16,x:800,y:450,z:1}]},{width:1600,height:900,seconds:16,fps:30});
  assert.ok(html.includes("window.__seek"));
});

test("each section renders all its actions on one seekable clock", () => {
  for (const [scene,definition] of Object.entries(SCENES)) {
    if (!scene.startsWith("pressure")) continue;
    const cues = Object.keys(definition.actions).map((a,i,all)=>({a,at:i*Math.min(1.5,29/all.length)}));
    const html = EXPLAIN_SCENE.html({scene,span:30,offset:0,cues,shots:[{from:0,to:30,x:800,y:450,z:1}]},
      {width:1600,height:900,seconds:30,fps:30});
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.equal(scripts.length,1);
    assert.doesNotThrow(()=>new Function(scripts[0][1]));
  }
});
