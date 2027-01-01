import test from "node:test";
import assert from "node:assert/strict";
import { archiveRows, captionsOf, figuresOn, isEventReport, mendWords, nistRows, oneOfEach, pagesOfText, photoBoxes, readPgm, splitAt, usgsRows } from "./bank-reports.mjs";

const creek = { title: "Buffalo Creek flood", year: "1972", place: "Saunders, West Virginia" };
const tower = { title: "Willow Island disaster", year: "1978", place: "Willow Island, West Virginia" };

test("the event's own report is taken, a namesake's and a later book are not", () => {
  assert.ok(isEventReport({ title: "West Virginia's Buffalo Creek flood: A study of the hydrology and engineering geology", year: 1972 }, creek));
  assert.ok(isEventReport({ title: "Investigation of construction failure of reinforced concrete cooling tower at Willow Island, WV", year: 1982 }, tower));
  assert.ok(!isEventReport({ title: "Flood Plain Information, Buffalo Creek, New York in the Towns of Elma and Marilla", year: 1971 }, creek));
  assert.ok(!isEventReport({ title: "Post-fire flood chronology in the Buffalo Creek watershed, Colorado", year: 1976 }, creek));
  assert.ok(!isEventReport({ title: "Buffalo Creek flood remembered", year: 1999 }, creek));
  assert.ok(!isEventReport({ title: "Igneous rocks of the Fish Creek Mountains", year: 1974 }, creek));
  assert.ok(!isEventReport({ title: "Buffalo Creek flood", year: 1972 }, { title: "Buffalo Creek flood", year: "" }), "no year, no certainty");
});

test("the catalogues' answers become rows; only a federal body's scan counts", () => {
  assert.equal(usgsRows({ records: [{ title: "A", publicationYear: "1972", indexId: "cir667", links: [{ type: { text: "Thumbnail" }, url: "t.jpg" }, { type: { text: "Document" }, url: "https://pubs.usgs.gov/circ/1972/0667/report.pdf" }] }] })[0].pdf, "https://pubs.usgs.gov/circ/1972/0667/report.pdf");
  assert.match(nistRows({ message: { items: [{ DOI: "10.6028/x", title: ["T"], published: { "date-parts": [[1982]] }, resource: { primary: { URL: "https://nvlpubs.nist.gov/a.pdf" } } }] } })[0].agency, /Bureau of Standards/);
  const rows = archiveRows({ response: { docs: [{ identifier: "a", title: "T", creator: ["Lew, H. S."], publisher: "National Bureau of Standards (U.S.)", pub_date: "1982-09-01" }, { identifier: "b", title: "T", creator: "Erikson, Kai", year: 1976 }] } });
  assert.deepEqual(rows.map((r) => [r.ia, r.year]), [["a", 1982]]);
});

test("one report under two numbers is one, with the archive's scan kept for its photographs", () => {
  const t = "Investigation of construction failure of reinforced concrete cooling tower at Willow Island";
  const one = oneOfEach([{ title: `${t}, West Virginia`, year: 1979, pdf: "a.pdf" }, { title: `${t}, WV`, year: 1982, pdf: "b.pdf" }, { title: `${t}, WV`, year: 1982, pdf: "", ia: "scan" }]);
  assert.equal(one.length, 1);
  assert.deepEqual([one[0].year, one[0].pdf, one[0].ia], [1982, "b.pdf", "scan"]);
});

const line = (text, x, y, w, h = 0.012, block = 0) => ({ text, x, y, w, h, block });
test("a caption is read, a sentence about a figure and a list of figures are not", () => {
  const c = captionsOf([line("Figure 3.1 shows the exterior view of the tower", 0.1, 0.1, 0.8), line("FIGURE 14.-Looking upstream at the left abutment of coal-", 0.1, 0.5, 0.5), line("waste dam No. 3.", 0.1, 0.515, 0.2)]);
  assert.deepEqual(c.map((x) => [x.number, x.caption]), [["14", "Looking upstream at the left abutment of coalwaste dam No. 3."]]);
  assert.equal(captionsOf([1, 2, 3, 4].map((n) => line(`Figure ${n}. A map of the valley ${n}`, 0.1, n / 10, 0.5))).length, 0);
});
test("FIGURE and its words read as two boxes on one line are one caption", () => {
  const xml = `<page width="100" height="100"><block xMin="1"><line xMin="10" yMin="50" xMax="18" yMax="52"><word>FIGURE</word></line></block><block xMin="2"><line xMin="20" yMin="50" xMax="70" yMax="52"><word>6.-Buffalo</word> <word>Creek</word> <word>area</word></line></block></page>`;
  assert.equal(captionsOf(pagesOfText(xml)[0].lines)[0].caption, "Buffalo Creek area");
});
test("a misread word is mended by the word the report prints often", () => {
  const counts = new Map([["jumpform", 40], ["formwork", 30], ["jurapform", 1]]);
  assert.equal(mendWords("Position of Jurapform Beams", counts), "Position of Jumpform Beams");
  assert.equal(mendWords("Concrete broken away", counts), "Concrete broken away");
});

/** A white page with lines of print on top and a toned photograph with a changing tone below. */
function page() {
  const w = 850, h = 1100, px = new Uint8Array(w * h).fill(245);
  for (let y = 100; y < 400; y += 16) for (let j = 0; j < 8; j += 1) for (let x = 100; x < 750; x += 1) if ((x >> 2) % 2) px[(y + j) * w + x] = 20;
  for (let y = 500; y < 850; y += 1) for (let x = 150; x < 700; x += 1) px[y * w + x] = 60 + ((x * 7 + y * 3) % 120);
  return { w, h, px };
}
test("print is not a photograph, a solid tone is, and it goes with the caption under it", () => {
  const img = page(), boxes = photoBoxes(img);
  assert.equal(boxes.length, 1);
  const [x, y, w, h] = boxes[0];
  assert.ok(Math.abs(x - 150 / 850) < 0.02 && Math.abs(y - 500 / 1100) < 0.02 && Math.abs(w - 550 / 850) < 0.03 && Math.abs(h - 350 / 1100) < 0.03, boxes[0].join());
  const f = figuresOn({ lines: [line("Figure 3.2 Top of Lift 27 Showing Jagged Edge", 0.2, 0.79, 0.5)] }, img);
  assert.deepEqual(f.map((v) => [v.number, v.photo]), [["3.2", true]]);
});
test("a box with a caption inside is cut there", () => {
  const parts = splitAt([0.1, 0.1, 0.8, 0.8], [[0.2, 0.5, 0.5, 0.01]]);
  assert.equal(parts.length, 2);
  assert.ok(parts[0][1] + parts[0][3] < 0.5 && parts[1][1] > 0.51);
});
test("a PGM is read", () => { const p = readPgm(Buffer.concat([Buffer.from("P5\n2 1\n255\n"), Buffer.from([1, 2])])); assert.deepEqual([p.w, p.h, ...p.px], [2, 1, 1, 2]); });
