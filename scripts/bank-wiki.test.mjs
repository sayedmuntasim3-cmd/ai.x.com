import assert from "node:assert/strict";
import { test } from "node:test";
import { nameWords, sameSubject, withWiki } from "./bank-wiki.mjs";
import { pickReport, separateKind, subjectSeed } from "./build-bank.mjs";
import { assetOnTopic } from "../engine/src/topic-banks.mjs";
import { parseSmithsonian } from "./bank-sources.mjs";

test("only the subject's own article is taken", () => {
  assert.deepEqual(nameWords("Vajont Dam disaster"), ["vajont"]);
  assert.ok(sameSubject({ title: "Vajont Dam", extract: "A dam in Italy." }, "Vajont Dam disaster"));
  assert.ok(!sameSubject({ title: "Malpasset Dam", extract: "Like Vajont, it failed." }, "Vajont Dam disaster"), "another dam that mentions it");
  assert.ok(!sameSubject({ title: "Silver Lake", extract: "A lake." }, "Silver Bridge, Point Pleasant"));
});

test("a subject nobody prepared gets its names, category and wall from the article", () => {
  const seed = withWiki(subjectSeed("Vajont Dam disaster"), { article: "Vajont Dam", extract: "", categories: ["Category:Vajont Dam"], images: [], names: ["vaiont dam"], year: "1963" });
  assert.equal(seed.year, "1963");
  assert.deepEqual(seed.commonsCategories, ["Category:Vajont Dam"]);
  assert.ok(assetOnTopic({ title: "Vaiont dam after the wave" }, seed));
  assert.ok(!assetOnTopic({ title: "Hoover Dam at dusk" }, seed));
});

test("pictures of the same kind of structure are never trusted, and go once the subject has enough of its own", () => {
  const topic = { id: "x", mustSay: ["teton dam", "spillway"] };
  const own = Array.from({ length: 40 }, (_, i) => ({ id: `o${i}`, title: `Teton Dam ${i}`, bankTrusted: true }));
  const few = [own[0], { id: "k", title: "Spillway of another dam", bankTrusted: true }];
  assert.deepEqual(separateKind(few, topic), { kindOnly: 1, dropped: false });
  assert.equal(few[1].bankTrusted, false);
  const many = [...own, { id: "k", title: "Spillway of another dam" }];
  assert.deepEqual(separateKind(many, topic), { kindOnly: 1, dropped: true });
  assert.equal(many.length, 40);
});

test("a museum's natural-history specimen never enters a bank", () => {
  const row = { unitCode: "NMNHBOTANY", title: "Juncus oxymeris", content: { descriptiveNonRepeating: { online_media: { media: [{ type: "Images", usage: { access: "CC0" }, content: "https://ids.si.edu/x" }] } } } };
  assert.equal(parseSmithsonian({ response: { rows: [row] } }, { id: "t", title: "T" }, {}).length, 0);
});

test("only a federal body's report of this event, from its own years, is taken", () => {
  const topic = { title: "Teton Dam", year: "1976" };
  const good = { identifier: "a", title: "Failure of Teton Dam: a report of findings", creator: "Teton Dam Failure Review Group (U.S.)", year: 1977 };
  assert.equal(pickReport([{ ...good, identifier: "b", creator: "Smith, John" }, { ...good, identifier: "c", year: 2004 }, good], topic)?.id, "a");
  assert.equal(pickReport([{ ...good, title: "Teton Dam fishing guide" }], topic), null);
});

test("another structure of the story is marked, stands last, and is left out of a film that never names it", async () => {
  const { bankFillList } = await import("../engine/src/topic-banks.mjs");
  const pic = (id, title) => ({ id, file: `${id}.jpg`, kind: "photo", source: "wikimedia", title, licence: "PUBLIC-DOMAIN", width: 1920, height: 1080 });
  const assets = [pic("b", "Bonnet Carré Spillway 079"), pic("o", "Old River Control Structure and the Morganza tour")];
  assert.deepEqual(bankFillList(assets, "old-river-control").map((x) => x.elsewhere ?? ""), ["", "Bonnet Carre Spillway"]);
  assert.equal(bankFillList(assets, "old-river-control", "The Old River held back the Mississippi.").length, 1);
  assert.equal(bankFillList(assets, "old-river-control", "Downstream, the Bonnet Carre gates opened.").length, 2);
});

test("USGS gives only its photograph library's own items", async () => {
  const { harvestUsgs } = await import("./build-bank.mjs");
  const { net } = await import("./bank-sources.mjs");
  const item = (id, scheme) => ({ id, title: `Teton Dam flood ${id}`, files: [{ contentType: "image/jpeg", url: "https://www.sciencebase.gov/x.jpg" }], identifiers: [{ scheme }], dates: [{ dateString: "1976-06-05" }] });
  const real = net.fetch;
  net.fetch = async () => new Response(JSON.stringify({ items: [item("a", "photoLibrary"), item("b", "doi")] }), { status: 200 });
  try {
    const got = await harvestUsgs({ id: "teton-dam", title: "Teton Dam", aliases: [] }, { delayMs: 0 }, { errors: [] });
    assert.deepEqual(got.map((a) => [a.id, a.year, a.licence]), [["usgs-a", "1976", "PUBLIC-DOMAIN"]]);
  } finally { net.fetch = real; }
});
