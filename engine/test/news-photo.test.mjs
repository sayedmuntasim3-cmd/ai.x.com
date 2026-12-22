import test from "node:test";
import assert from "node:assert/strict";
import { FREE_LICENCES, mediaProviders, newsPhotoProvider } from "../src/film-media.mjs";
import { classifyLicense } from "../src/documentary-media-fetch.mjs";

const answer = {
  articles: [
    { url: "https://news.example/teton-50-years", title: "50 years after the Teton Dam collapse", socialimage: "https://news.example/img/teton-1976.jpg", domain: "news.example" },
    { url: "https://other.example/teton", title: "Teton Dam remembered", socialimage: "https://news.example/img/teton-1976.jpg", domain: "other.example" },
    { url: "https://third.example/a", title: "Dam story", socialimage: "https://third.example/static/logo-share.png", domain: "third.example" },
    { url: "https://fourth.example/b", title: "No picture", socialimage: "", domain: "fourth.example" },
  ],
};

test("newsPhotoProvider: one candidate per picture, no logos, borrowed licence", async () => {
  let asked = "";
  const p = newsPhotoProvider({ fetch: async (/** @type {string} */ url) => { asked = url; return new Response(JSON.stringify(answer), { status: 200 }); } });
  const r = await p.search("Teton Dam collapse 1976", "image", undefined);
  assert.match(asked, /api\.gdeltproject\.org\/api\/v2\/doc\/doc\?query=Teton/);
  assert.equal(r.length, 1);
  assert.equal(r[0].source, "news-photo");
  assert.equal(r[0].sourcePageUrl, "https://news.example/teton-50-years");
  assert.deepEqual(await p.search("x", "video", undefined), []);
  const d = classifyLicense(r[0]);
  assert.equal(d.licenseId, "QUOTED");
  assert.equal(d.allowed, true);
  assert.ok(FREE_LICENCES.includes("QUOTED"));
});

test("newsPhotoProvider: GDELT's plain-text error is no result; the provider can be turned off", async () => {
  const p = newsPhotoProvider({ fetch: async () => new Response("Your search contained too short words", { status: 200 }) });
  assert.deepEqual(await p.search("Teton Dam flood", "image", undefined), []);
  assert.ok(mediaProviders({ bank: false }).some((x) => x.id === "news-photo"));
  assert.ok(!mediaProviders({ bank: false, newsPhotos: false }).some((x) => x.id === "news-photo"));
});
