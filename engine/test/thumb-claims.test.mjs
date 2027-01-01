import assert from "node:assert/strict";
import { test } from "node:test";
import { inDigits } from "../src/spoken-digits.mjs";
import { thumbClaims } from "../src/thumb-claims.mjs";

test("stake lines: a distance left, a wrong verdict, a first filling, a counted toll, spelled numbers", () => {
  const said = (text) => thumbClaims(text).map((c) => c.words);
  assert.deepEqual(said("Between the two holes there were about 150 feet left."), ["150 FEET LEFT"]);
  assert.deepEqual(said("And he declared the dam safe."), ["DECLARED SAFE"]);
  assert.deepEqual(said("The test said it was not."), ["THE TEST SAID NO"]);
  assert.ok(said("They built a dam that failed the first time it held water.").includes("FAILED FIRST FILLING"));
  assert.ok(said("In the end, two thousand two hundred and nine people were counted dead.").includes("2,209 DEAD"));
  assert.ok(!said("In twenty-four hours, six inches of rain fell on the mountains.").some((w) => w.startsWith("GONE")));
  assert.equal(inDigits("in eighteen eighty-nine, one man"), "in 1889, one man");
  assert.equal(inDigits("seventy\u2011three seconds"), "73 seconds");
  assert.equal(inDigits("O\u2011rings and 3\u20114 feet"), "O-rings and 3\u20114 feet");
});

test("a wall of a stated size that fell is a claim about it", () => {
  assert.deepEqual(thumbClaims("In April of 1973, a 67-foot concrete wall fell into the river.").map((c) => c.words), ["67-FOOT WALL FELL"]);
});

test("the strange fact and the amount only this event has come before a line any disaster could wear", () => {
  const said = (text) => thumbClaims(text).map((c) => c.words);
  assert.deepEqual(said("Around 11:30, both bulldozers were swallowed by the growing hole."), ["BULLDOZERS SWALLOWED"]);
  assert.deepEqual(said("Around 80 billion gallons of water poured out over the next few hours."), ["80 BILLION GALLONS"]);
  assert.deepEqual(said("Around eighty billion gallons of water poured out."), ["80 BILLION GALLONS"]);
  assert.equal(inDigits("around 80 billion gallons, $2 billion and five point five million"), "around 80 billion gallons, $2 billion and five point five million");
  assert.equal(said("There was a problem with the site, and the engineers knew about it. Both bulldozers were swallowed by the hole.")[0], "BULLDOZERS SWALLOWED");
  // People are never a strange fact; a plan, a guess, a rate or a denial is no amount that got loose.
  for (const no of ["Two workers were swallowed by the hole.", "The reservoir would hold 80 billion gallons.", "Up to 80 billion gallons poured out.", "It leaked 9,000 gallons a minute.", "No bulldozers here: the trucks were not swept away.", "If the wall broke, 2 million tons fell."])
    assert.ok(!said(no).some((w) => /SWALLOWED|SWEPT|GALLONS|TONS/.test(w)), no);
});

test("a warning or knowledge that came after the event is no claim that they were warned or knew", () => {
  const words = (/** @type {string} */ text) => thumbClaims(text).map((c) => c.words).filter((w) => /WARNED|KNEW|IGNORED/.test(w));
  for (const no of [
    // docs/voices/v5/26-deepwater-horizon-v5.txt: true, but 6 years too late to have warned anybody.
    "The Chemical Safety Board, writing six years after the explosion, warned that some of the hidden faults it found in this blowout preventer could still go undetected in others already sitting on wells.",
    "Years later, engineers warned that the same weak bolts were still in use.",
    "The final report warned that other dams had the same flaw.",
    "Investigators warned that other bridges could fail the same way.",
    "The review board published its report that winter. It warned that other dams had the same flaw.",
    "Since the collapse, inspectors have warned that other bridges carry the same cracks.",
    "They warned the owners about the other weak dams soon after the flood.",
    "After the collapse, the engineers knew why the weak rod had failed.",
    "Only later the engineers knew how dangerous the crack was.",
  ]) assert.deepEqual(words(no), [], no);
  for (const [yes, ...claim] of [
    // docs/voices/v5/24-johnstown-flood-v5.txt
    ['More than 8 years before the Johnstown Flood, a steel company warned the owners of a dam, in writing, that it would be "a perpetual menace to the lives and property" of the people below.', "WARNED 8 YEARS BEFORE", "THEY WERE WARNED"],
    ["Geologists warned that the rock was fractured.", "THEY WERE WARNED"],
    ["Engineers warned the owners that the wall was weak, and two weeks later it collapsed.", "THEY WERE WARNED"],
    ["Years after the explosion, the board found that engineers had warned the company about the faults.", "THEY WERE WARNED"],
    ["Two years after it opened, inspectors warned the owners that the deck had cracks.", "THEY WERE WARNED"],
    ["Four years before the collapse, a report warned that the joint was corroded.", "WARNED 4 YEARS BEFORE", "THEY WERE WARNED"],
    ["Investigators later learned the company knew about the leaks.", "THEY KNEW"],
    ["The tank groaned each time it filled, and those warnings were ignored.", "THEY IGNORED IT"],
  ]) assert.deepEqual(words(yes), claim, yes);
});

