#!/usr/bin/env node
/**
 * A measured answer to one question: does the picture pipeline let a WRONG picture through?
 *
 *   node render/asset-rank/relevance-eval.mjs
 *
 * The cases below are human-labelled, not produced by the code: a shot's words and names, a candidate
 * record as an archive or a stock library would return it, and the verdict a documentary editor would
 * give. They are the mistakes the owner named (2 Dec 2026): another dam, another bridge, another
 * aircraft, another person, another country's street, a cartoon where footage was asked for.
 *
 * The gates under test are the ones that decide with text and metadata only (no CLIP, no network), in
 * the order the film uses them: the name gate (`aboutNames`), the hard filters (`refusal`: licence,
 * size, frame, another country), `notFootage`, and `strangerAsSubject`. Their failure mode is the
 * dangerous one: a false ACCEPT puts a misleading picture in a released film. A false REJECT only
 * costs a shot its first choice (the film holds the nearest verified pick instead).
 *
 * The output counts both. A change to any gate must be run through this fixture before it is merged.
 */
import { aboutNames, namesOtherCountry, notFootage, refusal, strangerAsSubject } from "./rerank.mjs";

/** A picture that passes every non-text gate, so the case tests the gate it is written for. */
const free = Object.freeze({ allowed: true, licenseId: "CC0-1.0" });
/** A thumbnail that was seen and is clean: text decisions are what these cases measure. */
const seen = Object.freeze({ total: 1, watermark: 0, offBy: 0 });

/**
 * @typedef {{ gate: "subject" | "country" | "footage" | "person" | "rights", shot: { named?: boolean, names?: string[], world?: { country?: string }, heard?: string, sentence?: string, queries?: string[] }, candidate: any, expect: "accept" | string }} Case
 */

/** @param {string} title @param {any} [extra] */
const archive = (title, extra = {}) => ({ source: "wikimedia", title: `File:${title}`, width: 2400, height: 1350, mediaType: "image", rights: free, ...extra });
/** @param {string} title @param {any} [extra] */
const stock = (title, extra = {}) => ({ source: "pixabay", title, width: 1920, height: 1080, mediaType: "video", rights: { allowed: true, licenseId: "PIXABAY" }, ...extra });

/** @type {Case[]} */
export const CASES = [
  // --- The named thing itself (mission 2: a dam must be THAT dam) ---
  { gate: "subject", shot: { named: true, names: ["Golden Gate Bridge"] }, candidate: archive("Golden Gate Bridge from the Marin Headlands, 1937.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Golden Gate Bridge"] }, candidate: archive("London Bridge, Lake Havasu City.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Golden Gate Bridge"] }, candidate: stock("a bridge in the fog"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Hoover Dam"] }, candidate: archive("Hoover Dam, Colorado River, 1936.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Hoover Dam"] }, candidate: archive("Aswan High Dam, Egypt.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Hoover Dam"] }, candidate: archive("Grand Coulee Dam spillway.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Boeing 737 MAX"] }, candidate: archive("Boeing 737 MAX 8 first flight.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Boeing 737 MAX"] }, candidate: archive("Airbus A320neo in flight.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Titanic"] }, candidate: archive("RMS Titanic leaving Southampton.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Titanic"] }, candidate: archive("Queen Mary 2 at sea.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Chernobyl"] }, candidate: archive("Chernobyl Nuclear Power Plant, reactor 4.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Chernobyl"] }, candidate: archive("Fukushima Daiichi nuclear plant.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Apollo 11"] }, candidate: archive("Apollo 11 Lunar Module Eagle on the Moon.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Apollo 11"] }, candidate: archive("Space Shuttle Atlantis on the pad.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Saturn V"] }, candidate: archive("Saturn V first stage, Apollo 11 launch.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Saturn V"] }, candidate: archive("Falcon 9 launch from the cape.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Panama Canal"] }, candidate: archive("Gatun Locks, Panama Canal.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Panama Canal"] }, candidate: archive("Suez Canal, Egypt.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Empire State Building"] }, candidate: archive("EmpireStateBuilding-1931.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Empire State Building"] }, candidate: archive("Chrysler Building, New York.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Howrah Bridge"] }, candidate: archive("Howrah Bridge, Kolkata.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Howrah Bridge"] }, candidate: archive("Brooklyn Bridge, New York.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Concorde"] }, candidate: archive("Concorde G-BOAC landing at Heathrow.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Concorde"] }, candidate: archive("Boeing 747-400 on the apron.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Rana Plaza"] }, candidate: archive("Rana Plaza collapse, Savar, 2013.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Rana Plaza"] }, candidate: archive("A garment worker in a textile factory.jpg"), expect: "off-subject" },
  { gate: "subject", shot: { named: true, names: ["Elon Musk"] }, candidate: archive("Elon Musk at SpaceX headquarters.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Elon Musk"] }, candidate: stock("crowd at a technology conference"), expect: "off-subject" },
  // Accents: archives write the same city both ways ("Bogotá" / "Bogota"). A name written with a
  // diacritic must still find its record, or a real place loses every picture it has.
  { gate: "subject", shot: { named: true, names: ["Bogotá"] }, candidate: archive("Bogota, Colombia, 1950.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Zürich"] }, candidate: archive("Zurich Hauptbahnhof, 1935.jpg"), expect: "accept" },
  { gate: "subject", shot: { named: true, names: ["Hoover Dam"] }, candidate: archive("Dam on the Colorado River.jpg"), expect: "off-subject" },

  // --- The film's own country (mission 2: another country's street is a wrong picture) ---
  { gate: "country", shot: { names: ["Howrah Bridge"], world: { country: "India" } }, candidate: archive("Howrah Bridge, Kolkata, India.jpg"), expect: "accept" },
  { gate: "country", shot: { names: ["Howrah Bridge"], world: { country: "India" } }, candidate: archive("Tower Bridge, London, United Kingdom.jpg"), expect: "another country" },
  { gate: "country", shot: { world: { country: "India" } }, candidate: stock("Bogotá street market, Colombia"), expect: "another country" },
  { gate: "country", shot: { world: { country: "India" } }, candidate: stock("Bengaluru traffic at night"), expect: "accept" },
  { gate: "country", shot: { world: { country: "United States" } }, candidate: archive("Grand Coulee Dam, Washington, USA.jpg"), expect: "accept" },
  { gate: "country", shot: { world: { country: "United States" } }, candidate: stock("Mumbai local train at rush hour"), expect: "another country" },

  // --- Footage, not a cartoon or a wedding (owner's judgement of film 993f09ea) ---
  { gate: "footage", shot: { queries: ["Hoover Dam"] }, candidate: stock("cartoon illustration of a dam"), expect: "not footage" },
  { gate: "footage", shot: { queries: ["Hoover Dam"] }, candidate: archive("Hoover Dam construction, 1935 newsreel.jpg"), expect: "accept" },
  { gate: "footage", shot: { queries: ["factory worker"] }, candidate: stock("businessman in front of a green screen"), expect: "not footage" },
  { gate: "footage", shot: { queries: ["green screen studio"] }, candidate: stock("green screen studio, film set"), expect: "accept" },

  // --- A stranger is not the film's person (mission 2.6) ---
  { gate: "person", shot: { heard: "He left home at fourteen." }, candidate: stock("smiling businessman portrait"), expect: "stranger as the subject" },
  { gate: "person", shot: { heard: "He left home at fourteen." }, candidate: archive("crowd outside the factory gate.jpg"), expect: "accept" },
  { gate: "person", shot: { heard: "She built the company from nothing." }, candidate: stock("young woman thinking at a desk"), expect: "stranger as the subject" },

  // --- The hard filters: licence, size, frame ---
  { gate: "rights", shot: {}, candidate: archive("Hoover Dam, 1936.jpg", { rights: { allowed: false, licenseId: "cc-by-nc" } }), expect: "licence" },
  { gate: "rights", shot: {}, candidate: archive("Hoover Dam, 1936.jpg", { width: 800, height: 450 }), expect: "too small" },
  { gate: "rights", shot: {}, candidate: stock("Hoover Dam drone", { width: 1080, height: 1920 }), expect: "too small" },
  { gate: "rights", shot: {}, candidate: stock("Hoover Dam drone", { width: 2160, height: 3840 }), expect: "not landscape" },
  { gate: "rights", shot: {}, candidate: archive("Hoover Dam, 1936.jpg", { width: 2000, height: 2400 }), expect: "accept" },
  { gate: "rights", shot: {}, candidate: archive("Hoover Dam, 1936.jpg"), expect: "accept" },
];

