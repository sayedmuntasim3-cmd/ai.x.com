import test from "node:test";
import assert from "node:assert/strict";
import { voiceCoach, voiceCoachMarkdown, sentencesOf, thumbWords } from "../src/voice-coach.mjs";

/** words from text, 0.4 s a word, 0.5 s after a sentence */
const timed = (text, start = 0) => { let at = start; return text.split(/\s+/).filter(Boolean).map((w) => { const o = { text: w, start: at, end: at + 0.36 }; at += 0.4 + (/[.?!]$/.test(w) ? 0.5 : 0); return o; }); };

const FLAT = Array.from({ length: 40 }, () => "The structure was considered carefully by the team over a long period and the approach was reviewed again.").join(" ");
const GOOD = "On July seventeenth, 1981, 114 people died in Kansas City. Why did the walkways fall? Nobody knew. " + FLAT.split(". ").slice(0, 5).join(". ") + ". The reason was a changed rod detail, because the box beam carried the load twice. What happened next? It turned out the design was never checked.";

test("sentences carry number, stake, name, loop and payoff flags", () => {
  const s = sentencesOf(timed("On July seventeenth, 1981, 114 people died in Kansas City. Why did the walkways fall?"));
  assert.equal(s.length, 2);
  assert.ok(s[0].number && s[0].stake && s[0].name);
  assert.ok(s[1].loop && s[1].question);
});

test("a flat recording is flagged: late number, late stake, no loop, abstract stretch, in en and bn", () => {
  const r = voiceCoach({ words: timed(FLAT) });
  const codes = r.leavePoints.map((l) => l.code);
  for (const c of ["number-late", "stake-late", "no-loop", "abstract"]) assert.ok(codes.includes(c), c);
  assert.equal(r.tips.length, 5);
  const en = voiceCoachMarkdown(r, "en"), bn = voiceCoachMarkdown(r, "bn");
  assert.match(en, /5 tips for your next recording/);
  assert.match(bn, /পরামর্শ/);
});

test("a strong opening passes the number and stake checks and names its strongest line", () => {
  const r = voiceCoach({ words: timed(GOOD) });
  assert.ok(!r.leavePoints.some((l) => l.code === "number-late" || l.code === "stake-late"));
  assert.match(r.strongest.quote, /114 people died/);
  assert.equal(thumbWords(r.strongest.quote), "114 DIED");
  assert.equal(r.tips.length, 5);
});

test("an empty recording gives an empty, honest report", () => {
  const r = voiceCoach({ words: [] });
  assert.deepEqual(r.leavePoints, []);
  assert.equal(r.strongest, null);
  assert.equal(r.tips.length, 5);
});

test("thumbnail text reads spelled-out numbers: one hundred fourteen ... dead -> 114 DEAD", () => {
  assert.equal(thumbWords("Two walkways fell, and one hundred fourteen people were dead."), "114 DEAD");
  assert.equal(thumbWords("Fourteen and a half million cubic meters of water rushed downhill."), "14 MILLION CUBIC");
});


test("real 722 timing: an empty question announcement must not pass the early central-question evidence", () => {
  const words = [...timed("More than a hundred survivors escaped by lifeboat and raft.", 0.06), ...timed("Here is the question that makes this story so disturbing.", 47.9), ...timed("How did experienced people read a warning and talk themselves out of it?", 62.45), ...timed("The investigation carried on.", 90)];
  const r = voiceCoach({ words });
  assert.equal(r.measured.firstExplicitQuestionAt, 62.5);
  assert.equal(r.measured.firstStakeAt, 0.1);
  assert.equal(r.measured.openingQuestionEvidence, "late-explicit");
  assert.ok(r.leavePoints.some((p) => p.code === "opening-question-late"));
  const good = voiceCoach({ words: [...timed("How did experienced people read a warning and talk themselves out of it?", 8), ...timed("The investigation carried on.", 90)] });
  assert.equal(good.measured.openingQuestionEvidence, "early-explicit");
  assert.ok(!good.leavePoints.some((p) => p.code === "opening-question-late"));
  const implicit = voiceCoach({ words: timed(FLAT) });
  assert.equal(implicit.measured.firstExplicitQuestionAt, null);
  assert.equal(implicit.measured.openingQuestionEvidence, "unverified");
});

