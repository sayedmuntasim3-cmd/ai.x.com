import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { COMMENT, ago, chooseComments, commentCards, drawCard, findComments, likesLabel, quotable, commentLines } from "./comment-cards.mjs";

const video = { id: "v1", title: "Why the Teton Dam Failed" };
const c = (text, likes) => ({ text, likes, published: "2022-06-05T00:00:00Z", video });

test("quotable: liked, plain, on the subject; never a link, mention, timestamp, emoji or abuse", () => {
  const list = [
    c("My grandfather worked on the Teton Dam and he said the engineers knew about the seepage for weeks.", 900),
    c("Check out my channel https://x.example for more dam videos about this failure", 500),
    c("@someone you are wrong about the Teton dam, the grout curtain held for years", 300),
    c("At 12:31 you can see the Teton dam breach start on the right side of the crest", 300),
    c("The Teton dam failure is the reason my town still has the flood marks 🙏 on the walls", 300),
    c("This Teton dam story is a fucking disgrace to every engineer in the bureau", 400),
    c("Teton dam was built on cracked volcanic rock and everyone ignored the warnings back then.", 10),
    c("I love this channel so much, best content on the whole platform, keep it up", 2000),
  ];
  const q = quotable(list, "Teton Dam");
  assert.deepEqual(q.map((x) => x.likes), [900]);
});

test("chooseComments: reaction lines late in the film, far apart, each with its closest comment", () => {
  const shots = [
    { id: "SC0001-1", text: "People in Rexburg still remember the morning the water came.", start: 10, end: 16 },
    { id: "SC0090-1", text: "The families blamed the Bureau of Reclamation for ignoring the seepage.", start: 600, end: 606 },
    { id: "SC0091-1", text: "Survivors still remember the sound.", start: 650, end: 656 },
    { id: "SC0140-1", text: "Today the dam's ruins still stand over the river, a lesson in humility.", start: 1100, end: 1106 },
  ];
  const comments = quotable([c("The Bureau ignored the Teton seepage reports and families paid for it, my uncle lost his farm.", 800), c("The Teton dam ruins are still there, I hiked to them last summer, very eerie place.", 200)], "Teton Dam");
  const r = chooseComments(shots, comments);
  assert.deepEqual(r.map((x) => x.shot.id), ["SC0090-1", "SC0140-1"]);
  assert.match(r[0].comment.text, /Bureau/);
  assert.match(r[1].comment.text, /ruins/);
  assert.ok(r.length <= COMMENT.max);
});

test("labels: likes, age and wrapping", () => {
  assert.equal(likesLabel(312), "312");
  assert.equal(likesLabel(1430), "1.4K");
  assert.equal(likesLabel(12_400), "12K");
  assert.equal(likesLabel(2_100_000), "2.1M");
  assert.equal(ago("2021-01-01T00:00:00Z", new Date("2026-12-21T00:00:00Z")), "5 years ago");
  assert.equal(ago("2026-10-01T00:00:00Z", new Date("2026-12-21T00:00:00Z")), "2 months ago");
  const lines = commentLines("one two three four five six seven eight nine ten eleven twelve", 15, 2);
  assert.equal(lines.length, 2);
  assert.match(lines[1], /\.\.\.$/);
});

test("findComments reads the search and the comment threads", async () => {
  const get = async (/** @type {string} */ u) => (u.includes("/search?") ? { items: [{ id: { videoId: "abc" }, snippet: { title: "Teton Dam &amp; the flood" } }] } : { items: [{ snippet: { topLevelComment: { snippet: { textDisplay: "hello", likeCount: 7, publishedAt: "2020-01-01T00:00:00Z" } } } }] });
  const r = await findComments("Teton Dam", "k", get);
  assert.deepEqual(r, [{ text: "hello", likes: 7, published: "2020-01-01T00:00:00Z", video: { id: "abc", title: "Teton Dam & the flood" } }]);
});

test("commentCards makes nothing with no key", async () => {
  const r = await commentCards({ dir: mkdtempSync(join(tmpdir(), "cc-")), plan: { shots: [] }, words: [], topic: "Teton Dam" });
  assert.deepEqual(r.placed, []);
});

test("drawCard draws a 1920x1080 card", { skip: spawnSync("ffmpeg", ["-version"]).status !== 0 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "cc-"));
  const out = join(dir, "card.png");
  await drawCard({ out, dir, id: "t", comment: c("The Bureau ignored the seepage reports and families paid for it, my uncle lost his farm.", 812) });
  assert.ok(existsSync(out) && statSync(out).size > 5000);
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", out], { encoding: "utf8" });
  assert.equal(probe.stdout.trim(), "1920,1080");
  void readFileSync;
});
