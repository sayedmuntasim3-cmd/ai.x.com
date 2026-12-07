import assert from "node:assert/strict";
import test from "node:test";
import { djvuFigurePages, reportFigureCaption, reportFigureAssets, reportPageUrl, REPORT_ARCHIVE } from "../src/archive-report.mjs";
import { bankSeedFromPack } from "../src/topic-banks.mjs";

const XML = `<DjVuXML><BODY>
<OBJECT usemap="scan_0001.djvu"><HIDDENTEXT><LINE><WORD>A</WORD><WORD>title</WORD><WORD>page</WORD></LINE></HIDDENTEXT></OBJECT>
<OBJECT usemap="scan_0008.djvu"><HIDDENTEXT>
<LINE><WORD>Page</WORD><WORD>35</WORD></LINE>
<LINE><WORD>Figure</WORD><WORD>3.1</WORD><WORD>Plan</WORD><WORD>showing</WORD><WORD>outline</WORD><WORD>of</WORD><WORD>tower</WORD><WORD>section.</WORD></LINE>
</HIDDENTEXT></OBJECT>
<OBJECT usemap="scan_0009.djvu"><HIDDENTEXT>
<LINE><WORD>The</WORD><WORD>report</WORD><WORD>refers</WORD><WORD>to</WORD><WORD>Figure</WORD><WORD>3.2</WORD><WORD>above.</WORD></LINE>
</HIDDENTEXT></OBJECT>
<OBJECT usemap="scan_0010.djvu"><HIDDENTEXT>
<LINE><WORD>Figure</WORD><WORD>3.11</WORD><WORD>Elevation</WORD><WORD>of</WORD><WORD>typical</WORD><WORD>box</WORD><WORD>beam-hanger</WORD><WORD>rod</WORD><WORD>assembly.</WORD></LINE>
</HIDDENTEXT></OBJECT>
</BODY></DjVuXML>`;

test("a figure caption is the report's own line, numbered", () => {
  assert.deepEqual(reportFigureCaption("Figure 3.11 Elevation of typical box beam-hanger rod assembly."), { figure: "3.11", caption: "Elevation of typical box beam-hanger rod assembly." });
  assert.equal(reportFigureCaption("Page 35 Figure 3.1 Plan showing outline of tower section."), null);
  assert.equal(reportFigureCaption("see Figure 3.2 above"), null);
});

test("only the pages that print a caption line are figure pages, in scan order", () => {
  assert.deepEqual(djvuFigurePages(XML).map((r) => [r.page, r.figure]), [[7, "3.1"], [9, "3.11"]]);
});

test("a figure page is a public-domain bank asset with the report's caption and the agency's credit", () => {
  const seed = REPORT_ARCHIVE["hyatt-regency-walkway"];
  const assets = reportFigureAssets(XML, seed, { id: "hyatt-regency-walkway", title: "Hyatt Regency walkway collapse", place: "Kansas City" });
  assert.equal(assets.length, 2);
  const first = assets[0];
  assert.equal(first.title, "Figure 3.1");
  assert.equal(first.caption, "Plan showing outline of tower section.");
  assert.equal(first.licence, "PUBLIC-DOMAIN");
  assert.equal(first.bankTrusted, true);
  assert.equal(first.source, "report-archive");
  assert.match(first.fileUrl, /investigationofk143mars\/page\/n7_w1200\.jpg$/);
  assert.ok(first.width >= 1280);
  assert.match(first.credit, /National Bureau of Standards/);
  assert.ok(first.categories.includes("Hyatt Regency walkway collapse"));
  assert.equal(reportPageUrl("abc", 2), "https://archive.org/download/abc/page/n2_w1200.jpg");
});

test("the report keeps at most its seed's limit of figures", () => {
  const seed = { ...REPORT_ARCHIVE["hyatt-regency-walkway"], limit: 1 };
  assert.equal(reportFigureAssets(XML, seed, { id: "hyatt-regency-walkway", title: "Hyatt" }).length, 1);
});

test("a topic pack becomes a bank seed: its own title, aliases, place and numbers", () => {
  const seed = bankSeedFromPack({
    slug: "new-topic",
    title: "A New Disaster",
    mapPoint: { label: "Somewhere" },
    keyNumbers: [{ value: "12", text: "twelve people" }],
    shotScript: { title: "The New Disaster", aliases: ["new disaster"], places: ["Somewhere, USA"] },
  });
  assert.equal(seed.id, "new-topic");
  assert.equal(seed.title, "A New Disaster");
  assert.ok(seed.aliases.includes("new disaster"));
  assert.equal(seed.place, "Somewhere");
  assert.ok(seed.things.some((t) => /twelve people/.test(t)));
});