test("full-film editorial evidence follows a real opening question past the local-loop window, without automatic credit", () => {
  const question="Why did experienced operators dismiss a warning?";
  const words=[...timed(question,3),...timed(question,65),
    ...timed("The operators found a warning in the first gauge reading.",330),
    ...timed("Researchers discovered something about a distant planet.",560),
    ...timed("The warning became ordinary because previous alarms had not led to danger.",850),
    ...timed("The operators had confused a familiar reading with a safe one.",1000)];
  const r=voiceCoach({words});
  assert.equal(r.openingArc.opening.text,question);
  assert.equal(r.openingArc.status,"editor-review");
  assert.ok(r.openingArc.progress.some(p=>p.start===330));
  assert.ok(r.openingArc.progress.some(p=>p.start===850));
  assert.ok(!r.openingArc.progress.some(p=>p.start===560 || p.start===65));
  assert.equal(r.openingArc.ending.at(-1).start,1000);
  assert.match(voiceCoachMarkdown(r,"en"),/not verified payoffs/);
});
test("an implicit explanatory promise is a review candidate, not a required rhetorical question",()=>{
  const r=voiceCoach({words:[...timed("This looks like an ordinary garbage site.",2),...timed("We will show you how waste becomes an electricity source.",15),...timed("The electricity source changed the economics.",500),...timed("The facility supplies power to homes.",800)]});
  assert.equal(r.openingArc.opening.kind,"promise");
  assert.equal(r.measured.openingQuestionEvidence,"unverified");
  assert.equal(r.openingArc.status,"editor-review");
  const flat=voiceCoach({words:[...timed("Here is the question.",2),...timed("A new building was constructed.",200)]});
  assert.equal(flat.openingArc.status,"unverified");
  assert.equal(flat.openingArc.opening,null);
});

test("a bare choice cannot pass the early question gate; its two explicit source observations can", () => {
  const bare=voiceCoach({words:timed("Which one would you believe? This is only a generic announcement.")});
  assert.equal(bare.measured.openingQuestionEvidence,"unverified");
  assert.equal(bare.openingArc.opening,null);
  assert.equal(bare.measured.loops,0);
  const words=[...timed("One gauge said pressure. The other said zero. Which one would you believe? Eleven men working on or near the drill floor were killed."),...timed("The pressure built back up and those readings meant the well was not sealed.",330),...timed("The pressure test showed why the two readings differed.",690),...timed("The warnings were there to be read.",1000)];
  const r=voiceCoach({words});
  assert.equal(r.measured.openingQuestionEvidence,"early-explicit");
  assert.equal(r.openingArc.opening.kind,"question");
  assert.deepEqual(r.openingArc.opening.context.map(c=>c.text),["One gauge said pressure.","The other said zero."]);
  assert.ok(r.openingArc.progress.some(c=>c.start===330));
  assert.match(voiceCoachMarkdown(r),/One gauge said pressure\./);
  assert.equal(r.openingArc.status,"editor-review");
});

test("one matching antecedent, repeated observations, or a distant setup is not a grounded choice", () => {
  for (const words of [
    timed("One gauge said pressure. A man spoke. Which one would you believe?"),
    timed("One gauge said pressure. The other said pressure. Which one would you believe?"),
    [...timed("One gauge said pressure. The other said zero."),...timed("Which one would you believe?",35)]
  ]) assert.equal(voiceCoach({words}).measured.openingQuestionEvidence,"unverified");
});

test("real early 722 explanation remains visible when the editor moves it before 120 seconds",()=>{
  const intro=timed("One gauge said pressure. The other said zero. Which one would you believe?",0);
  const words=[...intro,...timed("One gauge said pressure. The other said zero. Which one would you believe?",20),
    ...timed("This time, the kill line read zero.",101.5),
    ...timed("The drill pipe still showed high pressure.",105),
    ...timed("The test was declared a success.",124),
    ...timed("The Board found pressure bent the pipe.",350),
    ...timed("The warnings were there to be read.",505)];
  const r=voiceCoach({words});
  assert.equal(r.openingArc.earlyProgress.length,1);
  const ep=r.openingArc.earlyProgress[0];
  assert.equal(ep.evidenceAt,105);
  assert.equal(ep.evidenceText,"The drill pipe still showed high pressure.");
  assert.match(ep.text,/kill line read zero/);
  assert.ok(ep.end<=120);
  assert.ok(r.openingArc.progress.some(p=>p.start>=330));
  assert.equal(r.openingArc.status,"editor-review");
  assert.match(voiceCoachMarkdown(r,"en"),/Early candidate evidence/);
  assert.match(voiceCoachMarkdown(r,"bn"),/প্রথম দুই মিনিটের সম্ভাব্য ব্যাখ্যা/);
  const late=voiceCoach({words:[...intro,...timed("The drill pipe still showed high pressure.",155),...timed("The investigation continued.",550)]});
  assert.deepEqual(late.openingArc.earlyProgress,[]);
  assert.ok(late.openingArc.progress.length>0);
});

