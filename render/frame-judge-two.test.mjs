import test from "node:test";
import assert from "node:assert/strict";
import { belongs, judgeUrls, storyName, twoJudges } from "./frame-judge-two.mjs";

/** A server pair whose "yes" share is given per address. */
function fake(shares) {
  const asked = [];
  const fetcher = async (url) => {
    const who = url.startsWith("http://read") ? "read" : "see";
    asked.push(who);
    const p = shares[who];
    return { ok: true, json: async () => ({ choices: [{ logprobs: { content: [{ top_logprobs: [{ token: "Yes", logprob: Math.log(p) }, { token: "No", logprob: Math.log(1 - p) }] }] } }] }) };
  };
  return { asked, o: { read: "http://read", see: "http://see", fetch: fetcher, picture: async (u) => u } };
}
const shot = { line: "A levee was blown up.", title: "Bonnet Carre crowds", about: "Old River" };

test("both judges are always asked: a fine title does not carry a picture that shows something else", async () => {
  const car = fake({ read: 1, see: 0.01 }); // a white car in Surfside under "hired an engineering firm"
  assert.equal((await twoJudges(shot, "x", car.o)).fits, false);
  assert.deepEqual(car.asked.sort(), ["read", "see"]);
  assert.equal((await twoJudges(shot, "x", fake({ read: 0.01, see: 0.4 }).o)).fits, true);
  const both = await twoJudges(shot, "x", fake({ read: 0.01, see: 0.02 }).o);
  assert.equal(both.fits, false);
  assert.match(both.why, /% sure of yes \(title 1%, picture 2%\)/);
});

test("the scale: the cut stands at 5 %, a clear yes at 50 %", async () => {
  const sure = async (read, see) => Number(/(\d+)% sure/.exec((await twoJudges(shot, "x", fake({ read, see }).o)).why)[1]);
  assert.ok(await sure(0.9, 0.3) >= 50);
  assert.ok(await sure(0.5, 0.06) < 20 && await sure(0.5, 0.06) >= 5);
  assert.ok(await sure(0.0001, 0.02) < 1);
  assert.equal(await belongs({ ...shot, title: "" }, "x", fake({ read: 1, see: 1 }).o), null);
});

test("no record title or a dead judge never refuses", async () => {
  assert.equal((await twoJudges({ ...shot, title: "" }, "x", fake({ read: 0, see: 0 }).o)).fits, null);
  assert.equal((await twoJudges(shot, "x", { read: "http://read", see: "http://see", fetch: async () => ({ ok: false, status: 503 }) })).fits, null);
});

test("both addresses are needed", () => {
  assert.equal(judgeUrls({ ZUPONA_OWN_BRAIN_URL: "http://a/v1" }), null);
  assert.deepEqual(judgeUrls({ ZUPONA_OWN_BRAIN_URL: "http://a/v1/", ZUPONA_JUDGE_SEE_URL: "http://b/v1" }), { read: "http://a/v1", see: "http://b/v1" });
});

test("the judges are told the whole story's name: the bank's, the film's own seed, or the topic", () => {
  assert.match(storyName("Champlain Towers Surfside"), /^Champlain Towers South \(Surfside, Florida, 2021\)$/);
  assert.equal(storyName("A new story", { title: "Willow Island cooling tower", place: "West Virginia", year: "1978" }), "Willow Island cooling tower (West Virginia, 1978)");
  assert.equal(storyName("A bridge nobody knows"), "A bridge nobody knows");
  const captions = [{ text: "Before the collapse nobody looked." }, { text: "The collapse took eleven seconds, a failure of steel." }];
  assert.equal(storyName("Champlain Towers Surfside", null, captions), "Champlain Towers South collapse (Surfside, Florida, 2021)");
  assert.equal(storyName("Hyatt Regency walkway collapse", null, captions), "Hyatt Regency walkway collapse (Kansas City, 1981)");
});
