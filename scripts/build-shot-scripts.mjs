// Build engine/data/shot-scripts/*.json: one beat per sentence of each narration, with the picture it must
// show and 3 to 6 exact searches. The narrations are the owner's own (docs/voices, docs/first-film); the
// picture choices and the facts in every graphic are curated per topic here, with their source.
//
//   node scripts/build-shot-scripts.mjs            # write engine/data/shot-scripts/
//   node scripts/build-shot-scripts.mjs --check    # check the files already written
//
// This is a builder, not a film path: it runs by hand (like scripts/build-bank.mjs) when a script changes.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { checkShotScript, KIT_KINDS, matchTokens } from "../engine/src/shot-script.mjs";
import { mechanismPresetFor } from "../render/graphics/motion-kit.mjs";

/** What the screen shows for a kind, from the sentence's own names. Curated beats write their own line. */
function genericShow(kind, keys, topic) {
  const what = keys.slice(0, 3).join(", ") || topic.title;
  if (kind === "document") return `a page of the record: ${what}`;
  if (kind === "person") return `the people and the work named here: ${what}`;
  if (kind === "location-now") return `the place as it is today: ${topic.place.name}`;
  if (kind === "archive-video") return `moving archive: ${what}`;
  if (kind === "map") return `a locator map: ${topic.place.name}`;
  return `archive photograph: ${what}`;
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "engine/data/shot-scripts");

const AVOID = {
  "archive-photo": "modern stock imagery, re-enactment faces, TV or network logos, watermarks, another disaster's wreckage",
  "archive-video": "TV or network logos, watermarked clips, the same clip repeated, modern re-enactments",
  map: "a decorative world map, a globe, a pin on the wrong place",
  mechanism: "a photograph standing in for a mechanism, labels the narration does not say",
  datachart: "made-up numbers, a chart with no source line",
  callout: "a number the narration does not say, a number with no source",
  "location-now": "a postcard view, a stock skyline of another city",
  document: "a forged or unreadable document, a memo the narration does not name",
  person: "a face presented as a named person who is not that person",
};

/** A mechanism drawing: parts use the motion kit's own spec (render/graphics/motion-kit.mjs MECHANISM). */
const mech = (title, source, steps, parts, flows = []) => ({ template: "mechanism", source, data: { title, source, steps, parts, flows } });
const map = (label, lat, lon, source, context = "") => ({ template: "geomap", source, data: { label, lat, lon, source, context } });
const chart = (title, source, items, unit = "", kind = "bars") => ({ template: "datachart", source, data: { title, source, unit, kind, items } });
const callout = (value, text, source, o = {}) => ({ template: "callout", source, data: { value, text, source, ...o } });

const f = (when, kind, show, queries, o = {}) => ({ when, kind, show, queries, ...o });

