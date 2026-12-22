import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chooseProofs, drawProof, findReports, isClaim, matchClaim, parseDjvuXml, proofFrame, publicDomain } from "./proof-pages.mjs";

const word = (x1, y1, x2, y2, t) => `<WORD coords="${x1},${y2},${x2},${y1}">${t}</WORD>`;
const XML = `<DjVuXML><BODY>
<OBJECT data="file://a.djvu" height="3300" type="image/x.djvu" width="2550" usemap="a_0001.djvu"><HIDDENTEXT><PAGECOLUMN><REGION><PARAGRAPH>
<LINE>${word(200, 300, 500, 340, "INTRODUCTION")}</LINE></PARAGRAPH></REGION></PAGECOLUMN></HIDDENTEXT></OBJECT>
<OBJECT data="file://b.djvu" height="3300" type="image/x.djvu" width="2550" usemap="a_0002.djvu"><HIDDENTEXT><PAGECOLUMN><REGION><PARAGRAPH>
<LINE>${word(200, 1500, 400, 1540, "The")}${word(420, 1500, 700, 1540, "Panel")}${word(720, 1500, 1100, 1540, "concludes")}${word(1120, 1500, 1300, 1540, "that")}</LINE>
<LINE>${word(200, 1560, 600, 1600, "internal")}${word(620, 1560, 900, 1600, "erosion")}${word(920, 1560, 1100, 1600, "piping")}${word(1120, 1560, 1300, 1600, "of")}${word(1320, 1560, 1500, 1600, "the")}${word(1520, 1560, 1800, 1600, "core")}</LINE>
<LINE>${word(200, 1620, 600, 1660, "began")}${word(620, 1620, 700, 1660, "on")}${word(720, 1620, 900, 1660, "June")}${word(920, 1620, 1000, 1660, "5,")}${word(1020, 1620, 1200, 1660, "1976")}</LINE>
</PARAGRAPH></REGION></PAGECOLUMN></HIDDENTEXT></OBJECT></BODY></DjVuXML>`;

test("the archive OCR file gives each page's size and its lines with their boxes", () => {
  const pages = parseDjvuXml(XML);
  assert.equal(pages.length, 2);
  assert.deepEqual([pages[1].index, pages[1].width, pages[1].height, pages[1].lines.length], [1, 2550, 3300, 3]);
  assert.deepEqual(pages[1].lines[0].box, { x1: 200, y1: 1500, x2: 1300, y2: 1540 });
  assert.equal(pages[1].lines[1].text, "internal erosion piping of the core");
});

test("a spoken claim is matched to the page lines that say it; a number said must be on the page", () => {
  const pages = parseDjvuXml(XML);
  const m = matchClaim("The panel concluded that internal erosion, piping of the core, began on June 5, 1976.", pages);
  assert.ok(m);
  assert.equal(m?.page, 1);
  assert.ok((m?.numbers ?? 0) >= 1);
  assert.equal(matchClaim("Internal erosion piping of the core began in 1980.", pages), null, "the wrong year is never proof");
  assert.equal(matchClaim("The weather was fine.", pages), null);
  assert.equal(isClaim("It killed 11 people."), true);
  assert.equal(isClaim("The valley was quiet."), false);
  assert.equal(isClaim("Why build a dam that failed the first time it held water?"), false, "a question is a hook, not a claim");
});

test("at most a few proof pages, never two close together", () => {
  const pages = parseDjvuXml(XML);
  const line = "The panel concluded that internal erosion piping of the core began on June 5 1976";
  const shots = [{ id: "SC1-1", text: line, start: 10 }, { id: "SC2-1", text: line, start: 40 }, { id: "SC9-1", text: line, start: 400 }];
  assert.deepEqual(chooseProofs(shots, pages).map((x) => x.shot.id), ["SC1-1", "SC9-1"]);
});

test("the page window is 16:9 around the passage and the mark sits on it", () => {
  const f = proofFrame({ width: 2550, height: 3300 }, { x1: 200, y1: 1500, x2: 1300, y2: 1600 });
  assert.equal(f.crop.w, 2550);
  assert.equal(f.crop.h, Math.round(2550 * 9 / 16));
  assert.ok(f.crop.y <= 1500 && f.crop.y + f.crop.h >= 1600);
  assert.ok(f.mark.y > 0.3 && f.mark.y < 0.6 && f.mark.w > 0.4);
});

