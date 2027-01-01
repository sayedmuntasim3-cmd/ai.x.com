import test from "node:test";
import assert from "node:assert/strict";
import { pickCandidates, looksEnglish, CHANNEL_ORDER, freshHeaders, winnersHooks } from "./youtube-watch.mjs";

const row = (id, channel, views = 2e6, durationSeconds = 900, title = "How the great tunnel was built") => ({ id, channel, views, durationSeconds, title });

test("looksEnglish: Latin titles yes, other scripts no", () => {
  assert.equal(looksEnglish("Why Are There So Many Different Transmission Towers?"), true);
  assert.equal(looksEnglish("ऐसा क्यों होता है इंजीनियरिंग में"), false);
});

test("pickCandidates: 1M+, English, 8-45 min, unwatched, best channels first, max 15", () => {
  const rows = [
    row("aaaaaaaaaaa", "Other", 9e6), row("bbbbbbbbbbb", "Practical Engineering", 1.2e6), row("ccccccccccc", "Plainly Difficult", 1.1e6),
    row("ddddddddddd", "Other", 5e5), row("eeeeeeeeeee", "Other", 3e6, 7200), row("fffffffffff", "Other", 3e6, 900, "इंजीनियरिंग की कहानी यहाँ"),
    row("ggggggggggg", "Storified", 2e6), { ...row("hhhhhhhhhhh", "Other"), channel: undefined, channelTitle: "ColdFusion" },
  ];
  const ids = pickCandidates(rows, new Set(["ggggggggggg"])).map((c) => c.id);
  assert.deepEqual(ids, ["ccccccccccc", "hhhhhhhhhhh", "bbbbbbbbbbb", "aaaaaaaaaaa"]);
  assert.ok(CHANNEL_ORDER[0] === "Plainly Difficult");
  const many = Array.from({ length: 40 }, (_, i) => row(String(i).padStart(11, "x"), "Other", 2e6 + i));
  assert.equal(pickCandidates(many, new Set()).length, 15);
});

import { planDaily, hookMarkdown } from "./youtube-watch.mjs";
import { summarizeHooks, bestHooks } from "../engine/src/youtube-watch.mjs";

test("W16 planDaily: hooks of films already watched first, then new films with their hook, never more than the daily budget", () => {
  const q = planDaily({ watched: ["b", "a", "c"], hooked: ["c"], candidates: [{ id: "n1" }, { id: "n2" }], max: 15 });
  assert.deepEqual(q.map((x) => `${x.kind}:${x.id}`), ["hook:a", "hook:b", "watch:n1", "hook:n1", "watch:n2", "hook:n2"]);
  assert.equal(planDaily({ watched: Array.from({ length: 30 }, (_, i) => `w${i}`), hooked: [], candidates: [{ id: "x" }] }).length, 15);
  assert.deepEqual(planDaily({ watched: ["a"], hooked: ["a"], candidates: [] }), []);
});

test("W16 hookMarkdown: says so when nothing is measured, else tables the medians and the 5 best", () => {
  assert.match(hookMarkdown(summarizeHooks([]), []), /No hook measured yet/);
  const win = (visual) => ({ visual, what: "A bridge walkway falls into a crowded lobby" });
  const recs = Array.from({ length: 11 }, (_, i) => ({ videoId: `vid${String(i).padStart(8, "0")}`, w0: win("climax-cold-open"), w1: win("real-footage"), w2: win("map"), w3: win("stock"), coldOpenIsClimax: true, cutsFirst30: 9 + (i % 3), musicStartsAtSec: 3, firstSfxAtSec: 5, firstMapAtSec: 20, firstRealFootageAtSec: 4, titlePromisePaidAtSec: 25, firstRehookAtSec: 40 }));
  const md = hookMarkdown(summarizeHooks(recs), bestHooks(recs, 5));
  assert.match(md, /Hook anatomy/);
  assert.match(md, /climax-cold-open/);
  assert.equal(md.split("\n").filter((l) => /^\| vid/.test(l)).length, 5);
});

test("the identity token is asked again once it is old; a studio key is never refreshed", async () => {
  let clock = 0, asked = 0;
  const headers = freshHeaders({ fetchToken: async () => `t${++asked}`, now: () => clock });
  assert.equal((await headers()).authorization, "Bearer t1");
  clock = 119_000;
  assert.equal((await headers()).authorization, "Bearer t1");
  clock = 121_000;
  assert.equal((await headers()).authorization, "Bearer t2");
  assert.equal((await freshHeaders({ token: "k", fetchToken: async () => "x" })()).authorization, "Bearer k");
});

test("winnersHooks: a flop hooked for research never moves the winners' medians", () => {
  const hooks = [{ videoId: "AAAAAAAAAAA" }, { videoId: "BBBBBBBBBBB" }];
  assert.deepEqual(winnersHooks(hooks, [{ videoId: "AAAAAAAAAAA" }]), [{ videoId: "AAAAAAAAAAA" }]);
});
