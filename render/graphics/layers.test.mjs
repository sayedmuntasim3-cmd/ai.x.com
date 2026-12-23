import assert from "node:assert/strict";
import test from "node:test";
import {voiceScenes} from "./voice-scenes.mjs";
import {layerEvents,layers} from "./layers.mjs";
import {layoutReport} from "./animation-fx-qc.mjs";
import {normMechanism} from "./motion-kit.mjs";

test("all layer programmes fit the motion kit and use a reveal",()=>{
  for(const [kind,,title,outcome] of layerEvents){
    const data=layers({kind,title,outcome});
    assert.ok(normMechanism(data).reveal);
    assert.ok(layoutReport(data).ok,kind);
  }
});
test("rock flow, transfer and filters stay distinct",()=>{
  const scenes=text=>voiceScenes([{text,start:0,end:4}]);
  assert.equal(scenes("Water moves through cracked rock.")[0].kind,"joint-flow");
  assert.equal(scenes("The walls held some of the weight.")[0].kind,"arching");
  assert.equal(scenes("The core was protected by layers of sand and gravel.")[0].kind,"filter");
  assert.deepEqual(scenes("The core was not protected by layers of sand and gravel."),[]);
  assert.deepEqual(scenes("Hydraulic fracturing might explain the crack."),[]);
});
