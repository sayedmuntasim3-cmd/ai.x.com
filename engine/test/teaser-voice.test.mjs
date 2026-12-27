import assert from "node:assert/strict";
import { test } from "node:test";
import { pickTeaser, pickOpeningTeaser, withTeaser, teaserSentences, teaserFilter, TEASER, withoutTeaser, wordsFitRecording, inferTeaser, prepareOpeningQuestionMove } from "../src/teaser-voice.mjs";

/** A narration told at 2.5 words a second: each line is a sentence. */
function narrate(lines) {
  let t = 0; /** @type {any[]} */ const words = [];
  for (const line of lines) {
    for (const text of line.split(" ")) { words.push({ text, start: Math.round(t * 1000) / 1000, end: Math.round((t + 0.36) * 1000) / 1000 }); t += 0.4; }
    t += 0.5;
  }
  return words;
}
const calmLines = (n, k = 3) => Array.from({ length: n }, (_, i) => `The committee met in room ${i + k} to discuss the budget for the next quarter.`);
const lines = [
  ...calmLines(12),
  "On the evening of July 17 1981 a crowd gathered in a hotel lobby in Kansas City for a tea dance.",
  "The hotel was new and proud of its glass atrium and its three walkways.",
  "Two of the walkways hung over the lobby from steel rods fixed to the ceiling.",
  "Nobody had checked how the second walkway was really hung from the rods.",
  "At seven oh five both walkways fell onto the crowded lobby floor and one hundred fourteen people died.",
  "Rescuers dug through the rubble for hours that night.",
  "The investigation began the next morning with a single question.",
  "Why did a small change in the drawings matter so much to the people who built it.",
  "The answer came from a box beam that carried twice the load it had been designed for.",
  "The engineers had approved a change nobody drew again and nobody recalculated.",
  "Years later the licences of the two engineers were taken away by the state.",
  "The building code has been changed and every change now needs a signed calculation.",
  "That is how a hotel lobby taught a profession the cost of a quiet shortcut.",
  "Remember the lesson.",
  ...calmLines(16),
];

test("the teaser is the owner's most dramatic whole sentence(s), 5-10 s, after the opening and before the last minute", () => {
  const words = narrate(lines);
  const t = pickTeaser(words);
  assert.ok(t, "a teaser was found");
  assert.match(t.text, /fell onto the crowded lobby floor/);
  assert.ok(t.seconds >= TEASER.minSeconds - 0.4 && t.seconds <= TEASER.maxSeconds + 0.4, `${t.seconds} s`);
  assert.ok(t.from >= 60, `from ${t.from}: a teaser is a flash-forward, never from the first minute`);
  // Only the owner's words: every word of the text is in the recording's words, in order.
  const said = words.map((w) => w.text).join(" ");
  assert.ok(said.includes(t.text));
});

test("withTeaser puts the same words first and moves the rest by one constant; nothing is added", () => {
  const words = narrate(lines);
  const t = pickTeaser(words);
  const r = withTeaser(words, t);
  assert.equal(r.words.length, words.length + (t.wordTo - t.wordFrom + 1));
  assert.ok(r.words[0].start < 0.2);
  const headCount = t.wordTo - t.wordFrom + 1;
  assert.equal(r.words[headCount].text, words[0].text);
  assert.ok(Math.abs(r.words[headCount].start - (words[0].start + r.offset)) < 1e-6);
  assert.ok(r.words[headCount - 1].end <= r.offset - TEASER.gapSeconds + 1e-6, "the teaser ends before the pause");
  for (let i = 1; i < r.words.length; i += 1) assert.ok(r.words[i].start >= r.words[i - 1].start - 1e-9, "times only go forward");
});

test("no teaser when nothing in the middle shows a disaster, or the recording is too short", () => {
  const calm = narrate(Array.from({ length: 14 }, (_, i) => `The committee met in room ${i + 3} to discuss the budget for the next quarter of the year.`));
  assert.equal(pickTeaser(calm), null);
  assert.equal(pickTeaser(narrate(["Too short to cut anything from."])), null);
});

