import test from "node:test";
import assert from "node:assert/strict";
import { isPressPage, pressPagesToTheirLines } from "./press-pages.mjs";
import { emptyShots } from "../engine/src/blank-shots.mjs";

const page = (id, start, said) => ({ id, type: "clip", still: true, url: "https://b/p.jpg", sourceTitle: "Image 8 of The daily Alaska empire (Juneau, Alaska), March 20, 1928", sourcePageUrl: "https://www.loc.gov/resource/sn83045499/1928-03-20/ed-1/?sp=8", start, end: start + 4, said });

test("a newspaper page stays where the voice speaks of the news and leaves every other line", () => {
  const video = [page("A", 0, "two to three cubic feet every second"), page("B", 4, "the sentence that made headlines across the country")];
  const r = pressPagesToTheirLines(video);
  assert.deepEqual(r.emptied, ["A"]);
  assert.equal(video[1].type, "clip");
  assert.deepEqual(emptyShots(video), ["A"], "the repair sees it as empty");
  assert.ok(r.pages.has("https://b/p.jpg"));
});

test("a page is not left as a spare, and photographs are no press pages", () => {
  const v = { id: "C", type: "clip", url: "https://b/1.jpg", sourceTitle: "Wreckage in Santa Paula", start: 0, end: 4, spares: [page("x", 0), { url: "https://b/2.jpg", title: "Twisted Tracks" }] };
  pressPagesToTheirLines([v]);
  assert.equal(v.spares.length, 1);
  assert.equal(v.type, "clip");
  for (const title of ["William Mulholland, 1924", "A crowded Los Angeles street, 1913", "St. Francis Dam after the 1928 failure"]) assert.equal(isPressPage({ title }), false);
});

test("between the film's own bars a drawing keeps its words clear of them", async () => {
  const { MECHANISM, MECH_PRESETS } = await import("./graphics/motion-kit.mjs");
  const frame = { width: 1920, height: 1080, fps: 30, seconds: 6 }, spec = Object.values(MECH_PRESETS)[0];
  const low = (/** @type {string} */ html) => Number(/\.cap\{bottom:([\d.]+)%!important/.exec(html)?.[1] ?? 0);
  assert.ok(low(MECHANISM.html(spec, { ...frame, bar: 138 / 1080 })) > 12.8 + 2);
  assert.equal(low(MECHANISM.html(spec, frame)), 0, "a film with no bars is as before");
});