test("work hours are not a death toll", () => {
  const words = (/** @type {string} */ text) => thumbClaims(text).map((c) => c.words);
  assert.deepEqual(words("In all, the repairs took more than two million work hours."), []);
  assert.deepEqual(words("The flood took 431 lives."), ["431 DEAD"]);
  assert.deepEqual(words("The flood took more than 2,000 people."), ["2,000 DEAD"]);
});

test("facts only one event has: its age, its wind, a warning years before, how few, how big", () => {
  const says = (/** @type {string} */ t) => thumbClaims(t).map((c) => c.words);
  assert.ok(says("The work was still going on when the bridge was about four months old.").includes("4 MONTHS OLD"));
  assert.ok(says("The wind through the Narrows is blowing at about forty miles an hour.").includes("40 MPH WIND"));
  assert.ok(says("That was a written warning from a licensed engineer, three years before the collapse.").includes("WARNED 3 YEARS BEFORE"));
  assert.ok(says("She carried more than 2,200 people and only 20 lifeboats.").includes("ONLY 20 LIFEBOATS"));
  assert.ok(says("The two sides met under the sea. They were 14 inches apart.").includes("14 INCHES APART"));
  assert.ok(says("The dam stands 726 feet high.").includes("726 FEET HIGH"));
  assert.ok(says("The tower fell. It took less than 12 seconds.").includes("GONE IN 12 SECONDS"));
  // Not this thing, not sure, not before the event, or about people: no claim.
  for (const no of ["The average American dam is now around 60 years old.", "If the bridge was 4 months old, it would still move.", "The wall could stand a wind of 40 miles an hour.",
    "The report warned, 3 years after the collapse, of new danger.", "There were only 20 workers on the site.", "The pumps ran all night. It took 12 seconds.", "The dam was maybe 726 feet high.", "The model is 20 feet high."]) assert.deepEqual(says(no).filter((w) => /OLD|WIND|BEFORE|ONLY|GONE|FEET/.test(w)), [], no);
});

test("how long the thing burned is a line, only when the film says it as a fact", () => {
  const said = (text) => thumbClaims(text).map((c) => c.words);
  assert.deepEqual(said("The rig, Deepwater Horizon, burned for two days and sank into water a mile deep."), ["BURNED 2 DAYS"]);
  for (const no of ["The rig would burn for two days.", "The lamps burned for two days.", "It never burned for two days.", "If it burned for two days, it would sink.", "It may have burned for two days."])
    assert.ok(!said(no).some((w) => /BURNED/.test(w)), no);
});