const TOPICS = [
  {
    id: "deepwater-horizon",
    title: "Deepwater Horizon: the well that was already finished",
    aliases: ["deepwater horizon", "bp oil spill", "gulf oil spill", "macondo", "transocean", "gulf of mexico oil spill"],
    place: { name: "Macondo well, Gulf of Mexico", lat: 28.7367, lon: -88.3658 },
    year: "2010",
    sources: [
      "National Commission on the BP Deepwater Horizon Oil Spill, Report to the President, 2011",
      "BOEMRE / U.S. Coast Guard Joint Investigation Team report, 2011",
      "U.S. Chemical Safety Board, blowout preventer analysis, 2014",
    ],
    archive: [
      "Deepwater Horizon drilling rig", "Deepwater Horizon fire April 2010", "Deepwater Horizon oil spill response", "Macondo well blowout",
      "Q4000 Discoverer Enterprise containment", "controlled burn Gulf of Mexico oil", "oil boom Louisiana marsh", "Deepwater Horizon wreckage",
      "Transocean Marianas semi-submersible", "Gulf of Mexico oil slick satellite",
    ],
    footage: ["offshore drilling rig at night", "drilling floor mud circulating", "coast guard helicopter over Gulf", "supply vessel at sea", "oil on marsh grass"],
    loc: ["Louisiana coast barrier islands", "Gulf of Mexico from space", "Port Fourchon Louisiana"],
    facts: [
      f(/measured depth|eighteen thousand|two and a half miles/i, "callout", "18,360 feet: the measured depth of the Macondo well", ["Macondo well depth diagram", "Deepwater Horizon well schematic"], {
        graphic: callout("18360", "feet measured depth", "BOEMRE/USCG Joint Investigation, 2011", { suffix: " ft" }),
        sourceNote: "BOEMRE/USCG joint investigation, 2011: measured depth 18,360 ft.",
      }),
      f(/window|drilling margin|weight of mud/i, "mechanism", "the drilling window: mud weight against fracture pressure", ["drilling mud circulating returns", "well control mud weight gauges"], {
        graphic: mech("Mud weight window", "BOEMRE/USCG Joint Investigation, 2011", ["Rock fracture", "Mud holds gas", "Window closes", "Barrier only"], [
          { kind: "line", x1: 16, y1: 22, x2: 144, y2: 22, tone: "steel", step: 0, label: { text: "Fracture pressure", x: 18, y: 19 } },
          { kind: "line", x1: 16, y1: 66, x2: 144, y2: 66, tone: "steel", step: 0, label: { text: "Pore pressure", x: 18, y: 63 } },
          { kind: "rect", x: 62, y: 22, width: 34, height: 44, tone: "cyan", step: 1, fill: 0.22, label: { text: "Safe window", x: 100, y: 46 } },
          { kind: "arrow", x1: 78, y1: 78, x2: 78, y2: 60, tone: "orange", step: 2, w: 0.8 },
          { kind: "arrow", x1: 84, y1: 10, x2: 84, y2: 26, tone: "orange", step: 2, w: 0.8 },
          { kind: "path", d: "M76,66 L80,44 L88,22", tone: "red", step: 3, w: 0.9, label: { text: "No margin left", x: 112, y: 34 } },
        ]),
        sourceNote: "National Commission, 2011, chapter 4: the narrow margin on Macondo.",
      }),
      f(/cement|centralizer|foam cement/i, "mechanism", "the cement barrier and the channel through it", ["casing centralizers on drill pipe", "cement bond log well casing"], {
        graphic: { template: "mechanism", preset: "cement", source: "National Commission, 2011; CSB, 2014" },
        sourceNote: "National Commission, 2011: foam cement design and six centralizers instead of twenty-one.",
      }),
      f(/blowout preventer|rams|shear the pipe|stack of valves/i, "mechanism", "the blowout preventer stack and the buckled pipe inside it", ["blowout preventer stack diagram", "Deepwater Horizon BOP on seabed"], {
        graphic: mech("Blowout preventer", "CSB engineering analysis, 2014", ["Stack on seabed", "Rams ready", "Pipe buckled", "Rams cannot cut"], [
          { kind: "rect", x: 58, y: 26, width: 46, height: 52, tone: "steel", step: 0, fill: 0.18, label: { text: "BOP stack", x: 108, y: 40 } },
          { kind: "line", x1: 8, y1: 22, x2: 152, y2: 22, tone: "steel", step: 0, w: 0.9, label: { text: "Seabed", x: 10, y: 19 } },
          { kind: "rect", x: 76, y: 4, width: 10, height: 66, tone: "cyan", step: 0, fill: 0.28, label: { text: "Riser", x: 92, y: 12 } },
          { kind: "rect", x: 60, y: 38, width: 42, height: 6, tone: "orange", step: 1, fill: 0.4, label: { text: "Shear rams", x: 108, y: 42 } },
          { kind: "path", d: "M81,70 L81,54 L77,44 L85,36 L81,26", tone: "red", step: 2, w: 1, label: { text: "Buckled pipe", x: 24, y: 60, anchor: "start" } },
          { kind: "rect", x: 58, y: 72, width: 12, height: 8, tone: "orange", step: 3, fill: 0.3, label: { text: "Dead battery", x: 24, y: 78 } },
        ]),
        sourceNote: "CSB, 2014: at least seven equipment and procedural failures in the stack and its control system.",
      }),
      f(/negative pressure test|bladder effect|pressure kept showing/i, "document", "the negative pressure test data, read as a pass", ["negative pressure test Macondo pressure chart", "Deepwater Horizon daily drilling report April 20 2010"], {
        sourceNote: "National Commission, 2011: the test was conducted and interpreted improperly; the data were not ambiguous.",
      }),
      f(/four point nine million|barrels|oil budget/i, "callout", "4.9 million barrels: the government's estimate", ["Gulf of Mexico oil slick extent map 2010", "oil spill surface burn", "NOAA oil budget report"], {
        graphic: callout("4.9", "million barrels", "National Commission / federal oil budget, 2010", { suffix: " million" }),
        sourceNote: "Federal oil budget, 2010: about 4.9 million barrels; the 2015 court finding uses about 3.19 million discharged.",
      }),
      f(/eighty-seven days|July 15|relief well/i, "datachart", "eighty-seven days of flow, then the cap", ["capping stack Deepwater Horizon July 2010", "relief well Development Driller III"], {
        graphic: chart("Days the well flowed", "National Commission, 2011", [{ label: "April 20", value: 0 }, { label: "July 15", value: 86 }], "days", "line"),
        sourceNote: "The well was capped on 15 July 2010, eighty-six days after the blowout; the film says eighty-seven days of flow.",
      }),
      f(/sixty-seven percent|grossly negligent|three percent/i, "datachart", "the court's allocation of fault", ["BP Deepwater Horizon court ruling 2014", "Transocean Halliburton fault allocation"], {
        graphic: chart("Fault allocated, 2014", "U.S. District Court, Eastern District of Louisiana, 2014", [{ label: "BP", value: 67 }, { label: "Transocean", value: 30 }, { label: "Halliburton", value: 3 }], "%"),
        sourceNote: "2014 federal court finding: 67% BP, 30% Transocean, 3% Halliburton.",
      }),
      f(/forty-one miles|Gulf of Mexico is doing|exploratory well/i, "map", "the Macondo well, forty-one miles into the Gulf", ["Gulf of Mexico oil leases map", "Mississippi Canyon block map"], {
        graphic: map("Macondo", 28.7367, -88.3658, "BOEMRE/USCG Joint Investigation, 2011", "Gulf of Mexico"),
        sourceNote: "The Macondo well, Mississippi Canyon block 252, about 41 miles off Louisiana.",
      }),
      f(/five hundred metres|Damon Bankston|lifeboats/i, "archive-video", "the supply vessel that pulled 114 men from the water", ["Damon Bankston supply vessel", "Deepwater Horizon lifeboat rescue"], {
        sourceNote: "National Commission, 2011: the Damon Bankston recovered six men from the water and 108 from lifeboats and the raft.",
      }),
      f(/eleven men|seventeen others injured/i, "callout", "eleven men did not come home", ["Deepwater Horizon memorial", "Transocean memorial service 2010"], {
        graphic: callout("11", "men died", "National Commission, 2011", {}),
        sourceNote: "Eleven died; the government's incident overview records seventeen injured.",
      }),
    ],
  },

  {
    id: "hyatt-regency-walkway",
    title: "The Hyatt Regency walkways",
    aliases: ["hyatt regency", "hyatt walkway", "skywalk collapse", "kansas city walkway"],
    place: { name: "Hyatt Regency, Kansas City", lat: 39.0848, lon: -94.5783 },
    year: "1981",
    sources: ["National Bureau of Standards, Investigation of the Kansas City Hyatt Regency Walkways Collapse, 1982", "Missouri licensing board findings, 1985"],
    archive: ["Hyatt Regency Kansas City atrium", "Hyatt Regency walkway collapse 1981", "Kansas City Hyatt skywalk", "Hyatt Regency lobby 1981", "Kansas City Missouri 1980s downtown"],
    footage: ["hotel atrium from above", "steel rods and nuts close up", "rescue workers at a collapse", "crowd in a hotel lobby"],
    loc: ["Kansas City Missouri skyline", "Crown Center Kansas City"],
    facts: [
      f(/one hundred fourteen|114/, "callout", "114 people were killed", ["Hyatt Regency walkway collapse memorial", "Kansas City Hyatt disaster 1981"], {
        graphic: callout("114", "people killed", "National Bureau of Standards, 1982", {}),
        sourceNote: "NBS, 1982: 114 died, 216 injured.",
      }),
      f(/one long rod|hanger|rod from the ceiling|nut under/i, "mechanism", "one rod carrying both walkways, then two rod sets", ["Hyatt Regency walkway hanger rod detail", "box beam hanger rod drawing"], {
        graphic: mech("Hanger rod", "NBS, 1982", ["One rod", "Nut at the fourth floor", "Two rod sets", "Fourth floor carries both"], [
          { kind: "rect", x: 20, y: 10, width: 120, height: 3, tone: "steel", step: 0, fill: 0.5, label: { text: "Ceiling", x: 20, y: 7 } },
          { kind: "line", x1: 80, y1: 13, x2: 80, y2: 66, tone: "cyan", step: 0, w: 1, label: { text: "One rod", x: 86, y: 26 } },
          { kind: "rect", x: 48, y: 30, width: 64, height: 3, tone: "steel", step: 0, fill: 0.55, label: { text: "Fourth floor", x: 116, y: 31 } },
          { kind: "rect", x: 48, y: 58, width: 64, height: 3, tone: "steel", step: 0, fill: 0.55, label: { text: "Second floor", x: 116, y: 59 } },
          { kind: "circle", cx: 80, cy: 34, r: 2.6, tone: "orange", step: 1, fill: 0.6, label: { text: "Nut", x: 86, y: 40 } },
          { kind: "line", x1: 80, y1: 35, x2: 80, y2: 58, tone: "orange", step: 2, w: 0.9, label: { text: "Second rod set", x: 86, y: 50 } },
          { kind: "arrow", x1: 60, y1: 34, x2: 60, y2: 44, tone: "red", step: 3, w: 0.8 },
          { kind: "arrow", x1: 70, y1: 34, x2: 70, y2: 44, tone: "red", step: 3, w: 0.8, label: { text: "Load doubled", x: 24, y: 42 } },
        ]),
        sourceNote: "NBS, 1982: the original single-rod design, and the two-rod change that doubled the load on the fourth-floor beams.",
      }),
      f(/box beam|steel channels|weakest spot/i, "mechanism", "the box beam split along its weld seam", ["Hyatt Regency box beam weld detail", "box beam two channels welded"], {
        graphic: mech("Box beam", "NBS, 1982", ["Two channels", "Hole at the seam", "Beam bends"], [
          { kind: "rect", x: 30, y: 30, width: 100, height: 10, tone: "steel", step: 0, fill: 0.3, label: { text: "Box beam", x: 30, y: 27 } },
          { kind: "line", x1: 30, y1: 35, x2: 130, y2: 35, tone: "orange", step: 0, w: 0.8, label: { text: "Weld seam", x: 132, y: 36 } },
          { kind: "circle", cx: 66, cy: 35, r: 3, tone: "cyan", step: 1, fill: 0.4, label: { text: "Rod hole", x: 66, y: 48 } },
          { kind: "path", d: "M30,30 C70,26 100,34 130,30", tone: "red", step: 2, w: 0.9, label: { text: "Beam bows", x: 30, y: 22 } },
        ]),
        sourceNote: "NBS, 1982: the holes were drilled where the two channels met, the weakest point of the beam.",
      }),
      f(/sixty percent|thirty percent|capacity/i, "datachart", "what the walkways could carry, against what the code required", ["Hyatt Regency walkway load capacity NBS", "Kansas City building code 1976 walkway load"], {
        graphic: chart("Load the design could carry", "NBS, 1982", [{ label: "Original", value: 60 }, { label: "As built", value: 30 }, { label: "Code", value: 100 }], "% of code"),
        sourceNote: "NBS, 1982: the original design carried about 60% of the code load; the built connection about 30% of the new load.",
      }),
      f(/July seventeenth|tea dance|seven in the evening/i, "map", "the hotel lobby where the dance was held", ["Hyatt Regency Kansas City location map", "Crown Center Kansas City aerial"], {
        graphic: map("Kansas City", 39.0848, -94.5783, "NBS, 1982", "Missouri"),
        sourceNote: "Hyatt Regency Kansas City, opened July 1980; the walkways fell on 17 July 1981.",
      }),
      f(/National Bureau of Standards|investigation find|minimal capacity/i, "document", "the NBS report on the collapse", ["NBS Hyatt Regency collapse report 1982 cover", "Kansas City walkway investigation report"], {
        sourceNote: "National Bureau of Standards, 1982.",
      }),
      f(/Jack Gillum|engineer of record|first-year/i, "person", "Jack Gillum, the engineer of record, at the inquiry", ["Jack Gillum Hyatt Regency", "Hyatt Regency engineer testimony 1981"], {
        sourceNote: "Gillum, the engineer of record, later said any first-year student could have found the flaw if it had been checked.",
      }),
      f(/fourteen hours|jacks|generators|cranes/i, "archive-video", "the fourteen-hour rescue in the atrium", ["Hyatt Regency rescue 1981 firefighters", "Kansas City walkway rescue cranes"], {
        sourceNote: "The rescue lasted about fourteen hours; volunteers brought jacks, generators and cranes.",
      }),
      f(/one hundred twenty feet|sixty-four thousand pounds|fourth-floor walkway sat/i, "archive-photo", "the suspended walkways over the atrium", ["Hyatt Regency skywalk suspended walkways", "Hyatt Regency atrium walkways 1981"], {
        sourceNote: "Each walkway was about 120 ft long and weighed about 64,000 lb.",
      }),
      f(/drawings were preliminary|phone call|nobody ran the calculations/i, "document", "the shop drawing and the phone call that approved the change", ["Hyatt Regency shop drawing walkway", "Hyatt Regency design change memo"], {
        sourceNote: "NBS, 1982: the steel company treated preliminary sketches as final; the revised rod design was approved by telephone.",
      }),
      f(/Missouri licensing board|gross negligence|licenses/i, "document", "the licensing board's finding against the engineers", ["Missouri engineering board Hyatt ruling 1985", "Hyatt Regency engineers disciplined"], {
        sourceNote: "The Missouri licensing board found the engineers who approved the final drawings guilty of gross negligence.",
      }),
    ],
  },

  {
    id: "tacoma-narrows",
    title: "Galloping Gertie: the Tacoma Narrows Bridge",
    aliases: ["tacoma narrows", "galloping gertie", "tacoma bridge"],
    place: { name: "Tacoma Narrows, Washington", lat: 47.2670, lon: -122.5490 },
    year: "1940",
    sources: ["Federal Works Agency, Failure of the Tacoma Narrows Bridge, 1941", "Washington State Highway Department records"],
    archive: ["Tacoma Narrows Bridge 1940", "Galloping Gertie collapse", "Tacoma Narrows Bridge construction", "Tacoma Narrows Bridge opening 1940", "Puget Sound Tacoma 1940s"],
    footage: ["suspension bridge deck in wind", "Puget Sound water and hills", "1940s American car on a bridge", "wind over water"],
    loc: ["Tacoma Narrows today", "Tacoma Washington waterfront"],
    facts: [
      f(/twenty-eight hundred feet|main span/i, "callout", "2,800 feet: the main span", ["Tacoma Narrows Bridge main span drawing", "Tacoma Narrows Bridge elevation 1940"], {
        graphic: callout("2800", "feet main span", "Federal Works Agency, 1941", { suffix: " ft" }),
        sourceNote: "Federal Works Agency, 1941: main span 2,800 ft.",
      }),
      f(/thirty-nine feet wide|two lanes|narrow/i, "datachart", "a very long, very narrow, very shallow deck", ["Tacoma Narrows Bridge deck cross section", "Tacoma Narrows plate girder 8 feet"], {
        graphic: chart("Deck proportions", "Federal Works Agency, 1941", [{ label: "Span", value: 2800 }, { label: "Width", value: 39 }, { label: "Girder", value: 8 }], "ft"),
        sourceNote: "Federal Works Agency, 1941: 2,800 ft span, 39 ft wide, plate girders 8 ft deep.",
      }),
      f(/twist|oscillation|flutter|ruler/i, "mechanism", "the deck twisting, and the wind pushing the twist further", ["Tacoma Narrows Bridge torsion collapse film", "aeroelastic flutter bridge diagram"], {
        graphic: mech("Torsional flutter", "Federal Works Agency, 1941", ["Straight deck", "Wind pushes", "Deck twists", "Twist feeds itself"], [
          { kind: "rect", x: 20, y: 44, width: 120, height: 3, tone: "cyan", step: 0, fill: 0.5, label: { text: "Bluff deck", x: 20, y: 41 } },
          { kind: "arrow", x1: 6, y1: 32, x2: 26, y2: 32, tone: "steel", step: 1, w: 0.8 },
          { kind: "arrow", x1: 6, y1: 40, x2: 26, y2: 40, tone: "steel", step: 1, w: 0.8, label: { text: "Wind 40 mph", x: 28, y: 28 } },
          { kind: "path", d: "M20,45 C60,34 100,56 140,45", tone: "orange", step: 2, w: 1, label: { text: "Twist grows", x: 20, y: 62 } },
          { kind: "arrow", x1: 132, y1: 56, x2: 132, y2: 40, tone: "red", step: 3, w: 0.8, label: { text: "More energy", x: 96, y: 70 } },
          { kind: "arrow", x1: 120, y1: 30, x2: 120, y2: 44, tone: "red", step: 3, w: 0.8 },
        ]),
        sourceNote: "Federal Works Agency, 1941: self-induced torsional oscillation, now called aeroelastic flutter.",
      }),
      f(/nine forty-five|forty miles an hour|November seventh/i, "map", "the narrows between Tacoma and the Kitsap Peninsula", ["Tacoma Narrows map 1940", "Puget Sound Tacoma Kitsap map"], {
        graphic: map("Tacoma Narrows", 47.2670, -122.5490, "Federal Works Agency, 1941", "Washington"),
        sourceNote: "The bridge crossed the Tacoma Narrows between Tacoma and the Kitsap Peninsula.",
      }),
      f(/forty miles an hour|thirty-five miles an hour|winds of roughly/i, "callout", "about 40 mph: not even a severe storm", ["Tacoma Narrows wind speed gauge 1940", "Galloping Gertie wind record"], {
        graphic: callout("40", "miles an hour", "Federal Works Agency, 1941", { suffix: " mph" }),
        sourceNote: "The Federal Works Agency report and the bridge's own instruments put the wind at about 40 mph.",
      }),
      f(/four months|July first|opened/i, "callout", "four months from opening to collapse", ["Tacoma Narrows Bridge opening July 1940", "Galloping Gertie toll booth 1940"], {
        graphic: callout("4", "months open", "Federal Works Agency, 1941", { suffix: " months" }),
        sourceNote: "Opened 1 July 1940; collapsed 7 November 1940.",
      }),
      f(/Leonard Coatsworth|Tubby|crawled/i, "archive-video", "Coatsworth's car on the twisting deck", ["Leonard Coatsworth car Tacoma Narrows", "Galloping Gertie dog Tubby"], {
        sourceNote: "Coatsworth's own account, and the film shot that morning by Barney Elliott.",
      }),
      f(/Clark Eldridge|Leon Moisseiff|plate girders|Golden Gate/i, "person", "Moisseiff and the eight-foot plate girder design", ["Leon Moisseiff portrait", "Clark Eldridge Tacoma Narrows design"], {
        sourceNote: "Federal Works Agency, 1941: Moisseiff's plate-girder design replaced Eldridge's 25 ft truss.",
      }),
      f(/federal commission|Ammann|von Karman|board/i, "document", "the commission's report on the failure", ["Federal Works Agency Tacoma Narrows report 1941", "Tacoma Narrows commission findings"], {
        sourceNote: "Federal Works Agency, 1941; the board included Othmar Ammann and Theodore von Karman.",
      }),
      f(/nineteen fifty|new Tacoma Narrows Bridge|artificial reef/i, "location-now", "the 1950 bridge and the wreckage as a reef", ["Tacoma Narrows Bridge 1950", "Tacoma Narrows wreckage dive reef"], {
        sourceNote: "The second Tacoma Narrows Bridge opened in 1950 on the old foundations; the wreckage is a dive site.",
      }),
      f(/David Steinman|predicted/i, "person", "Steinman, who predicted the failure", ["David Steinman bridge engineer portrait", "David Steinman Tacoma Narrows prediction"], {
        sourceNote: "Steinman publicly predicted the bridge would fail, years before it opened.",
      }),
    ],
  },

  {
    id: "st-francis-dam",
    title: "The St. Francis Dam",
    aliases: ["st francis dam", "saint francis dam", "mulholland dam", "san francisquito"],
    place: { name: "San Francisquito Canyon, California", lat: 34.5480, lon: -118.5120 },
    year: "1928",
    sources: ["Los Angeles County Coroner's Inquest, 1928", "California Department of Water Resources, St. Francis Dam history"],
    archive: ["St Francis Dam", "St Francis Dam failure 1928", "William Mulholland", "San Francisquito Canyon", "Santa Paula flood 1928", "Los Angeles Aqueduct"],
    footage: ["concrete dam face", "canyon river water", "1920s Los Angeles street", "flood debris in a valley"],
    loc: ["San Francisquito Canyon today", "Santa Clarita Valley"],
    facts: [
      f(/four hundred thirty-one|four hundred|death toll/i, "callout", "at least 431 people died", ["St Francis Dam victims memorial", "Santa Paula cemetery 1928 flood"], {
        graphic: callout("431", "people died", "Coroner's inquest, 1928; later estimates", {}),
        sourceNote: "The 1928 official toll was 385; the modern estimate is at least 431.",
      }),
      f(/one hundred eighty-five feet|height|gravity-arch/i, "callout", "185 feet of concrete", ["St Francis Dam height cross section", "St Francis Dam remains 1928"], {
        graphic: callout("185", "feet high", "Los Angeles Bureau of Water Works, 1926", { suffix: " ft" }),
        sourceNote: "The dam rose 185 ft above the canyon floor when finished in May 1926.",
      }),
      f(/abutment|rock on either side|mica schist|conglomerate/i, "mechanism", "the rock the dam leaned on, and the water pushing up underneath", ["St Francis Dam east abutment landslide", "St Francis Dam foundation rock"], {
        graphic: mech("What held the dam", "Coroner's inquest, 1928", ["Dam and abutments", "Water seeps under", "Uplift", "East abutment fails"], [
          { kind: "poly", points: "70,20 92,20 100,74 62,74", tone: "steel", step: 0, fill: 0.35, label: { text: "Concrete dam", x: 74, y: 40 } },
          { kind: "rect", x: 8, y: 26, width: 60, height: 48, tone: "cyan", step: 0, fill: 0.2, label: { text: "Reservoir", x: 12, y: 22 } },
          { kind: "poly", points: "92,20 132,20 138,74 100,74", tone: "orange", step: 0, fill: 0.25, label: { text: "East abutment", x: 104, y: 16 } },
          { kind: "arrow", x1: 40, y1: 78, x2: 40, y2: 62, tone: "orange", step: 1, w: 0.8, label: { text: "Uplift", x: 20, y: 86 } },
          { kind: "arrow", x1: 60, y1: 78, x2: 60, y2: 62, tone: "orange", step: 1, w: 0.8 },
          { kind: "path", d: "M100,48 Q112,54 120,46", tone: "red", step: 2, w: 1, label: { text: "Weak rock", x: 108, y: 38 } },
          { kind: "path", d: "M100,52 L128,68", tone: "red", step: 3, w: 1.1 },
        ]),
        sourceNote: "Coroner's inquest, 1928: the foundation and the choice of dam type; the east abutment may have been an ancient landslide.",
      }),
      f(/Los Angeles Aqueduct|water department|reservoir/i, "map", "San Francisquito Canyon, forty miles from downtown", ["Los Angeles Aqueduct map 1928", "San Francisquito Canyon dam site map"], {
        graphic: map("San Francisquito Canyon", 34.5480, -118.5120, "Los Angeles Bureau of Water Works", "California"),
        sourceNote: "The dam stood in San Francisquito Canyon, about 40 miles northwest of downtown Los Angeles.",
      }),
      f(/muddy|Harnischfeger|leak/i, "archive-photo", "the muddy leak the dam keeper found that morning", ["St Francis Dam leak March 12 1928", "Tony Harnischfeger dam keeper"], {
        sourceNote: "Dam keeper Tony Harnischfeger found a new muddy leak on the morning of 12 March 1928.",
      }),
      f(/coroner|inquest|engineering judgment/i, "document", "the coroner's inquest verdict", ["St Francis Dam coroner inquest 1928 transcript", "Mulholland testimony inquest"], {
        sourceNote: "The coroner's inquest blamed an error of engineering judgment and rested responsibility on the water department.",
      }),
      f(/dam safety program|licensing civil engineers|twenty-five feet/i, "datachart", "the state rules that came after", ["California dam safety act 1929", "California civil engineer licensing 1929"], {
        graphic: chart("Dam safety, after 1929", "California Statutes, 1929", [{ label: "Before", value: 0 }, { label: "After", value: 25 }], "ft height reviewed"),
        sourceNote: "In 1929 California created a dam safety program and began licensing civil engineers.",
      }),
      f(/fifty-four miles|five-thirty in the morning|Pacific Ocean/i, "map", "the water's 54-mile run to the sea", ["St Francis flood path map 1928", "Santa Clara River Valley 1928 flood"], {
        graphic: map("Santa Clara River", 34.35, -119.05, "Coroner's inquest, 1928", "California"),
        sourceNote: "The flood reached the Pacific about 54 miles downstream around 5:30 a.m.",
      }),
      f(/Tombstone|dynamite|never rebuilt/i, "location-now", "the Tombstone, standing in the canyon until 1929", ["St Francis Dam Tombstone 1929", "St Francis Dam ruins today"], {
        sourceNote: "The central block, the Tombstone, stood until it was toppled with dynamite in 1929.",
      }),
      f(/Mulholland|chief engineer|retired/i, "person", "William Mulholland, the engineer whose career it ended", ["William Mulholland portrait", "Mulholland at St Francis Dam"], {
        sourceNote: "William Mulholland retired later in 1928 and died in 1935.",
      }),
    ],
  },

  {
    id: "teton-dam",
    title: "The Teton Dam",
    aliases: ["teton dam", "teton river idaho", "rexburg flood"],
    place: { name: "Teton Dam, Idaho", lat: 43.9090, lon: -111.6540 },
    year: "1976",
    sources: ["U.S. Department of the Interior, Teton Dam Failure Review Group, 1976", "U.S. House of Representatives committee report, 1976"],
    archive: ["Teton Dam failure 1976", "Teton Dam breach", "Rexburg Idaho flood 1976", "Teton River Idaho", "Bureau of Reclamation Teton Dam construction"],
    footage: ["earthen dam embankment", "bulldozer in flood water", "river flooding farmland", "aerial of a dam reservoir"],
    loc: ["Teton River canyon today", "Rexburg Idaho"],
    facts: [
      f(/eleven people|sixteen thousand|By lunchtime/i, "callout", "eleven people died, and 16,000 head of livestock", ["Teton Dam flood victims 1976", "Teton Dam flood livestock"], {
        graphic: callout("11", "people died", "Teton Dam Failure Review Group, 1976", {}),
        sourceNote: "Eleven people and about 16,000 head of livestock died.",
      }),
      f(/piping|tunnel|core|seep/i, "mechanism", "water finding a path through the dam and carrying the soil with it", ["Teton Dam piping failure diagram", "Teton Dam core loess"], {
        graphic: mech("Piping", "Teton Dam Failure Review Group, 1976", ["Dam and core", "Water finds a path", "Soil washes out"], [
          { kind: "poly", points: "56,18 96,18 116,74 36,74", tone: "steel", step: 0, fill: 0.3, label: { text: "Earth dam", x: 100, y: 26 } },
          { kind: "rect", x: 8, y: 30, width: 50, height: 44, tone: "cyan", step: 0, fill: 0.2, label: { text: "Reservoir", x: 10, y: 26 } },
          { kind: "rect", x: 66, y: 26, width: 16, height: 46, tone: "orange", step: 0, fill: 0.25, label: { text: "Core", x: 84, y: 50 } },
          { kind: "path", d: "M56,54 C70,56 80,60 96,64", tone: "cyan", step: 1, w: 0.9 },
          { kind: "path", d: "M96,64 C102,70 108,74 114,78", tone: "red", step: 2, w: 1, label: { text: "Pipe", x: 118, y: 68 } },
          { kind: "circle", cx: 100, cy: 66, r: 3, tone: "red", step: 2, fill: 0.4 },
        ]),
        sourceNote: "Review Group, 1976: piping was the most probable cause; the loess core was cracked and permeable.",
      }),
      f(/three hundred ten feet|seventeen miles|earthen dam/i, "callout", "310 feet high, a reservoir 17 miles long", ["Teton Dam construction 1975", "Teton Dam reservoir aerial"], {
        graphic: callout("310", "feet high", "Bureau of Reclamation design, 1964", { suffix: " ft" }),
        sourceNote: "The dam was 310 ft high; the reservoir was 17 miles long.",
      }),
      f(/fissures|caves|grout|basalt|rhyolite/i, "archive-photo", "the open fissures and caves found in the right abutment", ["Teton Dam foundation fissures", "Teton Dam grouting 1973"], {
        sourceNote: "In 1973 workers found large open fissures and caves in the right abutment, one cave 100 ft long.",
      }),
      f(/one foot a day|four feet a day|filling rate|groundwater/i, "datachart", "the filling rate, doubled twice", ["Teton Dam filling rate 1976", "Teton reservoir filling record"], {
        graphic: chart("Reservoir filling rate", "Review Group, 1976", [{ label: "Planned", value: 1 }, { label: "Spring", value: 2 }, { label: "June", value: 4 }], "ft/day"),
        sourceNote: "Filling began at 1 ft a day, was doubled to 2, then to 4 ft a day.",
      }),
      f(/two million cubic feet|Niagara|eleven fifty-five/i, "archive-video", "the breach: more than two million cubic feet a second", ["Teton Dam breach film 1976", "Teton Dam collapse newsreel"], {
        sourceNote: "At 11:55 the crest sagged; two minutes later the right third of the dam disintegrated.",
      }),
      f(/Rexburg|Sugar City|Wilford|Idaho Falls/i, "map", "the towns down the Teton River", ["Teton River Rexburg map", "Teton Dam flood path map 1976"], {
        graphic: map("Rexburg", 43.8260, -111.7890, "Review Group, 1976", "Idaho"),
        sourceNote: "The flood hit Wilford, Sugar City and Rexburg, and reached Idaho Falls.",
      }),
      f(/three hundred twenty-two million|seven thousand claims|Bureau reviewed/i, "datachart", "the claims the government paid", ["Teton Dam claims paid 1987", "Bureau of Reclamation Safety of Dams program"], {
        graphic: chart("Claims paid", "Bureau of Reclamation, 1987", [{ label: "Claims", value: 7000 }], "claims"),
        sourceNote: "The government paid more than 7,000 claims totalling over $322 million.",
      }),
      f(/sued to stop|environmental groups|contract/i, "document", "the 1971 suit that failed to stop the dam", ["Teton Dam lawsuit 1971", "Teton Dam environmental review"], {
        sourceNote: "Environmental groups sued in 1971; the suit failed and a $39 million contract was awarded that December.",
      }),
      f(/Fontenelle|Jackson Lake|Safety of Dams/i, "location-now", "the two other dams the Bureau then examined", ["Fontenelle Dam Wyoming", "Jackson Lake Dam Wyoming"], {
        sourceNote: "The Bureau's Safety of Dams program identified Fontenelle and Jackson Lake as dangerous.",
      }),
    ],
  },

  {
    id: "silver-bridge",
    title: "The Silver Bridge",
    aliases: ["silver bridge", "point pleasant bridge", "gallipolis bridge", "eyebar bridge"],
    place: { name: "Point Pleasant, West Virginia", lat: 38.8440, lon: -82.1370 },
    year: "1967",
    sources: ["National Transportation Safety Board, Collapse of U.S. 35 Highway Bridge, Point Pleasant, 1971", "Federal Highway Administration records"],
    archive: ["Silver Bridge Point Pleasant", "Silver Bridge collapse 1967", "Point Pleasant West Virginia 1967", "eyebar chain suspension bridge", "Gallipolis Ohio bridge"],
    footage: ["suspension bridge over a river", "river traffic at dusk", "1960s American cars on a bridge", "steel chain link close up"],
    loc: ["Point Pleasant riverfront today", "Ohio River West Virginia"],
    facts: [
      f(/forty-six people|never found/i, "callout", "46 people died; two were never found", ["Silver Bridge victims memorial", "Point Pleasant bridge disaster 1967"], {
        graphic: callout("46", "people died", "NTSB, 1971", {}),
        sourceNote: "NTSB, 1971: 46 died, two never found.",
      }),
      f(/eyebar|chain|pin|link/i, "mechanism", "the eyebar, its pin, and the crack that ended the bridge", ["Silver Bridge eyebar 330", "eyebar chain link detail"], {
        graphic: mech("Eyebar link", "NTSB, 1971", ["A chain of bars", "Pin at the joint", "Crack grows", "Bar breaks"], [
          { kind: "rect", x: 26, y: 40, width: 108, height: 14, tone: "steel", step: 0, fill: 0.35, label: { text: "Eyebar", x: 132, y: 47 } },
          { kind: "circle", cx: 30, cy: 47, r: 7, tone: "steel", step: 0 },
          { kind: "circle", cx: 130, cy: 47, r: 7, tone: "steel", step: 0 },
          { kind: "circle", cx: 30, cy: 47, r: 3.4, tone: "orange", step: 1, fill: 0.5, label: { text: "Pin", x: 16, y: 30 } },
          { kind: "line", x1: 33, y1: 53, x2: 40, y2: 51, tone: "red", step: 2, w: 0.8, label: { text: "0.1 in crack", x: 44, y: 62 } },
          { kind: "path", d: "M26,52 L34,54 L42,47", tone: "red", step: 3, w: 1.1 },
        ]),
        sourceNote: "NTSB, 1971: the failure began at eyebar 330 with a crack about a tenth of an inch deep.",
      }),
      f(/two eyebars|four or more|backup|stronger steel/i, "datachart", "two bars where earlier bridges used four or more", ["Silver Bridge eyebar count design", "eyebar suspension bridge comparison"], {
        graphic: chart("Bars per chain link", "NTSB, 1971", [{ label: "Earlier", value: 4 }, { label: "Silver", value: 2 }], "bars"),
        sourceNote: "The Silver Bridge used two eyebars per link where earlier bridges of the type used four or more.",
      }),
      f(/eleven and a half inches|forty-five to fifty-five feet|eyebar/i, "archive-photo", "the eyebars and their pins, on the bridge", ["Silver Bridge eyebar dimensions photo", "Point Pleasant bridge chain close up"], {
        sourceNote: "The pins were 11.5 in across; each bar was 45 to 55 ft long.",
      }),
      f(/one tenth of an inch|one-tenth/i, "callout", "a crack one tenth of an inch deep", ["Silver Bridge crack eyebar 330", "NTSB Silver Bridge fracture surface"], {
        graphic: callout("0.1", "inch deep", "NTSB, 1971", { suffix: " in" }),
        sourceNote: "NTSB, 1971: the crack was about one tenth of an inch deep.",
      }),
      f(/rocker towers|tilt a little/i, "archive-photo", "the rocker towers, which could tilt at the base", ["Silver Bridge rocker tower", "Point Pleasant bridge towers 1967"], {
        sourceNote: "The rocker towers could tilt at the base, saving material and reducing stress.",
      }),
      f(/rush hour|December fifteenth|chains broke/i, "map", "the crossing between Point Pleasant and Gallipolis", ["Silver Bridge map Ohio River", "Point Pleasant Gallipolis bridge map"], {
        graphic: map("Point Pleasant", 38.8440, -82.1370, "NTSB, 1971", "Ohio River"),
        sourceNote: "The bridge carried US 35 between Point Pleasant, West Virginia and Gallipolis, Ohio.",
      }),
      f(/stress corrosion|cracked|corrosion inside/i, "archive-photo", "the fracture surface: stress corrosion cracking", ["stress corrosion cracking steel fracture", "Silver Bridge eyebar fracture"], {
        sourceNote: "NTSB, 1971: stress corrosion cracking at the bearing.",
      }),
      f(/inspection program|Federal-Aid Highway Act|nineteen sixty-eight/i, "document", "the first national bridge inspection program", ["Federal-Aid Highway Act 1968 bridge inspection", "National Bridge Inspection Standards 1971"], {
        sourceNote: "The Federal-Aid Highway Act of 1968 created the first national bridge inspection program.",
      }),
      f(/St. Marys|Silver Memorial Bridge|replacement/i, "location-now", "the Silver Memorial Bridge, opened in 1969", ["Silver Memorial Bridge Point Pleasant", "St Marys West Virginia bridge demolished 1971"], {
        sourceNote: "The Silver Memorial Bridge opened in 1969; the St. Marys bridge was demolished in 1971.",
      }),
      f(/Petroski|cautionary tale/i, "person", "Henry Petroski on the bridge as a cautionary tale", ["Henry Petroski portrait", "Henry Petroski Design Paradigms"], {
        sourceNote: "Engineering historian Henry Petroski described the collapse as a cautionary tale.",
      }),
    ],
  },

  {
    id: "i-35w-bridge",
    title: "The I-35W bridge",
    aliases: ["i-35w", "i35w", "minneapolis bridge", "bridge 9340"],
    place: { name: "I-35W over the Mississippi, Minneapolis", lat: 44.9780, lon: -93.2450 },
    year: "2007",
    sources: ["National Transportation Safety Board, Collapse of I-35W Highway Bridge, 2008", "FHWA bridge inspection records"],
    archive: ["I-35W Mississippi River bridge", "I-35W bridge collapse 2007", "Minneapolis Mississippi River 2007", "gusset plate truss bridge", "I-35W Saint Anthony Falls Bridge"],
    footage: ["steel truss bridge from below", "rush hour traffic on a freeway", "river rescue boats", "construction equipment on a bridge deck"],
    loc: ["Minneapolis riverfront today", "Mississippi River Minneapolis"],
    facts: [
      f(/thirteen people|hundred and eleven vehicles|111/i, "callout", "13 people died; 111 vehicles went down", ["I-35W bridge collapse victims", "Minneapolis bridge disaster 2007"], {
        graphic: callout("13", "people died", "NTSB, 2008", {}),
        sourceNote: "NTSB, 2008: 13 died, 145 injured; 111 vehicles went down.",
      }),
      f(/gusset plate|half an inch|joints/i, "mechanism", "the gusset plate at the joint, half an inch thick", ["I-35W gusset plate fracture", "NTSB gusset plate U10"], {
        graphic: mech("Gusset plate", "NTSB, 2008", ["Members meet", "Plate joins them", "Plate bows", "Plate fractures"], [
          { kind: "poly", points: "50,26 78,42 50,58", tone: "steel", step: 0, fill: 0.3, label: { text: "Gusset plate", x: 82, y: 30 } },
          { kind: "line", x1: 20, y1: 14, x2: 50, y2: 42, tone: "cyan", step: 0, w: 1, label: { text: "Diagonal", x: 18, y: 12 } },
          { kind: "line", x1: 20, y1: 70, x2: 50, y2: 42, tone: "cyan", step: 0, w: 1 },
          { kind: "line", x1: 50, y1: 42, x2: 138, y2: 42, tone: "cyan", step: 0, w: 1, label: { text: "Chord", x: 120, y: 38 } },
          { kind: "circle", cx: 54, cy: 34, r: 1.6, tone: "orange", step: 1, fill: 1 },
          { kind: "circle", cx: 54, cy: 50, r: 1.6, tone: "orange", step: 1, fill: 1, label: { text: "Rivets", x: 60, y: 64 } },
          { kind: "path", d: "M50,26 C42,36 42,48 50,58", tone: "orange", step: 2, w: 0.9, label: { text: "Bowed plate", x: 14, y: 96 } },
          { kind: "path", d: "M50,34 L58,42 L50,50", tone: "red", step: 3, w: 1.1, label: { text: "Fracture", x: 82, y: 50 } },
        ]),
        sourceNote: "NTSB, 2008: undersized gusset plates, half an inch thick, were the primary cause.",
      }),
      f(/five hundred seventy-eight thousand|twenty percent|resurfacing/i, "datachart", "the load on the bridge that day", ["I-35W construction load 2007", "NTSB bridge load calculation"], {
        graphic: chart("Load added over the years", "NTSB, 2008", [{ label: "1967", value: 100 }, { label: "2007", value: 120 }], "% of design dead load"),
        sourceNote: "Two inches of concrete added 20% to the permanent load; 578,000 lb of equipment sat over the weakest joints.",
      }),
      f(/eight-lane|nineteen hundred seven feet|fourteen spans|third busiest/i, "callout", "a 1,907-foot, fourteen-span truss", ["I-35W bridge elevation drawing", "Bridge 9340 plans"], {
        graphic: callout("1907", "feet long", "Minnesota DOT bridge plans", { suffix: " ft" }),
        sourceNote: "The bridge was 1,907 ft over fourteen spans and carried about 140,000 vehicles a day.",
      }),
      f(/six-oh-five|August first|rush hour/i, "map", "where the bridge crossed the Mississippi", ["I-35W Mississippi River map", "Minneapolis bridge location 2007"], {
        graphic: map("Minneapolis", 44.9780, -93.2450, "NTSB, 2008", "Minnesota"),
        sourceNote: "The bridge crossed the Mississippi River in Minneapolis.",
      }),
      f(/structurally deficient|sufficiency rating|fifty out of a hundred/i, "document", "the inspection ratings, and what they did not catch", ["I-35W sufficiency rating 2005", "Minnesota bridge inspection report 2005"], {
        sourceNote: "Rated structurally deficient in 1990; a sufficiency rating of 50 in 2005.",
      }),
      f(/National Transportation Safety Board|November two thousand eight|primary cause/i, "document", "the NTSB finding", ["NTSB I-35W report 2008 cover", "NTSB board meeting I-35W"], {
        sourceNote: "NTSB, November 2008: the primary cause was the undersized gusset plates.",
      }),
      f(/Saint Anthony Falls Bridge|September eighteenth|two hundred thirty-four million/i, "location-now", "the replacement bridge, opened early", ["I-35W Saint Anthony Falls Bridge", "Minneapolis replacement bridge 2008"], {
        sourceNote: "The replacement opened 18 September 2008, about three months early, at a cost of $234 million.",
      }),
      f(/rescue|Navy divers|volunteers/i, "archive-video", "the rescue on the riverbank", ["I-35W rescue divers 2007", "Minneapolis bridge collapse rescue"], {
        sourceNote: "Rescue crews, volunteers and Navy divers worked the river; 18 construction workers were among those who fell.",
      }),
      f(/security camera|lock and dam/i, "archive-video", "the security camera frames of the collapse", ["I-35W collapse security camera", "lock and dam camera 2007"], {
        sourceNote: "A security camera at a nearby lock and dam recorded the collapse.",
      }),
    ],
  },

  {
    id: "champlain-towers",
    title: "Champlain Towers South",
    aliases: ["champlain towers", "surfside collapse", "surfside florida"],
    place: { name: "Champlain Towers South, Surfside, Florida", lat: 25.8720, lon: -80.1200 },
    year: "2021",
    sources: ["National Institute of Standards and Technology, Champlain Towers South investigation, 2026", "Morabito Consultants structural report, 2018", "Town of Surfside records"],
    archive: ["Champlain Towers South", "Surfside collapse 2021", "Champlain Towers South rubble", "Collins Avenue Surfside", "Surfside memorial"],
    footage: ["oceanfront condominium building", "concrete parking garage columns", "pool deck concrete slab", "rescue workers at rubble"],
    loc: ["Surfside beach today", "Collins Avenue Miami Beach"],
    facts: [
      f(/ninety-eight people|98/i, "callout", "98 people died", ["Champlain Towers South victims", "Surfside collapse memorial"], {
        graphic: callout("98", "people died", "NIST, 2026", {}),
        sourceNote: "98 people died in the collapse.",
      }),
      f(/punching|column meets a slab|coin pushed/i, "mechanism", "the slab punching through at the column", ["punching shear failure slab column", "Champlain Towers pool deck column connection"], {
        graphic: mech("Punching shear", "NIST, 2026", ["Column and slab", "Rebar around it", "Cracks spread", "Slab punches through"], [
          { kind: "rect", x: 24, y: 30, width: 112, height: 9, tone: "steel", step: 0, fill: 0.4, label: { text: "Slab", x: 112, y: 27 } },
          { kind: "rect", x: 71, y: 39, width: 18, height: 40, tone: "steel", step: 0, fill: 0.35, label: { text: "Column", x: 92, y: 58 } },
          { kind: "line", x1: 62, y1: 33, x2: 98, y2: 33, tone: "cyan", step: 1, w: 0.8, label: { text: "Rebar", x: 20, y: 24 } },
          { kind: "path", d: "M62,30 L56,20 M98,30 L104,20", tone: "orange", step: 2, w: 0.8, label: { text: "Cracks", x: 100, y: 14 } },
          { kind: "path", d: "M64,39 L71,30 L80,26 L89,30 L96,39", tone: "red", step: 3, w: 1.1, label: { text: "Punching cone", x: 20, y: 70 } },
          { kind: "arrow", x1: 80, y1: 14, x2: 80, y2: 24, tone: "red", step: 3, w: 0.9 },
        ]),
        sourceNote: "NIST, 2026: the collapse began with the failure of column-to-pool-deck connections.",
      }),
      f(/twelve seconds|one twenty-two|one-fourteen/i, "callout", "less than twelve seconds", ["Champlain Towers collapse video", "Surfside collapse timeline"], {
        graphic: callout("12", "seconds", "NIST, 2026", { prefix: "under ", suffix: " s" }),
        sourceNote: "The tower came down in under twelve seconds.",
      }),
      f(/forty years|forty-year|warned in writing/i, "datachart", "forty years standing, three years of written warnings", ["Champlain Towers 40 year inspection", "Morabito report 2018"], {
        graphic: chart("Years", "NIST, 2026; Surfside records", [{ label: "Built", value: 0 }, { label: "Report", value: 37 }, { label: "Collapse", value: 40 }], "years", "line"),
        sourceNote: "Completed 1981; the Morabito report was delivered in 2018; the tower fell in 2021.",
      }),
      f(/waterproofing|sloped|pool deck|Morabito/i, "document", "the 2018 report on the pool deck waterproofing", ["Morabito Consultants report 2018 Champlain", "Champlain Towers pool deck waterproofing"], {
        sourceNote: "Morabito Consultants, 2018: the waterproofing was not sloped and was beyond its useful life.",
      }),
      f(/fifteen million|April ninth|residents received a letter/i, "document", "the April 2021 letter to residents", ["Champlain Towers residents letter 2021", "Surfside condo repair assessment"], {
        sourceNote: "The April 2021 letter described a $15 million repair programme.",
      }),
      f(/eighty-seven seventy-seven Collins|Surfside|L-shaped/i, "map", "Champlain Towers South on Collins Avenue", ["Champlain Towers South location map", "Surfside Florida Collins Avenue map"], {
        graphic: map("Surfside", 25.8720, -80.1200, "NIST, 2026", "Florida"),
        sourceNote: "Champlain Towers South stood at 8777 Collins Avenue, Surfside.",
      }),
      f(/NIST|National Institute of Standards|twenty twenty-six/i, "document", "NIST's technical findings", ["NIST Champlain Towers South report", "NIST Surfside investigation findings"], {
        sourceNote: "NIST released its technical findings in June 2026.",
      }),
      f(/rebar|rust|corrosion/i, "archive-photo", "rust expanding inside the concrete, cracking it from within", ["rebar corrosion concrete spalling", "Champlain Towers garage corrosion"], {
        sourceNote: "NIST: rebar corrosion in the concrete weakened the structure.",
      }),
      f(/milestone inspection|thirty years|Florida Legislature/i, "datachart", "the inspection rules Florida passed in 2022", ["Florida condo milestone inspection 2022", "Florida SB 4-D condo safety"], {
        graphic: chart("Milestone inspections", "Florida SB 4-D, 2022", [{ label: "Inland", value: 30 }, { label: "Coastal", value: 25 }], "years"),
        sourceNote: "Florida's 2022 law requires a milestone inspection at 30 years, or 25 near the coast.",
      }),
      f(/class action|court appointed|legal fight/i, "document", "the class action filed the same day", ["Champlain Towers class action 2021", "Surfside settlement"], {
        sourceNote: "A class action was filed on 24 June 2021.",
      }),
      f(/surveillance video|pool deck collapsed first|thirty-five people/i, "archive-video", "the surveillance frames: the pool deck went first", ["Champlain Towers surveillance video collapse", "Surfside pool deck collapse video"], {
        sourceNote: "Surveillance video showed the pool deck collapsing first, then the north-central section.",
      }),
    ],
  },

  {
    id: "boston-molasses-flood",
    title: "The Boston molasses flood",
    aliases: ["boston molasses", "molasses flood", "purity distilling", "great molasses"],
    place: { name: "North End, Boston", lat: 42.3663, lon: -71.0545 },
    year: "1919",
    sources: ["Hugh Ogden, auditor's report to the Massachusetts Superior Court, 1925", "Harvard University study of the flood, 2016"],
    archive: ["Boston molasses flood 1919", "Purity Distilling Company molasses tank", "North End Boston 1919", "molasses flood damage", "Commercial Street Boston 1919"],
    footage: ["steel storage tank", "city street crowd 1919", "elevated railway Boston", "harbor ships 1919"],
    loc: ["North End Boston today", "Boston Harbor waterfront"],
    facts: [
      f(/twenty-one people|hundred and fifty more/i, "callout", "21 people died, 150 were hurt", ["Boston molasses flood victims", "Great Molasses Flood 1919"], {
        graphic: callout("21", "people died", "Ogden report, 1925", {}),
        sourceNote: "21 died and about 150 were injured.",
      }),
      f(/two point three million gallons|thirteen thousand tons/i, "callout", "2.3 million gallons, about 13,000 tons", ["molasses tank capacity 1919", "Purity Distilling tank dimensions"], {
        graphic: callout("2.3", "million gallons", "Ogden report, 1925", { suffix: " million" }),
        sourceNote: "The tank held up to 2.3 million gallons, about 13,000 tons.",
      }),
      f(/fatigue|manhole|repeated loading|crack/i, "mechanism", "the fatigue crack at the manhole, and the wall giving way", ["molasses tank manhole fatigue crack", "molasses tank failure diagram"], {
        graphic: mech("Tank wall", "Ogden report, 1925", ["Tank full", "Load on the wall", "Crack at manhole", "Wall bursts"], [
          { kind: "rect", x: 46, y: 14, width: 68, height: 62, tone: "steel", step: 0, fill: 0.2, label: { text: "Steel tank", x: 118, y: 30 } },
          { kind: "rect", x: 50, y: 30, width: 60, height: 44, tone: "orange", step: 1, fill: 0.32, label: { text: "Molasses", x: 118, y: 52 } },
          { kind: "circle", cx: 80, cy: 68, r: 4, tone: "cyan", step: 1, fill: 0.5, label: { text: "Manhole", x: 86, y: 82 } },
          { kind: "path", d: "M76,64 L80,56 L78,48", tone: "red", step: 2, w: 0.9, label: { text: "Fatigue crack", x: 20, y: 44 } },
          { kind: "path", d: "M46,40 L24,50 L8,46", tone: "red", step: 3, w: 1.2 },
          { kind: "arrow", x1: 20, y1: 66, x2: 34, y2: 60, tone: "orange", step: 3, w: 0.9 },
        ]),
        sourceNote: "Ogden report, 1925: a fatigue crack at the manhole near the base.",
      }),
      f(/twelve pounds a gallon|forty percent denser/i, "datachart", "molasses against water", ["molasses density 1919", "molasses viscosity temperature"], {
        graphic: chart("Density", "Ogden report, 1925", [{ label: "Water", value: 8.3 }, { label: "Molasses", value: 12 }], "lb/gal"),
        sourceNote: "Molasses weighs about 12 lb a gallon, roughly 40% denser than water.",
      }),
      f(/thirty-five miles an hour|wave|twenty-five feet/i, "archive-video", "the wave through the North End streets", ["Great Molasses Flood wave damage photos", "Boston molasses flood 1919 photographs"], {
        sourceNote: "The wave was about 25 ft high at its peak and moved at up to about 35 mph.",
      }),
      f(/five twenty-nine Commercial Street|Boston Harbor|Purity/i, "map", "529 Commercial Street, beside the harbor", ["Purity Distilling Company Boston location", "North End Boston 1919 map"], {
        graphic: map("North End", 42.3663, -71.0545, "Ogden report, 1925", "Boston"),
        sourceNote: "The tank stood at 529 Commercial Street, beside Boston Harbor.",
      }),
      f(/Arthur Jell|treasurer|no architectural/i, "person", "Arthur Jell, the treasurer who oversaw the tank", ["Arthur Jell Purity Distilling", "molasses tank construction 1915"], {
        sourceNote: "The inquiry found the company's treasurer, Arthur Jell, had no architectural or engineering experience.",
      }),
      f(/painted brown|leaked|groaned/i, "archive-photo", "the tank painted brown to hide the leaks", ["molasses tank painted brown leak", "Purity Distilling tank leak"], {
        sourceNote: "The tank leaked so badly it was painted brown; neighbours collected the drips.",
      }),
      f(/Harvard|non-Newtonian|corn syrup|glue/i, "archive-photo", "the Harvard study: warm molasses running fast, then thickening", ["Harvard molasses flood study 2016", "molasses flow viscosity experiment"], {
        sourceNote: "Harvard researchers, 2016: the warm molasses flowed fast, then cooled and thickened.",
      }),
      f(/Hugh Ogden|auditor|six hundred twenty-eight thousand/i, "document", "the auditor's finding against the company", ["Hugh Ogden molasses flood report", "United States Industrial Alcohol lawsuit"], {
        sourceNote: "Auditor Hugh Ogden found the company responsible and awarded $628,000.",
      }),
      f(/Nantucket|cadets|Red Cross/i, "archive-video", "the rescue: 116 cadets from the training ship Nantucket", ["USS Nantucket training ship 1919", "molasses flood rescue 1919"], {
        sourceNote: "116 cadets from the training ship Nantucket were among the first to help.",
      }),
      f(/class-action|regulation|blame outsiders/i, "document", "the class action that became a milestone", ["Massachusetts class action molasses 1919", "corporate regulation history 1920s"], {
        sourceNote: "The suit is considered one of the first class actions in Massachusetts and a milestone in corporate regulation.",
      }),
    ],
  },

  {
    id: "oroville-dam",
    title: "The Oroville Dam spillways",
    aliases: ["oroville", "oroville dam", "feather river spillway"],
    place: { name: "Oroville Dam, California", lat: 39.5390, lon: -121.4860 },
    year: "2017",
    sources: ["California Department of Water Resources, Oroville spillways forensic report, 2018", "Federal Energy Regulatory Commission records"],
    archive: ["Oroville Dam", "Oroville Dam spillway damage 2017", "Lake Oroville", "Feather River Oroville", "Oroville evacuation 2017"],
    footage: ["concrete spillway chute", "helicopter dropping rocks", "reservoir at a dam", "river below a dam"],
    loc: ["Oroville Dam today", "Feather River canyon"],
    facts: [
      f(/one hundred eighty thousand|one hundred eighty-eight thousand|evacuation/i, "callout", "nearly 188,000 people were told to leave", ["Oroville evacuation 2017", "Butte County evacuation order"], {
        graphic: callout("188000", "people evacuated", "Butte County Sheriff, 2017", {}),
        sourceNote: "About 188,000 people were ordered to leave by 13 February 2017.",
      }),
      f(/seven hundred seventy feet|tallest dam/i, "callout", "770 feet: the tallest dam in the country", ["Oroville Dam height", "Oroville Dam profile"], {
        graphic: callout("770", "feet high", "California DWR", { suffix: " ft" }),
        sourceNote: "Oroville Dam is 770 ft high, the tallest in the United States.",
      }),
      f(/spillway|erosion|crater|weir/i, "mechanism", "the emergency spillway eroding back toward its concrete lip", ["Oroville emergency spillway erosion", "Oroville spillway crater 2017"], {
        graphic: mech("Spillway erosion", "DWR forensic report, 2018", ["Weir and hillside", "Water spills over", "Erosion cuts back", "Lip at risk"], [
          { kind: "rect", x: 28, y: 26, width: 22, height: 6, tone: "steel", step: 0, fill: 0.5, label: { text: "Concrete weir", x: 16, y: 20 } },
          { kind: "path", d: "M50,32 L50,60 L144,78 L144,32 Z", tone: "steel", step: 0, fill: 0.18, label: { text: "Hillside", x: 112, y: 40 } },
          { kind: "path", d: "M28,34 C40,44 60,50 86,60", tone: "cyan", step: 1, w: 1 },
          { kind: "path", d: "M64,52 C78,54 92,60 104,66", tone: "red", step: 2, w: 1.2, label: { text: "Erosion", x: 96, y: 46 } },
          { kind: "arrow", x1: 100, y1: 62, x2: 56, y2: 40, tone: "red", step: 3, w: 1, label: { text: "Cuts uphill", x: 108, y: 70 } },
        ]),
        sourceNote: "DWR forensic report, 2018: the hillside eroded back toward the weir faster than expected.",
      }),
      f(/nine hundred one feet|nine hundred and one|emergency spillway/i, "callout", "901 feet: the level at which the emergency spillway runs", ["Lake Oroville elevation 901", "Oroville emergency spillway crest"], {
        graphic: callout("901", "feet elevation", "California DWR", { suffix: " ft" }),
        sourceNote: "Water first flowed over the emergency spillway at 901 ft on 11 February 2017.",
      }),
      f(/thirty thousand cubic feet|one hundred thirty thousand|inflow/i, "datachart", "inflow to Lake Oroville, in one day", ["Lake Oroville inflow February 2017", "Oroville reservoir inflow record"], {
        graphic: chart("Inflow, one day", "California DWR, 2017", [{ label: "Before", value: 30000 }, { label: "Storm", value: 130000 }], "cfs"),
        sourceNote: "Inflow jumped from 30,000 to more than 130,000 cubic feet per second in a day.",
      }),
      f(/crater|two hundred fifty feet|three hundred/i, "archive-photo", "the crater in the main spillway", ["Oroville main spillway crater 2017", "Oroville spillway hole"], {
        sourceNote: "The crater in the main spillway grew from about 250 ft to 300 ft during testing.",
      }),
      f(/Feather River|Northern California|sixty-eight/i, "map", "Oroville on the Feather River", ["Oroville Dam location map", "Feather River watershed map"], {
        graphic: map("Oroville", 39.5390, -121.4860, "California DWR", "California"),
        sourceNote: "Oroville Dam sits on the Feather River in Northern California; completed 1968.",
      }),
      f(/forensic team|six hundred pages|outside experts/i, "document", "the 600-page forensic report", ["Oroville spillways forensic report 2018", "DWR Oroville forensic team report"], {
        sourceNote: "The independent forensic team's report ran to nearly 600 pages, published January 2018.",
      }),
      f(/rebuilt|two million work hours|steel-reinforced/i, "location-now", "the rebuilt spillway", ["Oroville spillway reconstruction 2018", "Oroville spillway repaired"], {
        sourceNote: "The main spillway was rebuilt by November 2018; repairs took more than two million work hours.",
      }),
      f(/environmental groups|two thousand five|relicensing/i, "document", "the 2005 warning about hillside erosion", ["Oroville relicensing 2005 erosion concerns", "FERC Oroville environmental groups"], {
        sourceNote: "In 2005 three environmental groups cited a report warning of significant hillside erosion if the emergency spillway was used.",
      }),
      f(/drought|thirteen inches|February sixth/i, "archive-video", "the storms after five years of drought", ["California drought 2016", "Feather River storm February 2017"], {
        sourceNote: "Nearly 13 inches of rain fell on the Feather River basin between 6 and 10 February 2017.",
      }),
    ],
  },

  {
    id: "johnstown-flood",
    title: "The Johnstown Flood",
    aliases: ["johnstown", "south fork dam", "conemaugh", "1889 flood"],
    place: { name: "South Fork Dam, Pennsylvania", lat: 40.3480, lon: -78.7750 },
    year: "1889",
    sources: ["American Society of Civil Engineers committee report, 1891", "University of Pittsburgh hydraulic analysis, 2016", "Johnstown Flood National Memorial records"],
    archive: ["Johnstown Flood 1889", "South Fork Dam", "Lake Conemaugh", "Johnstown Pennsylvania 1889", "Stone Bridge Johnstown flood", "South Fork Fishing and Hunting Club"],
    footage: ["earthen dam embankment", "flood water through a valley", "19th century American town", "railroad bridge over a river"],
    loc: ["Johnstown Pennsylvania today", "Conemaugh River valley"],
    facts: [
      f(/two thousand two hundred eight|2,208/i, "callout", "2,208 people died", ["Johnstown Flood victims 1889", "Johnstown flood mass grave"], {
        graphic: callout("2208", "people died", "Johnstown Flood memorial records", {}),
        sourceNote: "2,209 is often cited; the film says 2,208, the figure on the memorial's own list.",
      }),
      f(/spillway|over the top|relief pipes|drain/i, "mechanism", "a dam with no relief pipes, and water going over the top", ["South Fork Dam spillway 1889", "South Fork Dam fish screen"], {
        graphic: mech("Overtopping", "ASCE committee, 1891", ["Dam and lake", "Spillway blocked", "Water over the top", "Dam cuts away"], [
          { kind: "poly", points: "46,40 96,40 116,74 26,74", tone: "steel", step: 0, fill: 0.3, label: { text: "Earth dam", x: 100, y: 34 } },
          { kind: "rect", x: 6, y: 30, width: 42, height: 26, tone: "cyan", step: 0, fill: 0.25, label: { text: "Lake Conemaugh", x: 6, y: 26 } },
          { kind: "rect", x: 56, y: 36, width: 10, height: 6, tone: "orange", step: 1, fill: 0.5, label: { text: "Blocked spillway", x: 68, y: 30 } },
          { kind: "path", d: "M40,38 C52,34 64,34 76,40", tone: "cyan", step: 2, w: 1, label: { text: "Over the top", x: 20, y: 50 } },
          { kind: "path", d: "M70,44 L84,56 L96,68", tone: "red", step: 3, w: 1.2, label: { text: "Dam cuts away", x: 100, y: 62 } },
          { kind: "arrow", x1: 60, y1: 60, x2: 44, y2: 60, tone: "red", step: 3, w: 0.9 },
        ]),
        sourceNote: "ASCE, 1891: the spillway was partly blocked; a 2016 analysis found the club's changes halved the safe discharge.",
      }),
      f(/fourteen and a half million cubic meters|four billion gallons|fourteen miles/i, "callout", "14 miles to Johnstown in 57 minutes", ["Johnstown flood wave 1889", "Lake Conemaugh volume"], {
        graphic: callout("14", "miles to Johnstown", "ASCE, 1891", { suffix: " mi" }),
        sourceNote: "The wave ran 14 miles and reached Johnstown 57 minutes after the dam failed.",
      }),
      f(/lowered the top|three feet|fish screen|scrap/i, "archive-photo", "the changes the club made to the dam", ["South Fork Fishing and Hunting Club dam changes", "South Fork Dam lowered crest"], {
        sourceNote: "The club lowered the crest by about 3 ft, put a fish screen across the spillway, and never replaced the relief pipes.",
      }),
      f(/Henry Clay Frick|Carnegie|Pittsburgh businessmen|club/i, "person", "the club's members: Frick, Carnegie Steel men", ["South Fork Fishing and Hunting Club members", "Henry Clay Frick portrait"], {
        sourceNote: "The club was led by Henry Clay Frick; many members had ties to Carnegie Steel.",
      }),
      f(/heaviest rainfall|six to ten inches|telegraph/i, "datachart", "the rain that filled the lake", ["Johnstown flood rainfall 1889", "Army Signal Corps rainfall 1889"], {
        graphic: chart("Rain in 24 hours", "Army Signal Corps, 1889", [{ label: "Low", value: 6 }, { label: "High", value: 10 }], "inches"),
        sourceNote: "The Army Signal Corps estimated six to ten inches in twenty-four hours.",
      }),
      f(/fifty-seven minutes|forty miles an hour|sixty feet/i, "archive-video", "the wave reaching Johnstown", ["Johnstown flood wave 1889 photographs", "Johnstown Stone Bridge flood"], {
        sourceNote: "The wave reached Johnstown 57 minutes after the failure, at about 40 mph and up to 60 ft high.",
      }),
      f(/South Fork Dam|Conemaugh|canal/i, "map", "the dam, the lake, and Johnstown below", ["South Fork Dam map 1889", "Conemaugh River map Johnstown"], {
        graphic: map("South Fork Dam", 40.3480, -78.7750, "ASCE, 1891", "Pennsylvania"),
        sourceNote: "The South Fork Dam held Lake Conemaugh, fourteen miles above Johnstown.",
      }),
      f(/Clara Barton|Red Cross|eighteen foreign countries/i, "document", "Clara Barton and the Red Cross relief", ["Clara Barton Johnstown 1889", "Red Cross Johnstown flood relief"], {
        sourceNote: "Clara Barton led the Red Cross relief effort, with fifty volunteers.",
      }),
      f(/Stone Bridge|burned for three days|barbed wire/i, "archive-photo", "the debris at the Stone Bridge, and the fire", ["Johnstown Stone Bridge 1889 debris", "Johnstown flood fire"], {
        sourceNote: "Debris piled up at the Stone Bridge and caught fire; at least eighty people died there.",
      }),
      f(/strict liability|courts held|legal fight/i, "document", "the court ruling that the survivors lost", ["Johnstown flood lawsuit 1890s", "strict liability American law history"], {
        sourceNote: "The survivors lost; the outcome later helped push American law toward strict liability.",
      }),
      f(/John Hess|locomotive|whistle/i, "person", "John Hess, the engineer who warned East Conemaugh", ["John Hess locomotive Johnstown flood", "East Conemaugh 1889"], {
        sourceNote: "John Hess raced a locomotive backward through the rail yard, whistle blowing, and saved many people.",
      }),
      f(/National Memorial|National Historic Landmark|nineteen sixty-four/i, "location-now", "the national memorial today", ["Johnstown Flood National Memorial", "South Fork dam ruins today"], {
        sourceNote: "The Johnstown Flood National Memorial was established in 1964.",
      }),
    ],
  },
];

