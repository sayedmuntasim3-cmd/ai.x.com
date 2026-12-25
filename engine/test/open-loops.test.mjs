import assert from "node:assert/strict";
import { test } from "node:test";
import { identifyLoops, checkLoops, formatLedger } from "../src/open-loops.mjs";

test("identifyLoops: finds a direct question", () => {
  const scenes = [
    { sc: "SC1", start: 0, end: 10, narration: "Why did the well fail? The cement was supposed to hold." },
    { sc: "SC2", start: 10, end: 20, narration: "The answer was the test. They misread the result." },
  ];
  const loops = identifyLoops(scenes);
  assert.ok(loops.length >= 1, "at least one loop opened");
  assert.ok(loops[0].question.includes("Why did the well fail"), JSON.stringify(loops[0]));
});

test("identifyLoops: a loop is paid when a later scene answers it", () => {
  const scenes = [
    { sc: "SC1", start: 0, end: 10, narration: "Why did the well fail? The cement was supposed to hold." },
    { sc: "SC2", start: 10, end: 20, narration: "The answer was the test. They misread the result." },
  ];
  const loops = identifyLoops(scenes);
  const q = loops.find((l) => /why did the well fail/i.test(l.question));
  assert.ok(q, "loop found");
  assert.equal(q.paid, true, "loop is paid");
  assert.equal(q.paidIn, "SC2");
});

test("identifyLoops: an unpaid loop stays unpaid", () => {
  const scenes = [
    { sc: "SC1", start: 0, end: 10, narration: "Why did the well fail? The cement was supposed to hold." },
    { sc: "SC2", start: 10, end: 20, narration: "The rig exploded at 9:49 PM." },
  ];
  const loops = identifyLoops(scenes);
  const q = loops.find((l) => /why did the well fail/i.test(l.question));
  assert.ok(q, "loop found");
  // The second scene doesn't contain a pay pattern, so the loop stays unpaid.
  assert.equal(q.paid, false);
});

test("checkLoops: reports unpaid count", () => {
  const scenes = [
    { sc: "SC1", start: 0, end: 10, narration: "Why did the well fail? The cement was supposed to hold." },
    { sc: "SC2", start: 10, end: 20, narration: "The rig exploded at 9:49 PM." },
  ];
  const loops = identifyLoops(scenes);
  const check = checkLoops(loops);
  assert.ok(check.totalCount >= 1);
  assert.ok(check.unpaid.length >= 1);
  assert.equal(check.paidCount + check.unpaid.length, check.totalCount);
});

test("checkLoops: all paid when every loop answered", () => {
  const scenes = [
    { sc: "SC1", start: 0, end: 10, narration: "Why did the well fail? The cement was supposed to hold." },
    { sc: "SC2", start: 10, end: 20, narration: "The answer was the test. They misread the result." },
  ];
  const loops = identifyLoops(scenes);
  const check = checkLoops(loops);
  assert.equal(check.unpaid.length, 0);
});

test("formatLedger: includes loop ids and paid status", () => {
  const scenes = [
    { sc: "SC1", start: 0, end: 10, narration: "Why did the well fail? The cement was supposed to hold." },
    { sc: "SC2", start: 10, end: 20, narration: "The answer was the test. They misread the result." },
  ];
  const loops = identifyLoops(scenes);
  const ledger = formatLedger(loops);
  assert.ok(ledger.includes("Open-loop ledger:"));
  assert.ok(ledger.includes("L01"));
});

test("identifyLoops: empty scenes returns empty", () => {
  assert.deepEqual(identifyLoops([]), []);
  assert.deepEqual(identifyLoops(null), []);
});

test("identifyLoops: a stake pattern opens a loop", () => {
  const scenes = [
    { sc: "SC1", start: 0, end: 10, narration: "Nobody knew why the cement failed. The test said it was safe." },
    { sc: "SC2", start: 10, end: 20, narration: "The truth was the pressure was too high." },
  ];
  const loops = identifyLoops(scenes);
  assert.ok(loops.length >= 1, "stake opens a loop");
});
// Dept Hook (4 Dec 2026): a denial is a stake ("the cause was not a storm"), shared with the shot plan's question cards.
import { opensLoop } from "../src/open-loops.mjs";
test("a denial or a missed warning opens a loop; a plain fact or number does not", () => {
  assert.ok(opensLoop("And the cause was not a storm or an earthquake."));
  assert.ok(opensLoop("Nobody checked the drawings."));
  assert.ok(opensLoop("Why did the rods fail?"));
  assert.ok(!opensLoop("The hotel opened in 1980."));
  assert.ok(!opensLoop("114 people were dead."));
  assert.equal(identifyLoops([{ sc: "SC0004", start: 24, end: 28, narration: "And the cause was not a storm or an earthquake." }]).length, 1);
});

test("real-film replay regression: unrelated because and repeated subject are not an answer", () => {
  const s=(start,narration)=>({sc:"S"+start,start,end:start+10,narration});
  for (const sentence of [
    "The work continued because the rules changed.",
    "The building stood for decades.",
    "The question was how it survived?",
    "In June they published a new report.",
  ]) {
    const [loop]=identifyLoops([s(0,"Why did the floor stop there?"),s(45,sentence)]);
    assert.equal(loop.paid,false,sentence);
  }
  const [linked]=identifyLoops([s(0,"Why did the floor stop there?"),s(10,"The floor stopped because the steel connections held.")]);
  assert.equal(linked.paid,true);
  const [separate]=identifyLoops([s(0,"Why did the floor stop there?"),s(10,"What happened to the roof?"),s(20,"The answer was the roof shifted.")]);
  assert.equal(separate.paid,false);
});

