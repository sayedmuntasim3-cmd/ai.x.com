import {attachSpokenAccents} from "./said-drawings.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { saidDrawings, saidMoments } from "./said-drawings.mjs";
import { applyVisualPlan } from "./visual-plan.mjs";

const clocks = (/** @type {string} */ s) => saidDrawings(s).filter((d) => d.template === "clockface").map((d) => `${d.data.about ? "~" : ""}${d.data.hour}:${String(d.data.minute).padStart(2, "0")}`);
const sizes = (/** @type {string} */ s) => saidDrawings(s).filter((d) => d.template === "toscale").map((d) => `${d.data.about} ${d.data.feet} ${d.data.way} ${d.data.text}`.trim());

test("a clock time said in words is read as the time it names", () => {
  assert.deepEqual(clocks("At about nine forty-one, they closed one of the seals."), ["~9:41"]);
  assert.deepEqual(clocks("At fourteen minutes past ten, the manager sent an email."), ["10:14"]);
  assert.deepEqual(clocks("Around half past five in the morning, the water reached the ocean."), ["~5:30"]);
  assert.deepEqual(clocks("At about a quarter to three came a third."), ["~2:45"]);
  assert.deepEqual(clocks("It was about two and a half minutes to midnight."), []);
  assert.deepEqual(clocks("At seven o'clock, the visitors met."), ["7:00"]);
});

test("what only looks like a time draws no clock", () => {
  for (const s of ["It usually fell apart in fifteen minutes to an hour.", "The company built the tank at five twenty-nine Commercial Street.", "The collapse did not begin at one twenty-two in the morning.",
    "Before eleven o'clock, the sheriffs were warned.", "It took five to nine men.", "About twelve minutes after the first alarm it sounded.", "In nineteen twenty-six the dam was finished."]) assert.deepEqual(clocks(s), [], s);
});

test("a height, a depth and a length in feet keep the voice's own number and its about", () => {
  assert.deepEqual(sizes("It stood about one hundred and ninety-five feet above the stream bed."), ["about 195 up high"]);
  assert.deepEqual(sizes("in about five thousand feet of water, forty miles out"), ["about 5000 down of water"]);
  assert.deepEqual(sizes("The dam was six hundred and sixty-one feet long."), ["661 long long"]);
  assert.deepEqual(sizes("a lone slab more than a hundred feet high"), ["over 100 up high"]);
  assert.deepEqual(sizes("a concrete wall 67 feet long"), ["67 long long"]);
});

test("a range, a height over the sea, a distance down the river and a few feet draw no size", () => {
  for (const s of ["they stopped fourteen to sixteen feet down", "nine hundred and one feet above sea level", "a hundred and fifty feet below the toe of the dam", "a hole three feet deep", "forty cubic feet a second"]) assert.deepEqual(sizes(s), [], s);
});

test("people and stretches of time are counted, an age, a part or a rate is not", () => {
  const counts = (/** @type {string} */ s) => saidDrawings(s).filter((d) => d.template === "people" || d.template === "span").map((d) => `${d.template} ${d.data.value} ${d.data.text}`);
  assert.deepEqual(counts("The explosion killed eleven men."), ["people 11 men"]);
  assert.deepEqual(counts("There were one hundred and twenty-six people on board."), ["people 126 people"]);
  assert.deepEqual(counts("It would flow for eighty-seven days."), ["span 87 days"]);
  for (const s of ["He was forty years old.", "It was built fifty years ago.", "Seven of the eleven men worked below.", "about forty years", "between ten and twelve days", "three men", "forty-one hundred people"]) assert.deepEqual(counts(s), [], s);
});

test("each is placed on its own words, once, and the film keeps its length", () => {
  const text = "The men met on the deck. At seven o'clock, they sat down. They had left the shore at seven o'clock.".split(" ");
  const words = text.map((w, i) => ({ text: w, start: 60 + i * 0.4, end: 60.35 + i * 0.4 }));
  const moments = saidMoments([{ words }]);
  assert.equal(moments.length, 1);
  assert.ok(Math.abs(moments[0].at - (words[6].start - 0.3)) < 0.45);
  const video = Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, type: "clip", url: `u${i}`, start: 30 + i * 6, end: 36 + i * 6, frames: 180 }));
  const r = applyVisualPlan(video, { moments }, { captions: [{ words }], fps: 30 });
  assert.equal(r.placed.length, 1);
  assert.equal(r.video.reduce((a, v) => a + v.frames, 0), 1800);
});

test("a date, a distance in miles and a volume are read out of the words; rates, areas, ranges and depths are not", () => {
  const of = (/** @type {string} */ line) => saidDrawings(line).filter((d) => ["calpage", "distance", "cube"].includes(d.template)).map((d) => d.data);
  assert.deepEqual(of("And on June fifth, nineteen seventy-six, it washed away."), [{ month: 6, day: 5, year: 1976 }]);
  assert.deepEqual(of("On December twenty-second, he wrote again."), [{ month: 12, day: 22 }]);
  assert.deepEqual(of("And on May 14, the gates went up."), [{ month: 5, day: 14 }]);
  assert.deepEqual(of("It sat fourteen miles up the valley."), [{ miles: 14, about: "", text: "up the valley" }]);
  assert.deepEqual(of("More than three and a half billion gallons of water went into a narrow valley."), [{ value: 3.5e9, unit: "gallons", about: "more than" }]);
  assert.deepEqual(of("Scientists estimated about four point nine million barrels."), [{ value: 4.9e6, unit: "barrels", about: "about" }]);
  assert.deepEqual(of("It would hold thirty-eight thousand acre-feet."), [{ value: 38000, unit: "acre-feet", about: "" }]);
  for (const line of ["The gates passed 2 million cubic feet every second.", "Water covered 27,000 square miles.", "It moved at ten to fifteen miles an hour.", "They repaired eighty-eight miles of canals.",
    "It ran ten to twelve miles that day.", "Gas two miles down can fill a huge volume.", "They may first look at it.", "It was running at forty gallons a minute.", "It was not June fifth.", "On April thirty-first it fell."]) assert.deepEqual(of(line), [], line);
});

