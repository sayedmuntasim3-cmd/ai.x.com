import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { colourisePlan, colourFetch, colourFile, LABEL } from "./colourise.mjs";
import { SOFT_COLOUR, lookForShot } from "../look.mjs";

const still = (id, url, extra = {}) => ({ id, type: "clip", still: true, url, ...extra });

test("black-and-white stills are coloured once on the plan, labelled once per run, and drawn from the coloured file", async () => {
  const dir = mkdtempSync(join(tmpdir(), "colour-"));
  const t = { video: [
    still("A", "https://x/grey1.jpg", { chip: "C01 · nara.gov" }),
    { id: "B", type: "card", text: "1976" },
    still("C", "https://x/grey2.jpg"),
    still("D", "https://x/colour.jpg"),
    still("E", "https://x/grey1.jpg"),
    { id: "F", type: "clip", url: "https://x/film.mp4" },
  ] };
  const calls = [];
  const run = async (jobs) => {
    calls.push(jobs.length);
    return { results: jobs.map((j) => {
      const grey = !/colour/.test(j.src);
      if (grey) writeFileSync(j.dst, "jpg");
      return { ...j, grey, coloured: grey, why: grey ? "" : "already in colour" };
    }) };
  };
  const fetch = async (url) => `/tmp/src-${url.split("/").pop()}`;
  const r = await colourisePlan(t, { dir: join(dir, "colour"), work: dir, fetch, log: () => {}, run });
  assert.equal(r.stills, 3);
  assert.equal(r.coloured, 2);
  assert.equal(r.colour, 1);
  assert.equal(r.shots, 3);
  const [A, , C, D, E, F] = t.video;
  assert.equal(A.colour, join(dir, "colour", colourFile("https://x/grey1.jpg")));
  assert.ok(A.colourised && C.colourised && E.colourised && !D.colourised && !F.colour);
  // The first of a run says so; a card between two coloured shots does not restart the run; a colour photo does.
  assert.equal(A.chip, `C01 · nara.gov · ${LABEL}`);
  assert.equal(C.chip, undefined);
  assert.equal(E.chip, LABEL);
  // The repair round (the join writes the plan again): coloured files are reused, the colour photo is not fetched again.
  const again = { video: [still("A", "https://x/grey1.jpg"), still("D", "https://x/colour.jpg")] };
  const r2 = await colourisePlan(again, { dir: join(dir, "colour"), work: dir, fetch, log: () => {}, run });
  assert.equal(r2.reused, 1);
  assert.equal(calls.length, 1);
  assert.ok(again.video[0].colourised);
  assert.ok(existsSync(join(dir, "colour", "checked.json")));
  assert.match(readFileSync(join(dir, "colour", "checked.json"), "utf8"), /colour\.jpg/);
  // The parts draw the coloured file; everything else is fetched as before.
  const f = colourFetch(t, async (url) => `fetched:${url}`);
  assert.equal(await f("https://x/grey1.jpg"), A.colour);
  assert.equal(await f("https://x/colour.jpg"), "fetched:https://x/colour.jpg");
});

test("a model that cannot run changes nothing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "colour-"));
  const t = { video: [still("A", "https://x/grey1.jpg")] };
  const r = await colourisePlan(t, { dir: join(dir, "colour"), work: dir, fetch: async () => "/tmp/a.jpg", log: () => {}, run: async () => { throw new Error("no torch"); } });
  assert.equal(r.failed, 1);
  assert.ok(!t.video[0].colour && !t.video[0].chip);
});

test("a colourised archive photograph keeps its colour: no faded or sepia era grade", () => {
  const v = { type: "clip", still: true, url: "https://x/a.jpg", year: 1976, sourceTitle: "Teton Flood 1976" };
  const plain = lookForShot(v, "documentary");
  const coloured = lookForShot({ ...v, colourised: true }, "documentary");
  assert.equal(coloured.era, "house");
  assert.ok(coloured.filter.startsWith(SOFT_COLOUR), "softened before the film look");
  assert.doesNotMatch(coloured.filter, /saturation=0\.62|hue=s=0\.12/);
  assert.ok(plain.era !== undefined);
});

test("a drawn comment card is never sent to be coloured", async () => {
  const dir = mkdtempSync(join(tmpdir(), "colour-"));
  const t = { video: [still("A", "run/own/comment-A.png", { licence: "Quoted for commentary: a viewer's YouTube comment" })] };
  const r = await colourisePlan(t, { dir: join(dir, "colour"), work: dir, fetch: async (u) => u, log: () => {}, run: async () => { throw new Error("not asked for"); } });
  assert.equal(r.stills, 0);
  assert.ok(!t.video[0].colourised);
});

test("a shot given another picture drops the old colouring; a held one takes its donor's", async () => {
  const { recolour } = await import("./colourise.mjs");
  const v = { url: "b", colour: "a.jpg", colourised: true, chip: "USBR · COLOURISED" };
  recolour(v);
  assert.deepEqual(v, { url: "b", chip: "USBR" });
  recolour(v, { colour: "d.jpg", colourised: true });
  assert.deepEqual(v, { url: "b", chip: "USBR · COLOURISED", colour: "d.jpg", colourised: true });
});
