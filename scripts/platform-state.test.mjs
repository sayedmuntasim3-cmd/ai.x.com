import test from "node:test";
import assert from "node:assert/strict";
import { parseScorecardLog, gapRows, taskCounts, switchDefaults, fateCounts, renderState, stripLogPrefix, claimSummary, BARS } from "./platform-state.mjs";

const LOG = [
  "finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z ### Scorecard",
  "finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z # Not Ready: 7.9/10",
  "finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z ",
  "finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z Without house-rule scores: 7.4/10 over 11 dimensions.",
  "finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z | Dimension | Score | Weakest reading |",
  "finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z |---|---|---|",
  ...BARS.map((b, i) => `finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z | ${b.id} | ${i === 0 ? "not measured" : `${i === 6 ? 3.4 : 8}/10`} | reading |`),
  "finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z ",
  "finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z ## What keeps it below 8",
].join("\n");

test("the scorecard is read from the finish log, unmeasured stays null", () => {
  const sc = parseScorecardLog(LOG);
  assert.equal(sc.verdict, "Not Ready: 7.9/10");
  assert.equal(sc.withoutHouseRules, 7.4);
  assert.equal(sc.scores.thumbnail, null);
  assert.equal(sc.scores.animation, 3.4);
  assert.equal(sc.scores.title, 8);
  assert.equal(Object.keys(sc.scores).length, 13);
});

test("the printed list form in the finish log is read too", () => {
  const listLog = [
    "finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z ### Scorecard",
    "finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z Not Ready: 7.9/10",
    "finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z Without house-rule scores: 7.4/10 over 11 dimensions (the honest average).",
    ...BARS.map((b, i) => `finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z - ${b.id}: ${i === 0 ? "not measured" : i === 6 ? "3.4/10 (16 % drawings)" : "8/10 (weakest)"}`),
    "finish\tThe 13-dimension scorecard\t2026-12-29T14:20:01.000Z - a second-reading note",
  ].join("\n");
  const sc = parseScorecardLog(listLog);
  assert.equal(sc.verdict, "Not Ready: 7.9/10");
  assert.equal(sc.withoutHouseRules, 7.4);
  assert.equal(sc.scores.thumbnail, null);
  assert.equal(sc.scores.animation, 3.4);
  assert.equal(sc.scores.sound, 8);
  assert.equal(Object.keys(sc.scores).length, 13);
});

test("the log prefix is stripped in both Actions log forms, with or without job and step tabs", () => {
  assert.equal(stripLogPrefix("finish\tstep\t2026-12-29T14:20:01.1234567Z ### Scorecard"), "### Scorecard");
  assert.equal(stripLogPrefix("2026-12-29T14:20:01.1234567Z - hook: 6/10 (weakest)"), "- hook: 6/10 (weakest)");
  assert.equal(stripLogPrefix("\uFEFF2026-12-29T14:20:01Z plain"), "plain");
  assert.equal(stripLogPrefix("plain line"), "plain line");
  const sc = parseScorecardLog(["2026-12-29T14:20:01Z ### Scorecard", "2026-12-29T14:20:01Z Not Ready: 7.9/10", "2026-12-29T14:20:01Z - animation: 3.4/10 (16 %)"].join("\n"));
  assert.equal(sc?.verdict, "Not Ready: 7.9/10");
  assert.equal(sc?.scores.animation, 3.4);
});

test("a log without a scorecard table gives null", () => {
  assert.equal(parseScorecardLog("nothing here"), null);
  assert.equal(parseScorecardLog("### Scorecard\n### Quality loop"), null);
});

test("gaps sort biggest first and unmeasured last", () => {
  const scores = Object.fromEntries(BARS.map((b) => [b.id, 8]));
  scores.animation = 3.4;
  delete scores.thumbnail;
  const rows = gapRows(scores);
  assert.equal(rows[0].id, "animation");
  assert.equal(rows[0].gap, 4.6);
  assert.equal(rows.at(-1).id, "thumbnail");
  assert.equal(rows.at(-1).gap, null);
});

test("unticked work is counted per lane with the next task", () => {
  const md = [
    "- [ ] **M1** (লেন ১, S) one",
    "- [x] **M0** (লেন ১, S) done",
    "- [ ] **S1** (লেন ২, M) two",
    "- [ ] **A1** (লেন ৩, S) three",
    "- [ ] **H1** (লেন ৪, M) four",
    "- [ ] **G1** (লেন ১) no size",
  ].join("\n");
  const t = taskCounts(md);
  assert.equal(t["লেন ১"].open, 2);
  assert.equal(t["লেন ১"].done, 1);
  assert.equal(t["লেন ১"].next, "M1");
  assert.equal(t["লেন ২"].open, 1);
  assert.equal(t["লেন ৩"].next, "A1");
  assert.equal(t["লেন ৪"].next, "H1");
});

test("switch defaults come from the workflow text", () => {
  const wf = 'export ZUPONA_ILLUSTRATE="${ZUPONA_ILLUSTRATE:-on}"\nZUPONA_PICTURE_USES=2\nFULL_PER_DAY: ${{ vars.SELFTEST_FULL_PER_DAY || \'3\' }}\nZUPONA_OUTSIDE=off';
  const s = switchDefaults(wf);
  assert.deepEqual(s.map((x) => [x.name, x.def]), [["ZUPONA_OUTSIDE", "on"], ["ZUPONA_ILLUSTRATE", "on"], ["SELFTEST_FULL_PER_DAY", "3"], ["ZUPONA_PICTURE_USES", "not set (off unless set)"]]);
});

test("claim ledger summary lists the needs-review claims", () => {
  const c = claimSummary({ claims: [{ claim: "1,600 died", state: "supported" }, { claim: "12 men", state: "needs-review", at: 44 }], checked: 2, needsReview: 1 });
  assert.equal(c.checked, 2);
  assert.equal(c.needsReview, 1);
  assert.equal(c.unverified.length, 1);
  assert.equal(c.unverified[0].claim, "12 men");
});

test("fate counts by state", () => {
  assert.deepEqual(fateCounts({ shots: [{ fate: "drawn" }, { fate: "drawn" }, { fate: "replaced", reason: "logo" }] }), { total: 3, counts: { drawn: 2, replaced: 1 } });
});

test("the rendered state stays under 400 lines with many PRs and films", () => {
  const scores = Object.fromEntries(BARS.map((b) => [b.id, 7.5]));
  const data = {
    main: { short: "abc123", date: "2026-12-31", subject: "test" },
    prs: Array.from({ length: 25 }, (_, i) => ({ number: 800 - i, title: "pr", ci: "pass" })),
    films: Array.from({ length: 5 }, (_, i) => ({ id: 100 - i, title: "Voiceover film x", conclusion: "failure", createdAt: "2026-12-29", scorecard: { verdict: "x", withoutHouseRules: 7, scores } })),
    switches: switchDefaults("ZUPONA_ILLUSTRATE=${ZUPONA_ILLUSTRATE:-on}"),
    keys: { claude: false, gemini: true },
    banks: [{ id: "deepwater-horizon", count: 961, builtAt: "2026-12-29T16:26:28Z", ageDays: 2 }],
    fate: null, claims: null, tasks: taskCounts("- [ ] **M1** (লেন ১, S) x"), cycleOpen: 0,
  };
  const md = renderState(data);
  assert.ok(md.split("\n").length < 400, `lines: ${md.split("\n").length}`);
  assert.match(md, /animation/);
});