test("money, weight, speed, a percentage and a large count said in words are drawn, with the voice's own hedge", () => {
  const of = (/** @type {string} */ line) => saidDrawings(line).filter((d) => ["callout", "gauges", "share"].includes(d.template)).map((d) => d.template === "gauges" ? `${d.data.items[0].text} mph` : d.template === "share" ? `${d.data.value}% ${d.data.text}`.trim() : `${d.data.prefix}${d.data.value}${d.data.suffix} ${d.data.text}`.trim());
  assert.deepEqual(of("It cost two hundred and thirty-four million dollars."), ["$234 million"]);
  assert.deepEqual(of("The total came to about six hundred and twenty-eight thousand dollars in damages."), ["~$628000"]);
  assert.deepEqual(of("They settled for more than one point two billion dollars."), ["$1.2 billion+"]);
  assert.deepEqual(of("It weighed about thirteen thousand tons."), ["~13000 tons"]);
  assert.deepEqual(of("A wind of about forty miles an hour did it."), ["About 40 mph"]);
  assert.deepEqual(of("About twenty percent of the river went that way."), ["20% or so"]);
  assert.deepEqual(of("Nearly one hundred and ninety thousand people were told to leave."), ["~190000 people"]);
  for (const line of ["In November twenty eighteen, residents were told it was safe.", "In 2018 residents were told it was safe.", "It moved at thirty to forty miles an hour.", "It was twenty percent thinner.", "The load grew by about twenty percent.",
    "It carried three thousand pounds per square inch.", "They paid two thousand dollars a day.", "It was not a million dollars.", "A hundred dollars was missing.", "A one hundred percent chance."]) assert.ok(!of(line).some((x) => !/^40 mph$/.test(x)), `${line} ${of(line)}`);
});


test("a browserless plan fits spoken accents only to an open window on the original shot", () => {
  const plan = (line,extra={})=>{
    const video=[{id:"test",type:"clip",start:29,end:35,url:"image",...extra}];
    const words=line.split(" ").map((text,i)=>({text,start:30+.3*i,end:30+.3*i+.25}));
    attachSpokenAccents(video,words,70);
    return /** @type {any} */ (video[0]).moment;
  };
  const amount=plan("About seventeen hundred feet thick at its base.");
  assert.equal(amount?.data.text,"About 1,700 feet thick");
  assert.equal(amount?.at,30.1);
  const label=plan("Idaho Falls was downstream.");
  assert.equal(label?.template,"kinetic");
  assert.equal(label?.data.text,"Idaho Falls");
  for(const extra of [{locked:true},{owner:true},{type:"card"},{end:31},{map:{}},{graphic:{}},{frame:"print"},{visualPlan:true}])
    assert.equal(plan("Idaho Falls was downstream.",extra),undefined);
  for(const line of ["May and June passed.", "Over seventeen hundred feet thick.", "No more than seventeen hundred feet thick."])
    assert.equal(plan(line),undefined);
});

test("40 minute cue stress test keeps authored graphics and transitions across subjects",()=>{
  const lines=["Idaho Falls was downstream.","The workers reached Central Station.","About seventeen hundred feet thick at its base."];
  const video=Array.from({length:480},(_,i)=>({id:String(i),type:"clip",url:"still",start:i*5,end:i*5+5,frames:150,transition:"blur",
    ...(i%13===0?{graphic:{template:"mechanism"}}:{})}));
  const words=video.flatMap((v,i)=>lines[i%3].split(" ").map((text,j)=>({text,start:v.start+.4+j*.3,end:v.start+.6+j*.3})));
  const {placed}=attachSpokenAccents(video,words,2400);
  assert.ok(placed.length>0 && placed.length<=3);
  for (const m of placed){
    const v=video[Number(m.shot)];
    assert.ok(!v.graphic && m.at>=v.start && m.at+m.seconds<=v.end && m.seconds>=2.2);
  }
  assert.ok(video.every(v=>v.frames===150 && v.transition==="blur"));
});

test("digit clocks need a meridiem and retain AM/PM on an unseen voice", () => {
  assert.deepEqual(saidDrawings("It started at about 9:04 p.m.")[0].data, {hour:9, minute:4, about:true, text:"PM"});
  assert.deepEqual(clocks("By 12:00 AM the line was clear."), ["12:00"]);
  for (const s of ["Not at 9:04 PM.", "At 9:71 AM.", "At 13:41 pm.", "At 9:04 the ratio changed.", "At 12:40:01 PM."]) assert.deepEqual(clocks(s),[]);
});
