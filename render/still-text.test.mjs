import test from "node:test";
import assert from "node:assert/strict";
import { blurGraph, CREDIT_WORDS, creditLines, stillTextAction } from "./still-text.mjs";

const line = (text, y, h = 0.03) => ({ text, box: { x: 0.05, y, w: 0.5, h } });

test("credit words: archives, stock sites, licences and copyright lines; a subject's own words are not credits", () => {
  for (const t of ["Wikimedia Commons", "© Getty Images", "Photo: Jane Doe", "Photo by Bob", "Courtesy of USBR", "CC BY 2.0", "shutterstock", "www.alamy.com", "Public domain", "Credit: NASA", "(c) 1976 AP"]) assert.ok(CREDIT_WORDS.test(t), t);
  for (const t of ["TETON DAM", "DEEPWATER HORIZON", "DANGER", "Bureau of Reclamation", "1976", "EXIT", "Mississippi River"]) assert.ok(!CREDIT_WORDS.test(t), t);
});

test("a credit line under the photograph is cut away, the rest of the picture kept", () => {
  const credits = creditLines([line("TETON DAM", 0.4), line("Photo: USBR / Wikimedia Commons", 0.93)]);
  assert.equal(credits.length, 1);
  const a = stillTextAction(credits);
  assert.equal(a.action, "crop");
  assert.deepEqual(a.crop, { x: 0, y: 0, w: 1, h: 0.915 });
});

test("a stamp at the top is cut away from the top", () => {
  const a = stillTextAction(creditLines([line("Getty Images", 0.02)]));
  assert.equal(a.action, "crop");
  assert.equal(a.crop.y, 0.065);
});

test("a watermark across the middle refuses the picture; so does text at both edges that leaves too little", () => {
  assert.equal(stillTextAction(creditLines([line("shutterstock", 0.48)])).action, "refuse");
  assert.equal(stillTextAction(creditLines([line("© Alamy", 0.25), line("www.alamy.com", 0.74)])).action, "refuse");
});

test("no credit text: the picture is kept as it is", () => {
  assert.deepEqual(stillTextAction(creditLines([line("TETON DAM", 0.9)])), { action: "keep" });
  assert.deepEqual(stillTextAction([]), { action: "keep" });
});

test("a credit line with no spare picture is blurred in place: one crop and one overlay per line, inside the picture", () => {
  const a = stillTextAction(creditLines([line("shutterstock", 0.48)]));
  assert.equal(a.action, "refuse");
  assert.equal(a.boxes.length, 1);
  const g = blurGraph([{ x: 0.98, y: 0.5, w: 0.1, h: 0.05 }, { x: 0.2, y: 0.9, w: 0.3, h: 0.04 }]);
  assert.equal((g.match(/boxblur/g) ?? []).length, 2);
  assert.equal((g.match(/overlay/g) ?? []).length, 2);
  assert.ok(!/\[o1\]$/.test(g), "the last overlay is the graph's output");
  assert.ok(!/crop=trunc\(iw\*0\.(0[0-9]{3})\/2\)\*2:trunc\(ih\*0\.0000/.test(g));
  assert.equal(blurGraph([]), "");
});
