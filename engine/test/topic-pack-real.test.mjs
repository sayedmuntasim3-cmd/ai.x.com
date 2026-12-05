import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { isRealPackPicture, packProvider } from "../src/topic-packs.mjs";

const dir = new URL("../data/topic-packs/", import.meta.url);
const packs = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "index.json").map((f) => ({ f, pack: JSON.parse(readFileSync(new URL(f, dir), "utf8")) }));

test("box 4: no topic-pack picture is a search page; every one is a direct file url", () => {
  for (const { f, pack } of packs) {
    for (const pic of pack.pictures ?? []) {
      assert.ok(!/Special:Search/i.test(String(pic.url)), `${f}: search page ${pic.url}`);
      assert.ok(isRealPackPicture(pic), `${f}: not a direct file url: ${pic.url}`);
    }
  }
});

test("box 4: the pack provider offers real pack pictures first and only on shared words", async () => {
  const pack = { slug: "x", topic: "x", pictures: [
    { url: "https://example.org/api/banks/x/files/a.jpg", caption: "collapsed walkway beam", bankTrusted: true },
    { url: "https://commons.wikimedia.org/wiki/Special:Search?search=a", caption: "walkway search page" },
    { url: "https://example.org/api/banks/x/files/b.jpg", caption: "kitchen" },
  ] };
  const got = await packProvider(pack).search("the walkway beam fell", "image");
  assert.equal(got.length, 1);
  assert.equal(got[0].mediaUrl, "https://example.org/api/banks/x/files/a.jpg");
  assert.equal(got[0].bankTrusted, true);
  assert.equal((await packProvider(pack).search("walkway", "video")).length, 0);
});