test("multisentence mechanism gets exact review bounds, not automatic payoff credit", () => {
  const s=(start,narration)=>({sc:"S"+start,start,end:start+5,narration});
  const scenes=[
    s(0,"Why is extra thickness above the steel a problem for the concrete?"),
    s(6,"Steel near the top takes tension."),
    s(12,"Concrete below takes compression."),
    s(18,"Moving the steel down shortens the lever. The section can lose strength."),
  ];
  const [loop]=identifyLoops(scenes);
  assert.equal(loop.paid,false);
  assert.deepEqual(loop.reviewSpan?.scenes,["S6","S12","S18"]);
  assert.equal(loop.reviewSpan?.start,6);
  assert.equal(loop.reviewSpan?.end,23);
  assert.match(formatLedger([loop]),/review 6.0–23.0s/);
  assert.equal(checkLoops([loop]).count,1);
});

test("review span does not cross another question, long silence or unrelated facts", () => {
  const s=(start,narration)=>({sc:"S"+start,start,end:start+5,narration});
  const question=s(0,"Why is extra thickness above the steel a problem for the concrete?");
  const answer=s(16,"Concrete can lose strength as the steel moves.");
  for(const scenes of [
    [question,s(6,"Where did the crew go?"),answer],
    [question,s(6,"Steel was observed."),s(40,answer.narration)],
    [question,s(6,"The town sold houses."),s(12,"That can lose money.")],
    [s(0,question.narration+" What happened to the garage?"),s(6,"Steel was observed."),answer],
  ]) {
    const [loop]=identifyLoops(scenes);
    assert.equal(loop.paid,false);
    assert.equal(loop.reviewSpan,undefined);
  }
});

test("actual Old River answer signpost and wrong axis cannot earn a payoff", () => {
  const at=(start,narration)=>({sc:`S${start}`,start,end:start+5,narration});
  const a=identifyLoops([at(0,"If the river could do that in an ordinary year, what would it do in a great one?"),at(6,"The answer was already in plain sight if you knew where to look.")]);
  assert.equal(a[0].paid,false);
  const b=identifyLoops([at(0,"They did not know how deep the hole was."),at(205,"And between the hole on the riverside and the larger one on the far side, there were about 150 feet left.")]);
  assert.equal(b[0].paid,false);
  const c=identifyLoops([at(0,"They did not know how deep the hole was."),at(205,"The hole was 50 feet deep.")]);
  assert.equal(c[0].paid,true);
  const d=identifyLoops([at(0,"What happens next time?"),at(27,"The professor believed what happens next time would be terrible because the river had more time.")]);
  assert.equal(d[0].paid,false);
});

test("real sentence clocks admit a same-scene answer without inventing times for script-only scenes",()=>{
  const text="Why did the well fail? The answer was the test.";
  const words=text.split(" ").map((text,i)=>({text,start:i*.4,end:i*.4+.3}));
  const q={sc:"S1",start:0,end:5,narration:text,words};
  const [a]=identifyLoops([q]);assert.equal(a.openedAt,0);assert.equal(a.paidAt,2);assert.equal(a.paid,true);assert.equal(a.paidIn,"S1");
  assert.equal(identifyLoops([{...q,words:[]}])[0].paid,false);
  assert.equal(identifyLoops([{...q,words:words.map((w,i)=>i===3?{...w,text:"wrong"}:w)}])[0].paid,false);
});

test("actual 728 phone dialogue, question signpost and recap do not invent viewer loops",()=>{
  const s=(start,narration)=>({sc:"S"+start,start,end:start+6,narration});
  const scenes=[
    s(0,"Here is the question that makes this story so disturbing."),
    s(12,"How did experienced people read a warning and talk themselves out of it?"),
    s(100,"Ezell called Anderson on the drill floor."),
    s(106,"How did your negative test go?"),
    s(112,"It went good, Anderson said."),
    s(120,"Do you need any help from me?"),
    s(126,"No, man, Anderson said."),
    s(180,"Ezell asked whether they had it shut in."),
    s(186,"Jason is shutting it in now, Curtis said."),
    s(200,"The visiting manager told him."),
    s(206,"Do you trust me?"),
    s(300,"That is roughly what happened a mile under the sea."),
    s(400,"The data told the truth.")
  ];
  const loops=identifyLoops(scenes);
  assert.equal(loops.length,1);assert.match(loops[0].question,/How did experienced/);
});
test("actual adjacent oil quantity and explicit oversight statement pay only their own questions",()=>{
  const s=(start,narration)=>({sc:"S"+start,start,end:start+6,narration});
  let a=identifyLoops([s(0,"How much oil?"),s(6,"Government scientists estimated about four point nine million barrels.")]);
  assert.equal(a[0].paid,true);assert.equal(a[0].paidAt,6);
  for(const t of ["The rig cost four million dollars.","It leaked four barrels per day.","They had four hours left."])assert.equal(identifyLoops([s(0,"How much oil?"),s(6,t)])[0].paid,false,t);
  a=identifyLoops([s(0,"If it was avoidable, who was supposed to be watching?"),s(6,"The commission also looked at the regulator."),s(12,"The agency that oversaw offshore drilling collected revenue.")]);
  assert.equal(a[0].paid,true);assert.equal(a[0].paidAt,12);
  assert.equal(identifyLoops([s(0,"Who was supposed to be watching?"),s(6,"The agency had a large building.")])[0].paid,false);
});

test("an inanimate gauge's reading does not turn a narrator's rhetorical question into dialogue",()=>{
  const a=identifyLoops([{sc:"A",start:0,end:6,narration:"One gauge said pressure. The other said zero."},{sc:"B",start:6,end:10,narration:"Which one would you believe?"}]);
  assert.equal(a.length,1);assert.equal(a[0].question,"Which one would you believe?");
});