test("sentences end at punctuation or a pause; the audio filter lays teaser, pause, film with no overlap", () => {
  const s = teaserSentences(narrate(["One two three.", "Four five six"]));
  assert.equal(s.length, 2);
  const f = teaserFilter({ from: 30.5, to: 38.2, seconds: 7.7 }, 0.9);
  assert.match(f, /atrim=start=30.5:end=38.2/);
  assert.match(f, /adelay=8600:all=1/);
  assert.match(f, /amix=inputs=2:normalize=0/);
});

test("stake first: a line with deaths and a number beats a line with only drama words, and agrees with the voice coach's strongest line", async () => {
  const { voiceCoach } = await import("../src/voice-coach.mjs");
  const mix = [
    ...calmLines(12),
    "On the evening of July 17 1981 a crowd gathered in a hotel lobby in Kansas City for a tea dance.",
    "Smoke and fire and rubble filled the street outside for a long time that night.",
    "Within minutes two suspended walkways fell into the crowd and 114 people were dead.",
    "The hotel was new and proud of its glass atrium and its three walkways.",
    ...calmLines(24),
  ];
  const words = narrate(mix);
  const t = pickTeaser(words);
  assert.match(t.text, /114 people were dead/);
  assert.ok(Math.abs(voiceCoach({ words }).strongest.at - t.from) < 2.5, "the teaser holds the coach's own strongest line");
  // A strong line in the first minute is NOT used (it would be heard twice): the coach's line at ~13 s loses to a later one.
  const early = narrate(["Within minutes two suspended walkways fell into the crowd and 114 people were dead.", ...calmLines(12), "Later that night the rescuers found twenty people trapped under the collapsed floor.", ...calmLines(24)]);
  const te = pickTeaser(early);
  assert.match(te.text, /trapped under the collapsed floor/);
  assert.ok(te.from >= 60);
});

test("a resumed run: the teaser-laid word list goes back to the plain transcript, exactly (Tacoma 0c011f51: scenes ended 10 s past the recording)", () => {
  const words = narrate(lines);
  const total = words[words.length - 1].end;
  const t = pickTeaser(words, { totalSeconds: total });
  assert.ok(t, "a teaser is picked");
  const laid = withTeaser(words, t);
  assert.ok(laid.words[laid.words.length - 1].end > total + 5, "laid words run past the plain recording");
  assert.equal(wordsFitRecording(laid.words, total), false, "so they are not reused as this recording's transcript");
  assert.equal(wordsFitRecording(words, total), true);
  const marker = { offset: laid.offset, head: t.wordTo - t.wordFrom + 1 };
  const back = withoutTeaser(laid.words, marker);
  assert.deepEqual(back?.map((w) => [w.text, w.start, w.end]), words.map((w) => [w.text, w.start, w.end]), "the plain transcript is restored word for word");
  assert.equal(wordsFitRecording(back ?? [], total), true);
  assert.equal(withoutTeaser(laid.words, undefined), null, "no marker: nothing is guessed");
  assert.equal(withoutTeaser(laid.words, { offset: 5, head: 0 }), null);
});

test("the real Tacoma numbers: 893 words ending at 386.69 do not fit the 376.87 s recording", () => {
  assert.equal(wordsFitRecording([{ text: "America.", start: 386.27, end: 386.69 }], 376.87), false);
  assert.equal(wordsFitRecording([{ text: "America.", start: 376.4, end: 376.8 }], 376.87), true);
});