test("actual Old River near-loss question keeps its spoken physical referent, not a casualty claim",()=>{
  const words=[...timed("The Mississippi River had been trying to leave its own bed for more than 100 years.",.06),
    ...timed("It had found a shorter way to the sea.",6.6),...timed("This one structure was in the way.",10.5),
    ...timed("And why did the one thing holding it there nearly wash away?",14),
    ...timed("The river dug under a dam in the Louisiana wilderness.",23),...timed("Solid ground was disappearing.",37),
    ...timed("The river had eaten out the ground beneath the front of the structure.",1250),...timed("The work continues.",1900)];
  const r=voiceCoach({words});assert.equal(r.measured.firstStakeAt,14);assert.equal(r.measured.firstStakeBasis,"grounded-physical-risk-question");
  assert.ok(r.openingArc.opening.context.some(s=>s.text.includes("structure")));assert.equal(r.openingArc.status,"editor-review");
  assert.ok(r.openingArc.earlyProgress.some(s=>s.matched.includes("physical-process")));
  assert.ok(r.openingArc.progress.some(s=>s.text.includes("eaten out the ground")));
  const generic=voiceCoach({words:timed("And why did the one thing holding it there nearly wash away? It was a story.")});
  assert.equal(generic.measured.firstStakeAt,null);
  const hypothetical=voiceCoach({words:timed("This one structure was in the way. How could the structure nearly wash away?")});
  assert.equal(hypothetical.measured.firstStakeAt,null);
});

test("owner's separate Deepwater comparison: incompatible observations plus shared system and contrary decision are an implicit promise",()=>{
  const cues=[
    [0.12,1.905,"One gauge said zero."],
    [1.94,5.095,"Another said fourteen hundred pounds per square inch."],
    [5.13,7.525,"Both belonged to the same oil well."],
    [7.56,10.355,"But the test was treated as a success."],
    [10.39,15.025,"On April 20th, 2010, the Deepwater Horizon exploded."],
    [37.86,40.45,"The pressure inside the well changes."],
    [74.98,81.6,"An explanation that came to be known as the bladder effect was used to account for the difference."],
    [81.65,88.5,"Although the Commission found the well had failed the test, the contradiction had not been adequately resolved."],
    [188.1,195.55,"The most important number may be neither zero nor fourteen hundred. It may be the unresolved difference between them."],
    [204,206.565,"It is the moment to stop and ask why."]
  ];
  const words=cues.flatMap(([a,b,t])=>{const w=t.split(" ");return w.map((text,i)=>({text,start:a+(b-a)*i/w.length,end:a+(b-a)*(i+1)/w.length}));});
  const r=voiceCoach({words});
  assert.equal(r.openingArc.opening.kind,"implicit-contrast");
  assert.equal(r.openingArc.opening.context.length,3);
  assert.equal(r.openingArc.status,"editor-review");
  assert.equal(r.openingArc.progressTiming.status,"late-candidate");
  assert.equal(r.measured.openingQuestionEvidence,"unverified","do not pretend an explicit question");
  const unrelated=voiceCoach({words:timed("One analyst said something. Another said something. Both belonged to the same team. But the test was treated as a success.")});
  assert.equal(unrelated.openingArc.opening,null);
});

test("actual Old River rehook review separates repeated setup, retrospective statements and answer cues",()=>{
  const q="And why did the one thing holding it there nearly wash away?";
  const r=voiceCoach({words:[...timed(q,10),...timed(q,85),
    ...timed("And the part that should worry you is not what happened in 1973.",119),
    ...timed("The answer was to freeze it.",643),
    ...timed("The answer was already in plain sight if you knew where to look.",852),
    ...timed("Had it held because it was strong or because they were lucky?",1243),
    ...timed("The river changed the landscape.",1300)]});
  assert.equal(r.measured.loops,2);
  assert.equal(r.measured.payoffs,2); // two explanation cues, not semantic answers; the final question is not one
  assert.equal(r.loopReview.loopCues.filter(c=>c.repeated).length,1);
  assert.ok(r.loopReview.gaps.some(g=>g.start===10&&g.end===1243));
  assert.match(voiceCoachMarkdown(r),/not actual viewer exits/);
});
test("explicit future explanatory promise is a distinct narrative review cue",()=>{
  const r=voiceCoach({words:[...timed("We will show you how waste becomes an electricity source.",0),...timed("It worked because the turbine was turning.",100)]});
  assert.equal(r.measured.loops,1);assert.equal(r.measured.payoffs,1);
  assert.equal(r.loopReview.status,"editor-review");
});