/**
 * The verdict the film's code path gives this candidate, in the film's own order.
 * @param {{ shot: any, candidate: any }} c
 * @returns {string} "accept" or the refusal's name
 */
export function verdict(c) {
  const s = c.shot ?? {};
  const cand = c.candidate;
  if (s.named && !aboutNames(cand, s.names ?? [])) return "off-subject";
  const refuse = refusal(cand, seen, s.world ?? {});
  if (refuse) return refuse;
  const footage = notFootage(cand.title, s.queries ?? []);
  if (footage) return footage;
  const stranger = strangerAsSubject(`${s.heard ?? ""} ${s.sentence ?? ""}`, cand.title);
  if (stranger) return stranger;
  return "accept";
}

/**
 * Run every case. `falseAccepts` is the only number that can put a wrong picture on screen;
 * `falseRejects` costs a shot its first choice.
 * @param {Case[]} [cases]
 */
export function evaluate(cases = CASES) {
  const rows = cases.map((c) => ({ ...c, got: verdict(c), ok: verdict(c) === c.expect }));
  const wrong = rows.filter((r) => !r.ok);
  return {
    total: rows.length,
    passed: rows.length - wrong.length,
    accuracy: rows.length ? (rows.length - wrong.length) / rows.length : 1,
    falseAccepts: wrong.filter((r) => r.expect !== "accept" && r.got === "accept").length,
    falseRejects: wrong.filter((r) => r.expect === "accept" && r.got !== "accept").length,
    byGate: Object.fromEntries([...new Set(rows.map((r) => r.gate))].map((g) => {
      const list = rows.filter((r) => r.gate === g);
      return [g, { cases: list.length, passed: list.filter((r) => r.ok).length }];
    })),
    wrong,
    rows,
  };
}

/** `node render/asset-rank/relevance-eval.mjs` prints the table a reviewer reads. */
function main() {
  const r = evaluate();
  for (const row of r.rows) {
    if (row.ok) continue;
    console.log(`FAIL ${row.gate}: expected "${row.expect}", got "${row.got}" — ${row.candidate.title}`);
  }
  for (const [gate, n] of Object.entries(r.byGate)) console.log(`${gate.padEnd(8)} ${n.passed}/${n.cases}`);
  console.log(`\n${r.passed}/${r.total} cases (${(r.accuracy * 100).toFixed(1)}%); wrong pictures accepted: ${r.falseAccepts}; good pictures refused: ${r.falseRejects}`);
  if (r.falseAccepts) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();

export { namesOtherCountry };