test("the fault itself is a line (25 Dec): said as a fact, of this thing, never of another", () => {
  const said = (text) => thumbClaims(text).map((c) => c.words);
  for (const [text, words] of [
    ["The plates were on the drawings for anyone to check. For forty years, nobody did.", "MISSED FOR 40 YEARS"],
    ["The warnings were ignored for eight years.", "IGNORED 8 YEARS"],
    ["Its two control pods had both been wired wrongly.", "WIRED WRONG"],
    ["It was a design error, made in the nineteen sixties.", "A DESIGN MISTAKE"],
    ["The bridge carried traffic with critical plates that were too thin.", "TOO THIN"],
    ["The cause turned out to be a crack smaller than a grain of rice, in a place no inspector could see.", "RICE-SIZED CRACK"],
    ["You will understand the hidden flaw in the rock.", "HIDDEN FLAW"],
    ["Woodvale, a town of mill families, had no warning at all.", "NO WARNING"],
  ]) assert.ok(said(text).includes(words), `${text} -> ${said(text).join(" | ")}`);
  for (const no of ["The cause was different, a set of steel plates that were too thin.", "If the plates were too thin, it would bend.", "The pods were not wired wrongly.", "They had almost no warning.", "Imagine a hidden crack in the steel."])
    assert.deepEqual(said(no).filter((w) => /THIN|WRONG|WARNING|HIDDEN/.test(w)), [], no);
  // The builders were warned, one town was not: the two lines side by side would call each other a lie.
  assert.ok(!said("The engineer had warned the owners that the dam was unsafe. Woodvale had no warning at all.").includes("NO WARNING"));
});

test("a part named while explaining is no cause; a lost-power fact is a line (Oroville and Key Bridge films, 31 Dec)", async () => {
  const { smallCause } = await import("../src/packaging.mjs");
  assert.equal(smallCause("The second way out is a small valve called the river outlet. It handles 5,000 cubic feet a second."), "");
  assert.equal(smallCause("The dam had a single valve that let water out."), "");
  assert.equal(smallCause("It was a small change in how a few steel rods were arranged."), "A SMALL CHANGE");
  assert.equal(smallCause("A single crack in the weld caused the collapse."), "A SINGLE CRACK");
  const words = (/** @type {string} */ s) => thumbClaims(s).map((c) => c.words);
  assert.deepEqual(words("The board found that the ship suffered 2 power outages, the second after it left port."), ["LOST POWER TWICE"]);
  assert.deepEqual(words("The tsunami flooded the generators and the plant lost all power."), ["LOST POWER"]);
  assert.deepEqual(words("The ship never lost power."), []);
  assert.deepEqual(words("If the plant lost power, the pumps would stop."), []);
  assert.deepEqual(words("The corridor will close if bridge power is lost."), []);
});

test("the lines three real films lacked: a wrong verdict, the leak before the break, no outside review, too weak (31 Dec 2026, lane T)", () => {
  const words = (/** @type {string} */ s) => thumbClaims(s).map((c) => c.words);
  assert.ok(words("At a meeting residents were told by the town's official that the building was in very good shape. Three years later it collapsed.").includes('"VERY GOOD SHAPE"'));
  assert.deepEqual(words("Nobody said that the building was in very good shape."), []);
  assert.ok(words("There were cracks in the concrete, and leaks where the dam met the canyon walls.").includes("CRACKED AND LEAKING"));
  assert.ok(words("City engineers were exempt from outside review. The dam collapsed that night.").includes("NO OUTSIDE REVIEW"));
  assert.ok(words("The connection was short of the code: it was too weak for what it was supposed to carry.").includes("TOO WEAK"));
  assert.ok(words("The hotel was barely a year old.").includes("ONE YEAR OLD"));
  assert.ok(words("The connection carried only about sixty percent of the ultimate capacity that the code required.").includes("ONLY 60% STRENGTH"));
});

test("a story no pattern was written for still says what was wrong (Willow Island, Buffalo Creek, Skyway, 1 Jan 2027)", () => {
  const words = (/** @type {string} */ s) => thumbClaims(s).map((c) => c.words);
  assert.ok(words("The concrete at the top of that wall was one day old.").includes("1-DAY-OLD CONCRETE"));
  assert.ok(words("Dam Number Three had no real spillway.").includes("NO SPILLWAY"));
  assert.ok(words("Its two ends touched the hillsides, but its middle stood on old sludge.").includes("BUILT ON SLUDGE"));
  assert.ok(words("Nobody had ever designed that dam.").includes("NOBODY DESIGNED IT"));
  assert.ok(words("Four times in eight years, a ship had already hit the barriers around its main piers.").includes("HIT 4 TIMES BEFORE"));
  for (const s of ["If a dam had no spillway, it would fail.", "Did it have no spillway?", "The dam was not built on sand.", "Her son was one day old."]) assert.deepEqual(words(s), [], s);
});
