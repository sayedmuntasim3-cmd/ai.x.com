import { test } from "node:test";
import assert from "node:assert/strict";
import { FILM_STYLES, pickFilmStyle } from "../src/film-style.mjs";
import { LOOKS, LETTERBOX_LOOKS } from "../../render/look.mjs";

const films = [
  "In 1981 two walkways above the lobby of the Hyatt Regency in Kansas City gave way.",
  "The Teton Dam was finished in 1976 and failed the first time its reservoir filled.",
  "On April 20 2010 the Deepwater Horizon rig exploded in the Gulf of Mexico.",
  "Jeddah Tower was meant to be the first building a kilometre tall.",
  "The Tacoma Narrows Bridge twisted itself apart in a forty mile an hour wind.",
  "The Champlain Towers South condominium collapsed in the middle of the night.",
  "The Vasa sank twenty minutes into her first voyage in 1628.",
  "Boston's molasses tank burst in 1919 and a wave of syrup filled the streets.",
];

test("every house style is a real grade, and its bars match the renderer's letterbox looks", () => {
  for (const s of FILM_STYLES) {
    assert.ok(s.look in LOOKS, s.look);
    assert.equal(LETTERBOX_LOOKS.includes(s.look), s.letterbox, s.id);
  }
});

test("the same film always wears the same style; different films do not all look the same", () => {
  for (const f of films) assert.equal(pickFilmStyle({ seed: f }).id, pickFilmStyle({ seed: `  ${f}\n` }).id, "same words, same style");
  const ids = new Set(films.map((f) => pickFilmStyle({ seed: f }).id));
  assert.ok(ids.size >= 3, `eight films wore only ${[...ids].join(", ")}`);
});

test("a named style wins, recent styles are skipped, and an empty film still gets a grade", () => {
  assert.equal(pickFilmStyle({ seed: films[0], style: "steel" }).id, "steel");
  const first = pickFilmStyle({ seed: films[0] }).id;
  assert.notEqual(pickFilmStyle({ seed: films[0], avoid: [first] }).id, first);
  assert.ok(pickFilmStyle({ seed: films[0], avoid: FILM_STYLES.map((s) => s.id) }).look in LOOKS, "all avoided: still a style");
  assert.ok(pickFilmStyle({}).look in LOOKS);
});