test("only public-domain records: federal collections or a public-domain licence; NC/ND/SA or reserved rights never", () => {
  assert.equal(publicDomain({ metadata: { collection: ["usgovernmentdocuments"] } }), true);
  assert.equal(publicDomain({ metadata: { collection: ["texts"], licenseurl: "http://creativecommons.org/publicdomain/mark/1.0/" } }), true);
  assert.equal(publicDomain({ metadata: { collection: ["fedlink"], licenseurl: "https://creativecommons.org/licenses/by-nc/4.0/" } }), false);
  assert.equal(publicDomain({ metadata: { collection: ["americana"], rights: "All rights reserved" } }), false);
  assert.equal(publicDomain({ metadata: { collection: ["americana"] } }), false);
});

test("reports are searched by the subject and kept only when public domain with an OCR file", async () => {
  /** @type {string[]} */
  const asked = [];
  const get = async (/** @type {string} */ u) => {
    asked.push(u);
    if (u.includes("advancedsearch")) return JSON.stringify({ response: { docs: [{ identifier: "failureoftetonda00unit" }, { identifier: "someonesbook" }] } });
    if (u.endsWith("failureoftetonda00unit")) return JSON.stringify({ metadata: { title: "Failure of Teton Dam", date: "1976", collection: ["usgovernmentdocuments"] }, files: [{ name: "failureoftetonda00unit_djvu.xml", size: "900000" }] });
    return JSON.stringify({ metadata: { collection: ["americana"] }, files: [{ name: "x_djvu.xml", size: "10" }] });
  };
  const got = await findReports("Teton Dam", get);
  assert.deepEqual(got.map((r) => [r.id, r.xml, r.year]), [["failureoftetonda00unit", "failureoftetonda00unit_djvu.xml", "1976"]]);
  assert.match(decodeURIComponent(asked[0]), /"Teton" AND "Dam"/);
});

const HAS_FFMPEG = spawnSync("ffmpeg", ["-version"]).status === 0;

test("a proof picture is drawn at film size with the passage lit and the source written", { skip: !HAS_FFMPEG }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "proof-"));
  const page = join(dir, "page.jpg");
  // A scan at a smaller size than the OCR page, as the book reader serves it.
  assert.equal(spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=white:s=1275x1650", "-frames:v", "1", page]).status, 0);
  const out = await drawProof({ image: page, out: join(dir, "proof.jpg"), page: { width: 2550, height: 3300 }, box: { x1: 200, y1: 1500, x2: 1300, y2: 1600 }, source: "Source: Failure of Teton Dam (1976), p. 2" });
  assert.ok(existsSync(out));
  const size = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", out], { encoding: "utf8" }).stdout.trim();
  assert.equal(size, "1920x1080");
  // The lit passage is yellow-ish: blue lower than red at its centre.
  const f = proofFrame({ width: 2550, height: 3300 }, { x1: 200, y1: 1500, x2: 1300, y2: 1600 });
  const px = spawnSync("ffmpeg", ["-v", "error", "-i", out, "-vf", `format=rgb24,crop=2:2:${Math.round((f.mark.x + f.mark.w / 2) * 1920)}:${Math.round((f.mark.y + f.mark.h / 2) * 1080)}`, "-f", "rawvideo", "-"], { encoding: "buffer" }).stdout;
  assert.ok(px[0] > 200 && px[2] < 200, `rgb ${[...px].join(",")}`);
});

test("the report's own common words prove nothing: a line matched only by them is not proof", () => {
  const filler = (/** @type {number} */ i) => `<OBJECT height="3300" width="2550"><HIDDENTEXT><LINE>${word(100, 100, 400, 140, "dam")}${word(420, 100, 700, 140, "water")}${word(720, 100, 900, 140, "reservoir")}${word(920, 100, 1100, 140, `p${i}`)}</LINE></HIDDENTEXT></OBJECT>`;
  const xml = `<DjVuXML>${Array.from({ length: 10 }, (_, i) => filler(i)).join("")}<OBJECT height="3300" width="2550"><HIDDENTEXT><LINE>${word(100, 100, 300, 140, "first")}${word(320, 100, 500, 140, "time")}${word(520, 100, 700, 140, "dam")}${word(720, 100, 900, 140, "water")}${word(920, 100, 1100, 140, "reservoir")}${word(1120, 100, 1300, 140, "stood")}</LINE></HIDDENTEXT></OBJECT></DjVuXML>`;
  const pages = parseDjvuXml(xml);
  assert.equal(matchClaim("The dam held water in its reservoir for the first time", pages), null);
});