test("an older pack that never recorded its teaser: the teaser is read back out of the words, exactly", () => {
  const words = narrate(lines);
  const total = words[words.length - 1].end + 0.2;
  const t = pickTeaser(words, { totalSeconds: total });
  assert.ok(t);
  const laid = withTeaser(words, t);
  const filmSeconds = total + laid.offset;
  const got = inferTeaser(laid.words, filmSeconds, total);
  assert.ok(got, "found");
  assert.ok(Math.abs(got.from - t.from) < 0.01 && Math.abs(got.seconds - t.seconds) < 0.01 && Math.abs(got.offset - laid.offset) < 0.01, `${JSON.stringify(got)} vs ${t.from}/${t.seconds}/${laid.offset}`);
  assert.equal(inferTeaser(words, total, total), null, "a film with no teaser: nothing is inferred");
  // Jeddah Tower, Dec 17: the last shot ended well past the words. The teaser is read from the words, not the film's length.
  for (const filmSeconds of [total + laid.offset + 4.5, total + 2, 0]) {
    const again = inferTeaser(laid.words, filmSeconds, total);
    assert.ok(again && Math.abs(again.from - t.from) < 0.01 && Math.abs(again.seconds - t.seconds) < 0.01, `film ${filmSeconds}: ${JSON.stringify(again)}`);
  }
});

test("the film opens on the failure as it happens, not on a contract with a big number (films 570, 572 and 578, 20-21 Dec 2026)", () => {
  const words = narrate([
    ...calmLines(14),
    "In December of 1971, a construction contract worth about $39 million was awarded.",
    ...calmLines(12, 30),
    "If the wall collapsed, the towns below the dam would have minutes to run.",
    ...calmLines(3, 60),
    "At 11.55 in the morning, the crest of the dam sagged, and collapsed into the hole.",
    "Two minutes later, the right third of the dam broke apart.",
    ...calmLines(20, 70),
  ]);
  assert.match(String(pickTeaser(words)?.text), /^At 11\.55 in the morning, the crest of the dam sagged/);
});

test("another disaster told as a comparison, or a lesson at the end, never opens the film", () => {
  const words = narrate([
    ...calmLines(14),
    "At noon the first chain snapped, and the bridge fell into the river below.",
    ...calmLines(10, 30),
    "Years later another bridge collapsed at rush hour and dropped into the water in seconds.",
    ...calmLines(40, 50),
    "Two minutes after midnight, a dam collapsed and the water tore through the town.",
    ...calmLines(14, 95),
  ]);
  assert.match(String(pickTeaser(words)?.text), /the first chain snapped/);
});

test("Surfside replay: a before-the-collapse alarm log is not the actual collapse", () => {
  const words = narrate([
    ...calmLines(14),
    "About seven minutes before the tower fell, the fire alarm system recorded a trouble signal.",
    ...calmLines(8,40),
    "At noon the deck collapsed and the floors tore away from the tower columns.",
    ...calmLines(22,70),
  ]);
  const t=pickTeaser(words);
  assert.ok(t);
  assert.match(t.text,/deck collapsed and the floors tore away/);
  assert.doesNotMatch(t.text,/trouble signal/);
});

test("a nature or science film can open on an actual standalone discovery rather than a false disaster", () => {
 const words=narrate([
   ...calmLines(14),
   "The researchers discovered a new species living in the dark water beneath the ice.",
   ...calmLines(24,40)
 ]);
 assert.match(pickTeaser(words)?.text??"",/researchers discovered a new species/);
});


test("real run 722: a negated failure plus a possible explanation loses to an asserted event", () => {
  const words = narrate([
    ...calmLines(14),
    "The rig never let go.",
    "It is possible that the first explosion had already damaged the cables to the sea floor.",
    ...calmLines(9,40),
    "The pipe ruptured and the gas erupted into the open air in seconds.",
    ...calmLines(24,80)
  ]);
  assert.match(pickTeaser(words)?.text ?? "", /pipe ruptured/);
});


test("pause-split clause ending with comma cannot be the last words of a teaser", () => {
  const words = narrate([
    ...calmLines(14),
    "At noon the rig tilted, rolled over and sank into the deep water with its deck still burning,",
    "on the evening after the people from the crew had already been rescued.",
    ...calmLines(9,40),
    "The pipe ruptured and the gas erupted into the open air in seconds.",
    ...calmLines(24,80)
  ]);
  const comma = words.findIndex((w) => w.text === "burning,");
  for (const w of words.slice(comma + 1)) { w.start += 0.2; w.end += 0.2; }
  assert.ok(teaserSentences(words).some((s) => s.text.endsWith("burning,")));
  const t = pickTeaser(words);
  assert.ok(t);
  assert.doesNotMatch(t.text, /,$/);
  assert.match(t.text, /pipe ruptured/);
});


