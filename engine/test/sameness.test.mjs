import test from "node:test";
import assert from "node:assert/strict";
import { cleanSignature, filmSignature, samenessCheck } from "../src/sameness.mjs";

const timeline = (first) => ({ look: "documentary", music: [{ track: "https://x/music/Disquiet.mp3" }], video: [{ type: "clip", look: `${first} · water` }, { type: "clip", look: "still · house" }, { type: "card", look: "graphic · title" }] });
const kit = { titles: [{ title: "Why the Teton Dam Failed" }], thumbnails: [{ layout: "seam", concept: "stake" }] };

test("a film's signature names its opening, music, title formula, thumbnail and look; what nobody measured is null", () => {
  const s = filmSignature({ timeline: timeline("moving"), report: { grade: { rg: -0.07, bg: 0.03 } }, kit });
  assert.equal(s.opening, "moving > still > graphic");
  assert.equal(s.music, "disquiet.mp3");
  assert.equal(s.thumb, "seam/stake");
  assert.equal(s.look, "documentary cool/even");
  assert.ok(s.title);
  assert.deepEqual(filmSignature({}), { opening: null, music: null, title: null, thumb: null, look: null });
});

test("a film that shares 3 of 5 marks with one of the last ten is a template repeat; unknown marks never match", () => {
  const mine = filmSignature({ timeline: timeline("moving"), report: { grade: { rg: -0.07, bg: 0.03 } }, kit });
  const twin = { filmId: "a", at: "2026-12-19T00:00:00Z", signature: { ...mine, opening: "still > still > graphic" } };
  const other = { filmId: "b", at: "2026-12-18T00:00:00Z", signature: { opening: "graphic > moving", music: "other.mp3", title: "question", thumb: "split/then-now", look: "archive warm/even" } };
  const r = samenessCheck(mine, [other, twin]);
  assert.equal(r.repeat, true);
  assert.equal(r.closest?.filmId, "a");
  assert.equal(r.closest?.shared.length, 4);
  assert.equal(samenessCheck(mine, [other]).repeat, false);
  assert.equal(samenessCheck({ opening: null, music: null, title: null, thumb: null, look: null }, [twin]).repeat, false);
  assert.equal(cleanSignature({ junk: 1 }), null);
});
