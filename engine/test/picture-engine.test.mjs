/**
 * The picture engine (BIG-6 parts 2-3): the source order, the refusals by reason, the match measure, the
 * designed graphic of step 4, and the release rule (90 % matched, stock within the measured share).
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  EXACT_PICTURE_FLOOR, HOUSE_STOCK_SHARE, MATCH_FLOOR, PICTURE_STEPS, STOCK_ALLOWANCE, classOfPicture, distinctiveWords, graphicForLine, matchGate,
  namesLine, pictureAudit, refusalSummary, stepOfPicture, stockCeiling,
} from "../src/picture-engine.mjs";

const scene = (sc, narration, assets) => ({ sc, narration, assets });

test("which step gave a picture, from its source", () => {
  assert.equal(stepOfPicture({ source: "topic-bank" }), "topic-bank");
  assert.equal(stepOfPicture({ source: "wikimedia" }), "open-archive");
  assert.equal(stepOfPicture({ source: "loc" }), "open-archive");
  assert.equal(stepOfPicture({ source: "pexels" }), "stock");
  assert.equal(stepOfPicture({ source: "own-picture" }), "topic-bank");
  assert.equal(stepOfPicture(null), "designed-graphic", "a picture with no source is the film's own drawing");
  assert.deepEqual(PICTURE_STEPS.map((s) => s.id), ["script-beat", "topic-bank", "open-archive", "designed-graphic", "stock"]);
  assert.equal(classOfPicture({ source: "pexels" }), "stock");
  assert.equal(classOfPicture({ source: "loc" }), "event-archive");
});

test("does the picture name the line? A filler title never does", () => {
  // The measured failure: a European crane, rebar on a table, two workers, a garage, a tree.
  const line = "The walkway's hanger rod punched through the box beam.";
  assert.equal(namesLine({ title: "Silver Bridge eyebar chain, 1967" }, line), false, "another structure is not this line's subject");
  assert.equal(namesLine({ title: "Hanger rod connection, box beam detail" }, line), true);
  assert.equal(namesLine({ title: "Two workers in a garage" }, line), false);
  assert.equal(namesLine({ title: "Crane over a European city" }, line), false, "a generic crane is filler, not a match");
  assert.equal(namesLine({ title: "Stock video of a table" }, line), false);
  // A line that names nothing distinctive is not counted either way.
  assert.equal(namesLine({ title: "anything at all" }, "And then it was over."), null);
  // The eyes' own description counts when there is one.
  assert.equal(namesLine({ title: "IMG_0241.jpg", seen: "a broken hanger rod in a box beam" }, line), true);
  assert.ok(distinctiveWords(line).has("walkway"));
  assert.ok(!distinctiveWords(line).has("crane"), "a filler word is not distinctive");
});

test("refusals: why the candidates were refused, by reason and provider", () => {
  const rows = [
    { trace: [{ query: "a", provider: "wikimedia", outcome: "too-short", returned: 4, allowed: 1 }, { query: "b", provider: "pexels", outcome: "unreachable", returned: 2, allowed: 0 }] },
    { trace: [{ query: "c", provider: "loc", outcome: "none", returned: 0, allowed: 0 }, { query: "d", provider: "held", outcome: "reused", returned: 1, allowed: 1 }] },
  ];
  const r = refusalSummary(rows);
  assert.equal(r.returned, 7);
  assert.equal(r.allowed, 2);
  assert.equal(r.refused, 5);
  assert.equal(r.reasons[0].id, "too-short", "the biggest reason comes first");
  assert.equal(r.reasons.find((x) => x.id === "unreachable").count, 2);
  assert.match(r.reasons.find((x) => x.id === "too-short").why, /too short/);
  assert.equal(r.byProvider.pexels, 2);
  assert.equal(refusalSummary([]).refused, 0);
});

test("step 4: a designed graphic of the line's own facts, never a repeated clip", () => {
  assert.equal(graphicForLine("In 1978 and again in 1981 the walkway fell.").kind, "timeline");
  assert.equal(graphicForLine("It held 1,600 people that night.").kind, "number");
  assert.match(graphicForLine("It held 1,600 people that night.").text, /1,600 people/);
  assert.equal(graphicForLine('The board wrote "the design change doubled the load" in 1979.').kind, "quote");
  assert.equal(graphicForLine("The NTSB report blamed a single gusset plate.").kind, "document");
  assert.equal(graphicForLine("Water poured under the dam at the abutment.").kind, "map");
  const q = graphicForLine("A long line that says nothing in particular, and then keeps going on and on about it.");
  assert.equal(q.kind, "quote");
  assert.ok(q.text.split(" ").length <= 9);
});

test("the audit: matched share, stock share, and the graphic for a line with no picture", () => {
  const plan = [
    scene("SC0001", "The Hyatt Regency walkway hung from a single rod.", [{ source: "topic-bank", title: "Hyatt Regency atrium walkway, 1980" }]),
    scene("SC0002", "The hanger rod punched through the box beam.", [{ source: "pexels", title: "European crane over a city" }]),
    scene("SC0003", "Then the second walkway came down on 1,600 people.", []),
    scene("SC0004", "And then it was over.", [{ source: "wikimedia", title: "Atrium lobby, Kansas City" }]),
  ];
  const a = pictureAudit({ plan, targets: { stockShare: 0.1, visualFilms: 30 } });
  assert.equal(a.checked, 3, "a line that names nothing distinctive is not counted");
  assert.equal(a.matched, 1);
  assert.equal(a.share, 0.33);
  assert.equal(a.pictures, 2, "two pictures were chosen: the bank photo and the crane");
  assert.equal(a.stockShare, 0.5);
  assert.equal(a.steps["topic-bank"], 1);
  assert.equal(a.steps.stock, 1);
  assert.equal(a.steps["designed-graphic"], 1, "the line with no picture is counted as its designed graphic");
  assert.equal(a.graphics.length, 2, "the refused line and the empty line each ask for a graphic");
  assert.deepEqual(a.graphics.map((g) => g.kind).sort(), ["number", "quote"]);
  assert.equal(a.misses.length, 2);
  assert.equal(a.misses[0].sc, "SC0002");
  assert.equal(a.stockCeiling, 0.2, "the measured 10 % + 10 points");
});

test("the gate: 90 % matched (the one picture floor), stock within the measured share + 10 points, never looser", () => {
  assert.equal(MATCH_FLOOR, 0.9);
  assert.equal(MATCH_FLOOR, EXACT_PICTURE_FLOOR, "one number for one rule");
  assert.equal(STOCK_ALLOWANCE, 0.1);
  const good = matchGate({ share: 0.92, stockShare: 0.1, checked: 50, targets: { stockShare: 0.1, visualFilms: 30 } });
  assert.equal(good.pass, true);
  const badMatch = matchGate({ share: 0.89, stockShare: 0.1, checked: 50, targets: { stockShare: 0.1, visualFilms: 30 } });
  assert.equal(badMatch.pass, false);
  assert.equal(badMatch.findings[0].code, "critic.pictureMismatch");
  assert.match(badMatch.findings[0].reason, /89 % of the lines/);
  const badStock = matchGate({ share: 0.95, stockShare: 0.4, checked: 50, targets: { stockShare: 0.1, visualFilms: 30 } });
  assert.equal(badStock.pass, false);
  assert.equal(badStock.findings[0].code, "critic.stockShare");
  // Nothing measured yet: the house's own fallback, not a number pulled from the air.
  assert.equal(stockCeiling({}), HOUSE_STOCK_SHARE + STOCK_ALLOWANCE);
  assert.equal(stockCeiling({ stockShare: 0.5, visualFilms: 0 }), HOUSE_STOCK_SHARE + STOCK_ALLOWANCE, "a target no film supports is not used");
  // A film nobody audited is not failed by the gate (it is failed by the film-level checks instead).
  assert.equal(matchGate({ share: null, stockShare: null }).pass, true);
});
