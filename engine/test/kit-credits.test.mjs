import test from "node:test";
import assert from "node:assert/strict";
import { pictureSources, pictureTitle, creditsBlock, withCredits, finishCredits, aiPictures, CREDITS } from "../src/kit-credits.mjs";
import { drawnRecord } from "../src/illustration.mjs";

const lic = (n, o = {}) => ({ url: `https://x/f${n}.jpg`, sourcePageUrl: `https://archive.org/details/book/page/n${n}`, licence: "Public domain", ...o });
test("pictures are listed once per source page, a picture without a licence is named apart", () => {
  const r = pictureSources([lic(1), lic(1), lic(2), lic(3, { licence: null }), lic(4, { sourcePageUrl: null })]);
  assert.equal(r.sources.length, 2);
  assert.equal(r.unlicensed.length, 2);
  assert.equal(pictureTitle("https://archive.org/details/investigationofk143mars/page/n35"), "investigationofk143mars, page n35");
  assert.equal(pictureTitle("https://commons.wikimedia.org/wiki/File:Figure_5.30_a_-_NARA_-_70172364.jpg"), "Figure 5.30 a - NARA - 70172364");
});

test("the description block stays inside the budget and says how many pictures went to credits.txt", () => {
  const many = pictureSources(Array.from({ length: 80 }, (_, i) => lic(i)));
  const block = creditsBlock(many, ["“Cold Morning” by A Composer, CC BY 4.0"]);
  assert.ok(block.split("Music")[0].length <= CREDITS.descriptionBudget + 400);
  assert.match(block, /\+ \d+ more pictures, each with its licence, in credits\.txt/);
  assert.match(block, /Music\n- “Cold Morning”/);
});

test("the generic planning-time line is replaced, otherwise the block is appended", () => {
  const d = "Hook\n\nPictures: free-licence archives, each credited in the film's report (x).\n\nAI line";
  assert.match(withCredits(d, "Pictures and sources\n- a"), /Pictures and sources\n- a\n\nAI line/);
  assert.match(withCredits("Hook", "BLOCK"), /Hook\n\nBLOCK$/);
  assert.equal(withCredits("Hook", ""), "Hook");
});

test("music played with no credit on record fails the check; a credited track passes; an AI picture is disclosed", () => {
  const attribution = (rs) => rs.map((r) => r.attribution);
  const base = { report: { licences: [lic(1)], musicCues: { played: 6 } }, timeline: { video: [{ id: "SC1-1", url: "u" }, { id: "owner-ai-9", url: "v" }] }, musicAttribution: attribution };
  const bad = finishCredits({ ...base, music: [] });
  assert.equal(bad.checks.find((c) => c.code === "music-credited").ok, false);
  const good = finishCredits({ ...base, music: [{ title: "T", attribution: "“T” by K, CC BY" }] });
  assert.equal(good.checks.find((c) => c.code === "music-credited").ok, true);
  assert.equal(good.aiIllustrations, 1);
  assert.match(good.aiNote, /Altered or synthetic content/);
  assert.equal(aiPictures([{ id: "hook-shot", aiGenerated: true }]), 1, "hook-floor AI is counted by its explicit tag");
  assert.equal(aiPictures([{ id: "flagged", ai: true }, { id: "owner-ai-2" }]), 2, "either AI tag is sufficient and each shot is counted once");
  assert.equal(aiPictures([]), 0);
});

test("a drawing the studio made is credited as an AI illustration under its model's licence, old and new records alike", () => {
  const drawn = [
    { url: "run/illustrations/SC1.jpg", sourcePageUrl: null, licence: "Illustration (Workers AI @cf/black-forest-labs/flux-2-klein-4b)" }, // film.report.json of run 51515395274
    { url: "run/illustrations/SC2.jpg", sourcePageUrl: null, licence: drawnRecord("@cf/black-forest-labs/flux-1-schnell").licence.name },
  ];
  const timeline = { video: [{ id: "SC0012-1", url: "run/illustrations/SC1.jpg", illustration: true }] };
  const r = finishCredits({ report: { licences: [lic(1), ...drawn] }, timeline, musicAttribution: () => [] });
  for (const code of ["pictures-licensed", "licences-safe"]) assert.equal(r.checks.find((c) => c.code === code).ok, true, code);
  assert.equal(r.aiIllustrations, 1);
  assert.match(r.creditsText, /AI illustrations \(not photographs\) \| AI-generated illustration made by the studio with FLUX\.2 \[klein\] 4B \(Apache 2\.0 model\) \| https:\/\/developers\.cloudflare\.com\/workers-ai\/models\/flux-2-klein-4b\//);
  assert.match(r.block, /AI illustrations \(not photographs\)/);
  const odd = finishCredits({ report: { licences: [{ url: "x", licence: drawnRecord("@cf/other/model").licence.name }] }, timeline: {}, musicAttribution: () => [] });
  assert.equal(odd.checks.find((c) => c.code === "licences-safe").ok, false, "a model with no licence on record stays flagged");
});