// ----------------------------------------------------------------------------------------------- generation

const FILES = {
  "hyatt-regency-walkway": "docs/voices/01-hyatt-regency.txt",
  "tacoma-narrows": "docs/voices/02-tacoma-narrows.txt",
  "st-francis-dam": "docs/voices/03-st-francis-dam.txt",
  "teton-dam": "docs/voices/04-teton-dam.txt",
  "silver-bridge": "docs/voices/05-silver-bridge.txt",
  "i-35w-bridge": "docs/voices/06-i35w-bridge.txt",
  "champlain-towers": "docs/voices/07-champlain-towers-surfside.txt",
  "boston-molasses-flood": "docs/voices/08-boston-molasses-flood.txt",
  "oroville-dam": "docs/voices/09-oroville-dam.txt",
  "johnstown-flood": "docs/voices/10-johnstown-flood.txt",
};

const words = (s) => String(s).trim().split(/\s+/).filter(Boolean);
const norm = (s) => String(s).toLowerCase().replace(/\s+/g, " ").trim();
const sentences = (text) => text.split(/\n+/).flatMap((p) => p.split(/(?<=[.!?])\s+/)).flatMap((s) => {
  const w = words(s);
  if (w.length <= 42) return [s];
  // A long sentence becomes two beats at its strongest comma, so no beat asks for more than one picture.
  const cut = s.search(/,\s+(and|but|then|so|because|which|with)\s+/i);
  if (cut > 40 && cut < s.length - 40) return [s.slice(0, cut + 1), s.slice(cut + 1).trimStart()];
  return [s];
}).map((s) => s.trim()).filter((s) => words(s).length >= 3);