test("actual human stakes and action qualify without a specialist mechanism word", () => {
  const words = narrate([
    ...calmLines(14),
    "The drill pipe had buckled and moved off center during the test.",
    ...calmLines(9,40),
    "More than a hundred survivors escaped by lifeboat and raft, and some jumped from the burning rig into the sea.",
    ...calmLines(24,80)
  ]);
  assert.match(pickTeaser(words)?.text ?? "", /survivors escaped/);
});


// 722: the first explicit question was late, yet it and the human stakes already exist in the voice.
test("a source-bound two-cut opening fits question by 15s, keeps every body word and repeats after 60s", () => {
 const question = narrate(["How did experienced people read a warning and talk themselves out of it?"]).map(w=>({...w,start:Math.round((w.start+55)*1000)/1000,end:Math.round((w.end+55)*1000)/1000}));
 const human = narrate(["More than a hundred survivors escaped by lifeboat and raft, and some jumped from the burning rig into the sea."]).map(w=>({...w,start:Math.round((w.start+967.7)*1000)/1000,end:Math.round((w.end+967.7)*1000)/1000}));
 const begin = narrate(["The story began on a quiet evening at sea.","There was a question that needed attention."]);
 const tail = narrate(["The investigation examined what had happened."]).map(w=>({...w,start:w.start+1600,end:w.end+1600}));
 const words = [...begin,...question,...human,...tail];
 const teaser=pickOpeningTeaser(words,{totalSeconds:1800});
 assert.ok(teaser?.segments, "two exact excerpts");
 const placed=withTeaser(words,teaser);
 const firstQuestion=placed.words.find(w=>w.text==="How");
 const repeats=placed.words.filter(w=>w.text==="How");
 assert.ok(firstQuestion.start<15);
 assert.ok(repeats[1].start-repeats[0].start>=60-0.001);
 assert.deepEqual(withoutTeaser(placed.words,{offset:placed.offset,head:placed.headWords}).map(w=>[w.text,w.start,w.end]),words.map(w=>[w.text,Math.round(w.start*1000)/1000,Math.round(w.end*1000)/1000]));
 assert.match(teaserFilter(teaser),/amix=inputs=3/);
 assert.throws(()=>teaserFilter({...teaser,segments:[teaser.segments[0],{...teaser.segments[1],at:0}]}),/Invalid opening teaser/);
});

test("do not delay an already early substantive question or force a repeat too soon",()=>{
 const q=narrate(["Why did the experienced crew ignore the warning?"]);
 const event=narrate(["More than a hundred survivors escaped by lifeboat and raft, and some jumped from the burning rig into the sea."]).map(w=>({...w,start:w.start+130,end:w.end+130}));
 const tail=narrate(["The record was examined."]).map(w=>({...w,start:w.start+400,end:w.end+400}));
 const early=pickOpeningTeaser([...q.map(w=>({...w,start:w.start+10,end:w.end+10})),...event,...tail],{totalSeconds:500});
 assert.equal(early,null);
 const tooSoon=pickOpeningTeaser([...q.map(w=>({...w,start:w.start+25,end:w.end+25})),...event,...tail],{totalSeconds:500});
 assert.ok(tooSoon && !tooSoon.segments);
});

