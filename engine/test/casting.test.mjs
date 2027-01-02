import test from "node:test";
import assert from "node:assert/strict";
import { applyCast, castFilm, saysItIs } from "../src/casting.mjs";

const pic = (id, title, extra = {}) => ({ url: `https://x/${id}.jpg`, title, caption: "", licence: "PUBLIC-DOMAIN", sourcePageUrl: "https://x", kind: "photo", width: 1600, ...extra });
const say = (...t) => t.map((text, i) => ({ text, start: i * 5, end: i * 5 + 5 }));
const story = say("Randy Ezell, the senior toolpusher, said the night was calm.", "Dewey Revette said he would call.", "Randy Ezell went to his cabin.", "Dewey Revette never came home.");

test("a surname that is another person's first name does not make the picture his", () => {
  assert.equal(saysItIs(pic("a", "Curtis Wilcox on the beach"), ["Steve Curtis"]), false);
  assert.equal(saysItIs(pic("b", "Suni Williams in orbit"), ["Mike Williams"]), false);
  assert.equal(saysItIs(pic("c", "Miles (Randy) Ezell sworn in"), ["Randy Ezell"]), true);
});

test("true pictures give photos with an anchor; none gives the fixed sign and no stranger", () => {
  const bank = [pic("ezell", "Randy Ezell sworn in at the hearing"), pic("other", "Curtis Revette at a fair")];
  const r = castFilm({ sentences: story, bank, known: [{ name: "Dewey Revette", colour: "#ffc861", portrait: { url: "https://x/other.jpg" } }] });
  const by = (n) => r.people.find((p) => p.name === n);
  assert.equal(by("Randy Ezell").portrait.url, "https://x/ezell.jpg");
  assert.equal(by("Randy Ezell").role, "Senior toolpusher");
  assert.equal(by("Randy Ezell").mode, "photos");
  assert.deepEqual(by("Randy Ezell").pictures, ["Randy Ezell sworn in at the hearing"]);
  assert.equal(by("Dewey Revette").mode, "sign");
  assert.equal(by("Dewey Revette").portrait, undefined);
  assert.equal(by("Dewey Revette").colour, "#ffc861");
  assert.ok(r.exclude.includes("https://x/other.jpg"));
});

test("the anchor opens the first mention and returns in another crop", () => {
  const bank = [pic("ezell", "Randy Ezell sworn in at the hearing")];
  const r = castFilm({ sentences: story, bank });
  const video = [0, 1, 2].map((i) => ({ type: "clip", url: i === 2 ? bank[0].url : "https://x/sea.jpg", start: i * 5, end: i * 5 + 5 }));
  const done = applyCast(video, story, r.cast, { bank, put: (v, e) => { v.url = e.url; } });
  assert.equal(done.placed, 1);
  assert.equal(video[0].url, bank[0].url);
  assert.equal(video[0].crop, undefined);
  assert.ok(video[2].crop.w < 1);
});