const STOP = new Set("a an the and or but of to in on at by for from with that this these those it its is are was were be been being we us our you your he she they them their his her not no can will shall have has had who which what when where how all any so as than then there here do did does about above across against along among around into onto over under upon through throughout toward towards up down out off near past since until via within without if because while whether yet nor just too also very much many most more less some such own same other another each every its it's".split(/\s+/));

/** The words a sentence names: capitalised names, then its longest plain words. */
function keyWords(text) {
  const clean = String(text).replace(/[^A-Za-z0-9\s-]/g, " ").replace(/\b(?:\w+-){1,3}\w+\b/g, (m) => (/(?:nine|eight|seven|six|five|four|three|two|one|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)/i.test(m) ? " " : m));
  const named = [...clean.matchAll(/\b[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})*/g)].map((m) => m[0]).filter((n) => !STOP.has(n.toLowerCase()) && !/^(The|This|That|These|Those|There|Then|They|Their|When|Where|While|After|Before|Every|Some|What|Which|With|From|First|Second|Third|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten)$/.test(n));
  const NUMWORD = /^(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|point|half)$/i;
  const WEAK = /^(holding|nothing|everything|something|someone|anyone|being|having|doing|going|coming|taking|making|getting|giving|really|almost|called|named|known)$/i;
  const plain = clean.split(/\s+/).map((w) => w.replace(/^-|-$/g, "")).filter((w) => w.length > 4 && !STOP.has(w.toLowerCase()) && !NUMWORD.test(w) && !WEAK.test(w) && !/^(which|their|there|these|those|would|could|should|about|after|before|where|while|other|every|first|second|third)$/i.test(w));
  return [...new Set([...named, ...plain])].slice(0, 5);
}