test("Old River 705: a long, context-poor flow statistic does not crowd out its own linked central question",()=>{
  const spread=(text,start,end)=>{const w=text.split(" ");const d=(end-start)/w.length;return w.map((text,i)=>({text,start:Math.round((start+i*d)*1000)/1000,end:Math.round((start+(i+1)*d-0.01)*1000)/1000}));};
  const intro=spread("In April of 1973 a concrete wall fell into the Mississippi River.",0,10.2);
  const setup=spread("The Mississippi River had been trying to leave its own bed for more than 100 years.",62.07,67.55);
  const middle=spread("It had found a shorter way to the sea.",68.31,70.11);
  const question=spread("Why would the biggest river in America want to leave its own bed?",73.47,77.61);
  const flow=spread("The Low Sill was taking more water than it had ever taken. Around half a million cubic feet every second went through those gates.",1001,1010.74);
  const end=spread("The river is still pushing.",2000,2004);
  const source=[...intro,...setup,...middle,...question,...flow,...end];
  const r=pickOpeningTeaser(source,{totalSeconds:2150.52});
  assert.ok(r?.segments,"a bounded setup plus the original question");
  assert.match(r.text,/Mississippi River had been trying/);
  assert.match(r.text,/Why would the biggest river/);
  assert.ok(r.seconds<15 && r.offset<=15);
  const placed=withTeaser(source,r);
  assert.equal(placed.words.length,source.length+placed.headWords);
  assert.ok(placed.words.find(w=>w.text==="Why").end<15);
  for(const seg of r.segments) assert.ok(r.offset+seg.from-seg.at>=60-.001);
  assert.match(teaserFilter(r),/amix=inputs=3/);
  // An unrelated nearby stat must not be substituted just because it fits.
  const unrelated=spread("A company had been discussing really large sums of money for more than 100 years.",62.07,67.55);
  const other=pickOpeningTeaser([...intro,...unrelated,...middle,...question,...flow,...end],{totalSeconds:2150.52});
  assert.ok(!other?.segments || !/company had been discussing/.test(other.text));
});

test("fresh 705 source-clock regression: quiet padding and the actual body offset permit the 56s setup without an early repeat",()=>{
  const spread=(text,start,end)=>{const w=text.split(" ");const d=(end-start)/w.length;return w.map((text,i)=>({text,start:Math.round((start+i*d)*1000)/1000,end:Math.round((start+(i+1)*d-0.001)*1000)/1000}));};
  const intro=spread("In April of 1973, a concrete wall fell into the Mississippi River.",0,9.03);
  const setup=spread("The Mississippi River had been trying to leave its own bed for more than 100 years.",56.134,60.973);
  const middle=spread("It had found a shorter way to the sea.",61.694,63.394);
  const question=spread("Why would the biggest river in America want to leave its own bed?",66.373,70.053);
  const flow=spread("The Low Sill was taking more water than it had ever taken. Around half a million cubic feet every second went through those gates.",1001,1010.74);
  const end=spread("The river is still pushing.",2000,2004);
  const r=pickOpeningTeaser([...intro,...setup,...middle,...question,...flow,...end],{totalSeconds:2150.52});
  assert.ok(r?.segments);
  assert.match(r.text,/Mississippi River had been trying/);
  assert.ok(r.segments[0].from<60 && r.segments[0].to-r.segments[0].from>=5);
  assert.ok(r.offset+r.segments[0].from>=60 && r.offset<=15);
  for(const s of r.segments) assert.ok(r.offset+s.from-s.at>=60-.001);
  const earlier=[...setup,...middle,...question].map(w=>({...w,start:w.start-10,end:w.end-10}));
  const rejected=pickOpeningTeaser([...intro,...earlier,...flow,...end],{totalSeconds:2150.52});
  assert.ok(!rejected?.segments || rejected.offset+rejected.segments[0].from>=60);
});

