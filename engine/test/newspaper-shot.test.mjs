import assert from "node:assert/strict";
import test from "node:test";
import { HEADLINE_ZONE, altoLines, newspaperCrop, newspaperCropFilter, newspaperDateLine, parseAltoHeadline } from "../src/newspaper-shot.mjs";

/** One small ALTO page: a masthead, a headline, and a column under it. */
const ALTO = `<?xml version="1.0" encoding="UTF-8"?>
<alto xmlns="http://www.loc.gov/standards/alto/ns-v2#">
<Layout><Page ID="P1" PHYSICAL_IMG_NR="1" HEIGHT="10000" WIDTH="8000">
<PrintSpace HPOS="0" VPOS="0" WIDTH="8000" HEIGHT="10000">
<TextBlock HPOS="500" VPOS="300" WIDTH="7000" HEIGHT="1800" ID="b1">
<TextLine HPOS="1000" VPOS="300" WIDTH="5200" HEIGHT="420">
<String CONTENT="THE EVENING" HPOS="1000" VPOS="300" WIDTH="2400" HEIGHT="380" WC="0.97"/>
<String CONTENT="RECORD" HPOS="3500" VPOS="300" WIDTH="2700" HEIGHT="380" WC="0.96"/>
</TextLine>
<TextLine HPOS="700" VPOS="900" WIDTH="6600" HEIGHT="260">
<String CONTENT="THE VALLEY" HPOS="700" VPOS="900" WIDTH="1400" HEIGHT="230" WC="0.95"/>
<String CONTENT="IS DROWNED" HPOS="2200" VPOS="900" WIDTH="1500" HEIGHT="230" WC="0.95"/>
</TextLine>
<TextLine HPOS="700" VPOS="1400" WIDTH="6000" HEIGHT="90">
<String CONTENT="The waters came at night and took the town" HPOS="700" VPOS="1400" WIDTH="4200" HEIGHT="80" WC="0.9"/>
</TextLine>
</TextBlock></PrintSpace></Page></Layout></alto>`;

test("altoLines reads every text line with its type size and position", () => {
  const lines = altoLines(ALTO);
  assert.equal(lines.length, 3);
  assert.equal(lines[0].text, "THE EVENING RECORD");
  assert.equal(lines[0].font, 380);
  assert.deepEqual([lines[1].x, lines[1].y], [700, 900]);
});

test("the headline is the biggest type below the masthead, and the masthead is kept for the date line", () => {
  const h = parseAltoHeadline(ALTO);
  assert.ok(h);
  assert.equal(h.masthead, "THE EVENING RECORD");
  assert.equal(h.headline, "THE VALLEY IS DROWNED");
  assert.deepEqual(h.page, { width: 8000, height: 10000 });
  // 700..3700 across an 8000 page; 900 px down, measured from the page's own first line (300).
  assert.ok(Math.abs(h.box.x - 0.0875) < 0.001 && Math.abs(h.box.y - 0.06) < 0.001);
});

test("a page with no readable OCR keeps no headline (never a guess)", () => {
  assert.equal(parseAltoHeadline("<alto><Layout><Page WIDTH=\"10\" HEIGHT=\"10\"/></Layout></alto>"), null);
  assert.equal(parseAltoHeadline("not xml"), null);
});

test("the crop starts at the top of the page and reaches past the headline", () => {
  const h = parseAltoHeadline(ALTO);
  assert.ok(h);
  const crop = newspaperCrop(h.box, h.page.width, h.page.height);
  assert.ok(crop);
  assert.equal(crop.y, 0, "the masthead and the date line stay in the shot");
  assert.ok(crop.w > h.box.w * h.page.width, "the whole headline line is inside");
  assert.ok(crop.h > (h.box.y + h.box.h) * h.page.height, "the crop reaches past the headline");
  assert.ok(crop.x + crop.w <= h.page.width && crop.h <= h.page.height);
});

test("a crop the page cannot hold is refused, not drawn off the edge", () => {
  const crop = newspaperCrop({ x: 0.9, y: 0.5, w: 0.4, h: 0.2 }, 1000, 1000);
  assert.ok(crop);
  assert.ok(crop.x + crop.w <= 1000);
  assert.ok(crop.w >= 2 && crop.h >= 2);
  assert.equal(newspaperCrop({ x: 0, y: 0, w: 1, h: 1 }, 0, 0), null);
});

test("the ffmpeg filter cuts the close-up and never shrinks it below the film's width", () => {
  assert.equal(newspaperCropFilter({ x: 10, y: 0, w: 1200, h: 300 }), "crop=1200:300:10:0,scale=1920:-2:flags=lanczos");
  assert.equal(newspaperCropFilter({ x: 0, y: 0, w: 5000, h: 900 }, { minWidth: 1920, maxWidth: 3840 }), "crop=5000:900:0:0,scale=3840:-2:flags=lanczos");
});

test("the date line is the paper's own name and date, never an invented one", () => {
  assert.equal(newspaperDateLine({ newspaperName: "The Evening Record", newspaperDate: "May 31, 1889", pageNumber: 1 }), "The Evening Record, May 31, 1889, page 1");
  assert.equal(newspaperDateLine({}), "");
  assert.equal(HEADLINE_ZONE, 0.55);
});