/**
 * A measurement the sentence itself states, as a callout: the words the voice says become the number on the
 * card, and the film's own report is its source. Years are left to the pictures, never printed as a count.
 * @param {string} sentence @param {any} topic
 */
function numberFact(sentence, topic) {
  const NUMBER = "(?:(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|point|and|a|half)\\s*|[-\\s]){1,9}";
  const UNITS = ["cubic feet per second", "cubic feet", "cubic meters", "square feet", "miles an hour", "miles per hour", "mph", "feet", "foot", "ft", "miles", "mile", "yards", "inches", "inch", "tons", "tonnes", "gallons", "litres", "liters", "barrels", "percent", "people", "men", "workers", "seconds", "minutes", "hours", "days", "years", "months", "claims", "dollars", "pounds", "acres"];
  const re = new RegExp(`\\b(${NUMBER})\\s*(${UNITS.join("|")})\\b`, "i");
  const m = re.exec(sentence);
  if (!m) return null;
  const tokens = matchTokens(m[1]).filter((t) => /^\d+(\.\d+)?$/.test(t));
  if (!tokens.length) return null;
  const value = Number(tokens[tokens.length - 1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  // A year spoken into a count is a misread: 1940 people, 1928 feet.
  if (!/^(people|men|workers)$/i.test(m[2]) && value >= 1800 && value <= 2100 && /^\d+$/.test(tokens[tokens.length - 1])) return null;
  const unit = m[2].toLowerCase();
  const suffix = /^(ft|mph)$/i.test(unit) ? ` ${unit}` : ` ${unit}`;
  return { value: String(value), suffix, text: unit, graphic: callout(value, unit, topic.sources[0], { suffix }), source: `the narration's own figure; ${topic.sources[0]}` };
}

/**
 * A minute of one kind of picture is the failure. When a minute holds fewer than four kinds, the most
 * repeated picture in it becomes a record, a person or moving archive film, whichever its words support;
 * a graphic is never invented to fill the gap.
 * @param {any[]} beats
 */
function ensureVariety(beats, topic) {
  const filler = ["archive-video", "document", "person", "archive-photo"];
  /** A change is refused when it would make four of one kind in a row. */
  const makesRun = (j, k) => {
    let n = 1;
    for (let x = j - 1; x >= 0 && beats[x].kind === k; x -= 1) n += 1;
    for (let x = j + 1; x < beats.length && beats[x].kind === k; x += 1) n += 1;
    return n > 3;
  };
  for (let pass = 0; pass < 8; pass += 1) {
    let changed = false;
    for (let i = 0; i < beats.length; i += 1) {
      const idx = [];
      let w = 0;
      for (let j = i; j < beats.length && w < 145; j += 1) { idx.push(j); w += words(beats[j].text).length; }
      if (w < 100) continue; // the last few seconds are not a minute
      const have = new Set(idx.map((j) => beats[j].kind));
      if (have.size >= 4) continue;
      const missing = filler.filter((k) => !have.has(k));
      const counts = {};
      for (const j of idx) counts[beats[j].kind] = (counts[beats[j].kind] ?? 0) + 1;
      const cands = idx.filter((j) => !beats[j].graphic).sort((a, b) => counts[beats[b].kind] - counts[beats[a].kind]);
      const cand = cands.find((j) => missing.some((k) => k !== beats[j].kind && !makesRun(j, k)));
      if (cand === undefined) continue;
      const sentence = beats[cand].text;
      // What this sentence can honestly show, most specific first; the window's missing kinds decide among them.
      const honest = [
        ...(/\b(?:report|record|letter|drawing|blueprint|inspection|test|study|analysis|memo|investigat|minutes|filing|petition|code|standard)s?\b/i.test(sentence) ? ["document"] : []),
        ...(/\b(?:engineer|designer|professor|keeper|sheriff|president|editor|inspector|operator|geologist|treasurer|auditor|crew|workers?|men|women|people|families|survivors|rescuers)\b/i.test(sentence) ? ["person"] : []),
        ...(/\b(?:today|now|remains?|memorial|landmark|still stands|opened in)\b/i.test(sentence) ? ["location-now"] : []),
        ...(/\b(?:19|20)\d\d\b/.test(sentence) ? ["document"] : []),
        "archive-video",
        "archive-photo",
      ];
      const want = honest.find((k) => missing.includes(k) && !makesRun(cand, k)) ?? missing.find((k) => !makesRun(cand, k)) ?? missing[0];
      if (want === beats[cand].kind) continue;
      beats[cand].kind = want;
      beats[cand].avoid = AVOID[want];
      if (beats[cand].generic) beats[cand].show = genericShow(want, keyWords(beats[cand].text), topic);
      changed = true;
    }
    if (!changed) break;
  }
  // A last pass on runs: a fourth of one kind becomes the nearest kind its words support.
  for (let i = 3; i < beats.length; i += 1) {
    if (beats[i].kind !== beats[i - 1].kind || beats[i].kind !== beats[i - 2].kind || beats[i].kind !== beats[i - 3].kind) continue;
    if (beats[i].graphic) continue;
    const other = ["document", "archive-photo", "archive-video", "person"].find((k) => k !== beats[i].kind && !makesRun(i, k));
    if (!other) continue;
    beats[i].kind = other;
    beats[i].avoid = AVOID[other];
    if (beats[i].generic) beats[i].show = genericShow(other, keyWords(beats[i].text), topic);
  }
}

function buildTopic(topic, narration) {
  /** @type {Set<string>} */
  const used = new Set();
  let seed = 0;
  const fresh = (q, keys = []) => {
    let out = String(q).replace(/"/g, "'").replace(/\s+/g, " ").trim();
    if (!out) return "";
    if (!used.has(norm(out))) { used.add(norm(out)); return out; }
    // Make the search more specific rather than repeating a picture: the year, the place, then the topic's own name.
    const tails = [topic.year, topic.place.name, topic.title, `${topic.place.name} ${topic.year}`, ...keys.slice(0, 4), ...keys.slice(0, 2).map((k) => `${k} ${topic.year}`), "archive photograph", "archive film", "historical footage", "detail view", "wide view", "close view"];
    for (const tail of tails) {
      const c = `${out} ${tail}`;
      if (!used.has(norm(c))) { used.add(norm(c)); return c; }
    }
    throw new Error(`${topic.id}: cannot make query "${out}" unique`);
  };
  const facts = topic.facts.map((/** @type {any} */ x) => ({ ...x, used: false }));
  const beats = [];
  for (const sentence of narration) {
    const fact = facts.find((x) => !x.used && x.when.test(sentence));
    const keys = keyWords(sentence);
    // A number the voice says aloud becomes a callout when no graphic has been on screen for a while.
    const noKitRecently = !beats.slice(-5).some((b) => KIT_KINDS.includes(b.kind));
    const num = !fact && noKitRecently ? numberFact(sentence, topic) : null;
    let kind = "";
    if (fact) {
      fact.used = true;
      kind = fact.kind;
      // A mechanism beat names the kit's drawing for its own words, so the film shows the curated
      // mechanism preset instead of a one-off array of shapes. The written data stays as the fallback.
      if (fact.graphic?.template === "mechanism" && !fact.graphic.preset) {
        const preset = mechanismPresetFor(sentence) ?? mechanismPresetFor(fact.show);
        if (preset) fact.graphic = { ...fact.graphic, preset };
      }
    }
    else if (num) { kind = "callout"; }
    else {
      const last = beats.slice(-3).map((b) => b.kind);
      const same = last.length === 3 && last.every((k) => k === last[0]);
      if (same) kind = last[0] === "archive-video" ? "archive-photo" : "archive-video";
      else if (/report|investigat|concluded|testif|letter|written|memo|drawing|blueprint|inspection|record|study/i.test(sentence)) kind = "document";
      else if (/engineer|designer|professor|keeper|sheriff|president|editor|named|inspector|operator|geologist|treasurer|auditor/i.test(sentence)) kind = "person";
      else if (/construction|crew|workers|rescue|survivors|crowd|traffic|soldiers|volunteers|fire department|helicopters|bulldozers/i.test(sentence)) kind = "archive-video";
      else if (/today|now stands|remains|memorial|landmark|still|opened in nineteen|reef/i.test(sentence) && !beats.some((b) => b.kind === "location-now")) kind = "location-now";
      else kind = beats.length % 3 === 2 ? "archive-video" : "archive-photo";
      if (last.length === 3 && last.every((k) => k === kind)) kind = kind === "archive-photo" ? "archive-video" : "archive-photo";
    }
    const pool = topic.archive;
    const short = topic.title.split(":")[0];
    const querySet = fact?.queries?.length ? [...fact.queries] : [];
    const add = (q) => { if (q && querySet.length < 6 && !querySet.some((x) => norm(x) === norm(q))) querySet.push(q); };
    // The sentence's own names come first: the picture must be about what the voice is saying now.
    if (keys.length >= 2) add(`${keys.slice(0, 3).join(" ")} ${short}`);
    if (keys[0]) add(`${short} ${keys[0]}`);
    if (keys[1]) add(`${keys[0]} ${keys[1]} ${topic.year}`);
    if (keys[2]) add(`${keys[2]} ${topic.place.name}`);
    if (querySet.length < 4) add(`${pool[seed++ % pool.length]} ${keys[0] ?? ""}`.trim());
    if (querySet.length < 4) add(`${topic.footage[seed++ % topic.footage.length]} ${topic.year}`);
    if (querySet.length < 4) add(`${pool[seed++ % pool.length]}`);
    if (querySet.length < 4) add(`${topic.loc[seed++ % topic.loc.length]} ${topic.year}`);
    if (querySet.length < 4) add(`${short} ${topic.year} ${keys[0] ?? ""}`.trim());
    while (querySet.length < 3) add(`${pool[(seed += 2) % pool.length]} ${topic.year}`);
    const queries = [...new Set(querySet.map((q) => fresh(q, keys)).filter(Boolean))].slice(0, 6);
    if (queries.length < 3) throw new Error(`${topic.id}: "${sentence.slice(0, 60)}" has only ${queries.length} queries`);
    const show = fact?.show ?? (num ? num.graphic?.data?.text : genericShow(kind, keys, topic));
    beats.push({
      text: sentence,
      show,
      kind,
      queries,
      avoid: fact?.avoid ?? AVOID[kind] ?? AVOID["archive-photo"],
      ...(fact?.graphic ? { graphic: fact.graphic } : {}),
      ...(num ? { graphic: num.graphic } : {}),
      sourceNote: fact?.sourceNote ?? num?.source ?? topic.sources[0],
      ...(fact || num ? {} : { generic: true }),
    });
  }
  ensureVariety(beats, topic);
  return {
    topic: topic.id,
    title: topic.title,
    aliases: topic.aliases,
    sources: topic.sources,
    beats,
  };
}

function deepwaterNarration() {
  const script = JSON.parse(readFileSync(join(ROOT, "docs/first-film/deepwater-horizon/script.json"), "utf8"));
  return script.chapters.flatMap((/** @type {any} */ c) => sentences(c.text));
}

function main() {
  const check = process.argv.includes("--check");
  mkdirSync(OUT, { recursive: true });
  let bad = 0;
  for (const topic of TOPICS) {
    const path = join(OUT, `${topic.id}.json`);
    const built = topic.id === "deepwater-horizon"
      ? buildTopic(topic, deepwaterNarration())
      : buildTopic(topic, sentences(readFileSync(join(ROOT, FILES[topic.id]), "utf8")));
    for (const b of built.beats) delete b.generic;
    const checked = checkShotScript(built);
    const stats = checked.stats;
    console.log(`${checked.ok ? "ok " : "BAD"} ${topic.id.padEnd(24)} ${String(stats.beats).padStart(3)} beats ${String(Math.round(stats.words)).padStart(5)} words ${stats.minutes.toFixed(1)} min  ${stats.kindsPerMinute.toFixed(1)} kinds/min  ${Math.round(stats.kitShare * 100)}% kit`);
    for (const p of checked.problems.slice(0, 8)) console.log(`    - ${p}`);
    if (!checked.ok) bad += 1;
    if (!check) writeFileSync(path, `${JSON.stringify(built, null, 1)}\n`);
  }
  if (bad) {
    console.error(`\n${bad} script(s) failed the check; nothing is usable until they pass.`);
    process.exitCode = 1;
  } else {
    console.log(`\n${TOPICS.length} shot scripts ${check ? "checked" : "written"} in engine/data/shot-scripts/`);
  }
}

if (!existsSync(join(ROOT, "engine/src/shot-script.mjs"))) throw new Error("engine/src/shot-script.mjs is missing");
main();