test("fresh Old River 705: a second question adding real near-loss stakes wins only with its complete spoken context",()=>{
  const spread=(text,start,end)=>{const w=text.split(" ");const d=(end-start)/w.length;return w.map((text,i)=>({text,start:Math.round((start+i*d)*1000)/1000,end:Math.round((start+(i+1)*d-.001)*1000)/1000}));};
  const intro=spread("In April of 1973 a concrete wall fell into the Mississippi River.",0,9.03);
  const premise=spread("The Mississippi River had been trying to leave its own bed for more than 100 years.",56.134,60.973);
  const route=spread("It had found a shorter way to the sea.",61.694,63.394);
  const referent=spread("This one structure was in the way.",64.134,65.714);
  const first=spread("Why would the biggest river in America want to leave its own bed?",66.373,70.053);
  const second=spread("And why did the one thing holding it there nearly wash away?",70.873,74.073);
  const flow=spread("The Low Sill was taking more water than it had ever taken. Around half a million cubic feet every second went through those gates.",1001,1010.74);
  const end=spread("The river is still pushing.",2000,2004);
  const make=(r=referent,q=second)=>[...intro,...premise,...route,...r,...first,...q,...flow,...end];
  const words=make();
  const chosen=pickOpeningTeaser(words,{totalSeconds:2150.52});
  assert.ok(chosen?.segments);
  assert.match(chosen.text,/shorter way to the sea.*structure was in the way.*nearly wash away/);
  assert.doesNotMatch(chosen.text,/Why would the biggest river/);
  assert.ok(chosen.offset<=15);
  assert.ok(chosen.segments.every(s=>chosen.offset+s.from-s.at>=60-.001));
  const moved=withTeaser(words,chosen);
  assert.deepEqual(withoutTeaser(moved.words,{offset:moved.offset,head:moved.headWords}),words);
  const ungrounded=spread("This was a strange and unexpected decision.",64.134,65.714);
  assert.match(pickOpeningTeaser(make(ungrounded),{totalSeconds:2150.52}).text,/Why would the biggest river/);
  const noNewRisk=spread("And why did it keep moving that way?",70.873,74.073);
  assert.match(pickOpeningTeaser(make(referent,noNewRisk),{totalSeconds:2150.52}).text,/Why would the biggest river/);
});

test("Teton 727: an absolute-clock event establishes the relative continuation; unintroduced peak/relative clocks cannot open", () => {
  const at = (text, start) => narrate([text]).map(w => ({...w,start:w.start+start,end:w.end+start}));
  const words = [
    ...at("At eleven fifty-five, the crest of the dam sagged and dropped into the water.", 836.28),
    ...at("Two minutes later, the reservoir broke through.", 842.54),
    ...at("At its peak, more than a million cubic feet of water poured through the gap every second.", 846),
    ...at("Some estimates put it above two million.", 853.75),
    ...at("Eleven people died. One, a young man named David Benson, was fishing on the river below the dam when the wall of water reached him.", 1026.96),
    ...at("The investigation continued in a different place with a number of technical studies and reports.", 1610),
  ];
  // The synthetic clock here exercises ranking; the independent 727 artifact
  // replay uses all 4356 actual words, not these approximated test timings.
  const r = pickOpeningTeaser(words,{totalSeconds:1620});
  assert.ok(r);
  assert.match(r.text,/^At eleven fifty-five, the crest of the dam sagged/);
  assert.match(r.text,/Two minutes later, the reservoir broke through/);
  assert.equal(pickOpeningTeaser(words.filter(w=>w.start>=842.54&&w.start<860),{totalSeconds:1620}),null);
});

test("actual Teton 755: an existing named crisis and substantial question inside 30s must not get a redundant late climax",()=>{
 const spread=(text,a,b)=>{const t=text.split(" ");return t.map((text,i)=>({text,start:a+(b-a)*i/t.length,end:a+(b-a)*(i+1)/t.length}));};
 const opening=[
  ...spread("The warning arrived one day too late.",0,1.98),
  ...spread("On June fifth, nineteen seventy-six, the Teton Dam failed.",2.64,6.12),
  ...spread("It washed away in one morning, and eleven people died.",6.9,9.88),
  ...spread("For about a month, water in the wells beside it had been rising fast.",10.62,14.4),
  ...spread("The readings reached its designers the day after.",15.14,17.78),
  ...spread("What was hiding in the rock under that dam?",18.34,20.42),
 ];
 const later=[
  ...spread("At eleven fifty-five, the crest of the dam sagged and dropped into the water.",841.23,846.1),
  ...spread("Two minutes later, the reservoir broke through.",846.4,848.99),
  ...spread("The investigation continued in a different place.",1600,1604),
 ];
 const words=[...opening,...later];
 assert.ok(pickTeaser(words,{totalSeconds:1624}),"standalone climax still exists");
 assert.equal(pickOpeningTeaser(words,{totalSeconds:1624}),null,"do not push the existing question later; 15s goal still unmet");
 // A non-event or hypothetical opener is not protected by this rule.
 const quiet=[...spread("The dam might have failed if the ground moved.",2.64,6.12),...opening.filter(w=>w.start>=10.62),...later];
 assert.ok(pickOpeningTeaser(quiet,{totalSeconds:1624}));
});


