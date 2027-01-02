import { test } from "node:test";
import assert from "node:assert/strict";
import { EXPLAIN_SCENE, SCENES } from "./explain-scenes.mjs";

test("a scene's early return never skips the camera: a finished drawing keeps moving", () => {
  const data = { scene: "gDate", sequence: "EX1", span: 12, shots: [{ from: 0, to: 12, x: 800, y: 450, z: 1 }], cues: [{ a: "at", at: 0 }], offset: 0,
    g: { year: 1900, events: [{ year: 1900, share: 13, at: 0 }, { year: 1920, share: 18, at: 3 }] } };
  assert.ok(SCENES.gDate.draw.includes("return"), "the case this guards");
  const html = EXPLAIN_SCENE.html(data, { width: 1920, height: 1080, fps: 30, seconds: 12, bar: 0 }, false);
  assert.ok(html.includes(`(()=>{${SCENES.gDate.draw}})();`), "the scene's code is a function of its own");
});
