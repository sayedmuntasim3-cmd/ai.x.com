import test from "node:test";
import assert from "node:assert/strict";
import { judgeUrls, twoJudges } from "./frame-judge-two.mjs";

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

test("a picture is refused only when both judges say no, and the second is asked only then", async () => {
  const yes = fake({ read: 0.9, see: 0.001 });
  assert.equal((await twoJudges(shot, "x", yes.o)).fits, true);
  assert.deepEqual(yes.asked, ["read"]);
  assert.equal((await twoJudges(shot, "x", fake({ read: 0.01, see: 0.4 }).o)).fits, true);
  const both = await twoJudges(shot, "x", fake({ read: 0.01, see: 0.02 }).o);
  assert.equal(both.fits, false);
  assert.match(both.why, /2% sure of yes/);
});

test("no record title or a dead judge never refuses", async () => {
  assert.equal((await twoJudges({ ...shot, title: "" }, "x", fake({ read: 0, see: 0 }).o)).fits, null);
  assert.equal((await twoJudges(shot, "x", { read: "http://read", see: "http://see", fetch: async () => ({ ok: false, status: 503 }) })).fits, null);
});

test("both addresses are needed", () => {
  assert.equal(judgeUrls({ ZUPONA_OWN_BRAIN_URL: "http://a/v1" }), null);
  assert.deepEqual(judgeUrls({ ZUPONA_OWN_BRAIN_URL: "http://a/v1/", ZUPONA_JUDGE_SEE_URL: "http://b/v1" }), { read: "http://a/v1", see: "http://b/v1" });
});