test("opening question edit permutes every PCM frame and word once; rejects non-quiet or stale source",async()=>{
 const {encodeWav16,wavLayout}=await import("../src/wav.mjs");
 const {voiceCoach}=await import("../src/voice-coach.mjs");
 const spread=(text,a,b)=>{const t=text.split(" ");return t.map((text,i)=>({text,start:a+(b-a)*i/t.length,end:a+(b-a)*(i+1)/t.length}));};
 const words=[
  ...spread("The warning arrived one day too late.",0,1.98),
  ...spread("On June fifth, nineteen seventy-six, the Teton Dam failed.",2.64,6.12),
  ...spread("It washed away in one morning, and eleven people died.",6.9,9.88),
  ...spread("For about a month, water in the wells beside it had been rising fast.",10.62,14.4),
  ...spread("The readings reached its designers the day after.",15.14,17.78),
  ...spread("What was hiding in the rock under that dam?",18.34,20.42),
  ...spread("The dam stood in eastern Idaho.",21,22.86),
 ];
 const candidate=voiceCoach({words}).openingQuestionEdit;
 const rate=8000,frames=rate*24,ch=[new Float32Array(frames),new Float32Array(frames)];
 // Non-musical test signal only, unique per frame/channel within each spoken interval.
 for(const w of words)for(let j=Math.ceil(w.start*rate);j<Math.floor(w.end*rate);j++){
  ch[0][j]=((j*137)%101-50)/100;ch[1][j]=((j*113)%103-51)/100;
 }
 // Preserve trailing source audio after last aligned word, not just last word end.
 ch[1][frames-10]=.2;
 const original=encodeWav16(ch,rate),before=new Uint8Array(original.slice(0)),layout=wavLayout(original);
 const r=prepareOpeningQuestionMove(original,words,candidate);
 assert.equal(r.frames,frames);assert.equal(r.seconds,24);assert.equal(r.words.length,words.length);
 assert.equal(new Set(r.wordMap.map(x=>x.index)).size,words.length);
 const expected=new Uint8Array(original.byteLength);expected.set(before.subarray(0,layout.dataStart));
 let pos=layout.dataStart;
 for(const x of r.ranges){ const b=before.subarray(layout.dataStart+x.from*layout.frameBytes,layout.dataStart+x.to*layout.frameBytes);expected.set(b,pos);pos+=b.length; }
 assert.deepEqual(new Uint8Array(r.audio),expected);assert.deepEqual(new Uint8Array(original),before);
 r.wordMap.forEach((m,i)=>{assert.equal(r.words[i].text,words[m.index].text);assert.ok(Math.abs(r.words[i].start-m.shift-words[m.index].start)<1e-8);});
 const q=r.words.filter(w=>w.text==="What")[0];assert.ok(q.start<11);
 const stale={...candidate,sourceWindows:candidate.sourceWindows.map((w,i)=>i===1?{...w,from:w.from+.02}:w)};
 assert.throws(()=>prepareOpeningQuestionMove(original,words,stale),/does not match/);
 ch[1][Math.round(candidate.sourceWindows[0].to*rate)]=.4;
 assert.throws(()=>prepareOpeningQuestionMove(encodeWav16(ch,rate),words,candidate),/not quiet/);
});
