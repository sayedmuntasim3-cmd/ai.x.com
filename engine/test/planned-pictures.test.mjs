import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { plannedPictures, spokenSpan } from "../src/planned-pictures.mjs";
import { clipAssets } from "../../scripts/build-bank.mjs";
import { BANK_TOPICS } from "../src/topic-banks.mjs";

const say = (/** @type {string} */ s) => s.split(/\s+/).map((text, i) => ({ text, start: i * 0.5, end: i * 0.5 + 0.5 }));
const captions = [{ words: say("The crew pumped heavy mud down the pipe. It held for years and nobody worried at all.") }];
const shot = (/** @type {string} */ id, /** @type {number} */ start, /** @type {number} */ end, more = {}) => ({ id, type: "clip", still: true, url: `https://x/${id}.jpg`, start, end, sourceTitle: "Washing boots", ...more });
const mud = { url: "https://x/mud.mp4", still: false, seconds: 5, title: "Mud goes down the pipe" };
const rig = { url: "https://x/rig.jpg", title: "The rig" };

test("a picture matched to a line stands under it, and one film moment runs on over the cut", () => {
  const video = [shot("A", 0, 2), shot("B", 2, 4), shot("C", 4, 8)];
  const r = plannedPictures(video, { pictures: [{ quote: "The crew pumped heavy mud down the pipe", show: ["Mud goes down the pipe"] }] }, { clips: [mud], bank: [rig], captions });
  assert.deepEqual(video.map((v) => v.url), ["https://x/mud.mp4", "https://x/mud.mp4", "https://x/C.jpg"]);
  assert.deepEqual([video[0].sourceIn, video[1].sourceIn], [0, 2]);
  assert.equal(video[0].still, undefined);
  assert.equal(r.left.length, 0);
});

test("a card, the owner's picture, a line not said and a title the bank lacks are left as they are", () => {
  const video = [shot("A", 0, 4, { owner: true }), { id: "K", type: "card", start: 4, end: 8 }];
  const was = JSON.stringify(video);
  const plan = { pictures: [{ quote: "The crew pumped heavy mud down the pipe", show: ["The rig"] }, { quote: "It held for years and nobody worried", show: ["The rig"] }, { quote: "never said in this film", show: ["The rig"] }, { quote: "The crew pumped heavy mud", show: ["Not there"] }] };
  assert.deepEqual(plannedPictures(video, plan, { bank: [rig], captions }).left.map((x) => x.why), ["a card or a drawing there", "a card or a drawing there", "not said", "not in the bank"]);
  assert.equal(JSON.stringify(video), was);
});

const dir = new URL("../../docs/voices/v5/", import.meta.url);
for (const file of readdirSync(dir).filter((f) => f.endsWith(".visuals.json"))) {
  const plan = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
  if (plan.pictures) test(`${file}: every matched line is in the script, and every film moment it names is in the hand list`, () => {
    const words = say(readFileSync(new URL(file.replace(".visuals.json", ".txt"), dir), "utf8"));
    const titles = new Set(BANK_TOPICS.flatMap((t) => clipAssets(t).map((/** @type {any} */ a) => a.title)));
    for (const p of plan.pictures) {
      assert.ok(spokenSpan(words, p.quote), p.quote);
      assert.ok(p.show.length > 0, p.quote);
      for (const t of p.show) if (/animation\)$/.test(t)) assert.ok(titles.has(t), t);
    }
  });
}
