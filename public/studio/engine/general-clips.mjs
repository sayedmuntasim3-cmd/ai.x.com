/**
 * General moving pictures (JOB 5): true footage of kinds of work and places that many stories speak of, NEVER of any film's event.
 * Every window was looked at as frames. One bank of its own ("general-footage", built by scripts/build-bank.mjs like any topic);
 * a film takes from it only onto a bare word card whose line speaks of the clip's kind of thing (`says`), in a story of
 * the years `since` to `until`, and never under a line that tells of the event itself (`generalFor`). Pure (browser + Node).
 */
import { strategyKind } from "./photo-poor.mjs";
import { wearRecord } from "./credit-chips.mjs";
import { namesWhoWhereWhen, tellsHarm } from "./bank-lines.mjs";
import { PEOPLE_CLIPS } from "./general-people.mjs";

export const GENERAL_BANK = "general-footage";

const as = (/** @type {string} */ source, /** @type {number} */ since, /** @type {number} */ until, /** @type {string} */ says) =>
  Object.freeze({ source, licence: "PUBLIC-DOMAIN", category: "General footage", place: "", elsewhere: "general footage", general: Object.freeze({ since, until, says }) });

const BV_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/2005/DOD_107829668/DOD_107829668-1024x576-1769k.mp4", BV_PAGE = "https://www.dvidshub.net/video/754041", BV_CREDIT = "U.S. Army Corps of Engineers via DVIDS";
const CL_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/2507/DOD_111114940/DOD_111114940.mp4", CL_PAGE = "https://www.dvidshub.net/video/969001", CL_CREDIT = "U.S. Army Corps of Engineers via DVIDS";
const DC_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/2402/DOD_110121573/DOD_110121573.mp4", DC_PAGE = "https://www.dvidshub.net/video/912620", DC_CREDIT = "U.S. Army Corps of Engineers via DVIDS";
const DM_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/2402/DOD_110113289/DOD_110113289.mp4", DM_PAGE = "https://www.dvidshub.net/video/912241", DM_CREDIT = "U.S. Army Corps of Engineers via DVIDS";
const EB_FILE = "https://archive.org/download/fc-fc-1755/fc-fc-1755.mp4", EB_PAGE = "https://archive.org/details/fc-fc-1755", EB_CREDIT = "Ford Motor Company film, 1918, U.S. National Archives";
const ER_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/2605/DOD_111711085/DOD_111711085.mp4", ER_PAGE = "https://www.dvidshub.net/video/1007292", ER_CREDIT = "U.S. Coast Guard via DVIDS";
const FB_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/2401/DOD_110079947/DOD_110079947.mp4", FB_PAGE = "https://www.dvidshub.net/video/910395", FB_CREDIT = "U.S. Army Corps of Engineers via DVIDS";
const FI_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/1503/DOD_102269173/DOD_102269173-1024x576-1769k.mp4", FI_PAGE = "https://www.dvidshub.net/video/393094", FI_CREDIT = "U.S. Coast Guard via DVIDS";
const FP_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/2202/DOD_108825959/DOD_108825959.mp4", FP_PAGE = "https://www.dvidshub.net/video/832134", FP_CREDIT = "U.S. Army Corps of Engineers via DVIDS";
const GC_FILE = "https://archive.org/download/gov.archives.arc.53945/gov.archives.arc.53945.mpeg", GC_PAGE = "https://archive.org/details/gov.archives.arc.53945", GC_CREDIT = "Operation Glen Canyon, U.S. Bureau of Reclamation, National Archives";
const MO_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/2311/DOD_109995910/DOD_109995910.mp4", MO_PAGE = "https://www.dvidshub.net/video/904108", MO_CREDIT = "U.S. Army Corps of Engineers via DVIDS";
const MS_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/2112/DOD_108735965/DOD_108735965.mp4", MS_PAGE = "https://www.dvidshub.net/video/826153", MS_CREDIT = "U.S. Army Corps of Engineers via DVIDS";
const RE_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/1312/DOD_101058618/DOD_101058618-640x480-771k.mp4", RE_PAGE = "https://www.dvidshub.net/video/315632", RE_CREDIT = "U.S. Coast Guard via DVIDS";
const ST_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/1907/DOD_107072763/DOD_107072763-1024x576-1769k.mp4", ST_PAGE = "https://www.dvidshub.net/video/700080", ST_CREDIT = "U.S. Coast Guard via DVIDS";
const TH_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/2007/DOD_107878207/DOD_107878207-640x480-922k.mp4", TH_PAGE = "https://www.dvidshub.net/video/758376", TH_CREDIT = "U.S. Coast Guard via DVIDS";
const TR_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/2005/DOD_107834850/DOD_107834850-1024x576-1769k.mp4", TR_PAGE = "https://www.dvidshub.net/video/754501", TR_CREDIT = "U.S. Army Corps of Engineers via DVIDS";
const TV_FILE = "https://archive.org/download/48-73-r4_HD_2Mbps/48-73-r4_HD_2Mbps.mp4", TV_PAGE = "https://archive.org/details/48-73-r4_HD_2Mbps", TV_CREDIT = "Tennessee Valley, 1936, U.S. National Archives";

/** Rows as a seed's `clips`: [id, file, page, year, starts at second, seconds, title, caption, credit, from]. */
export const GENERAL_CLIPS = [
  ["general-high-steel", GC_FILE, GC_PAGE, "1961", 364, 11, "Men on a steel structure", "Men work on steel high over a canyon", GC_CREDIT, as("internet-archive", 1940, 1985, "steel(work)?|beams?|girders?|iron ?workers?")],
  ["general-rock-shovel", GC_FILE, GC_PAGE, "1961", 652, 12, "Great shovel loading rock", "A great power shovel scoops broken rock", GC_CREDIT, as("internet-archive", 1940, 1985, "shovels?|excavat\\w+|rock")],
  ["general-tunnel-mouth", GC_FILE, GC_PAGE, "1961", 529, 7, "Truck at a tunnel mouth", "A truck stands at the mouth of a tunnel in rock", GC_CREDIT, as("internet-archive", 1940, 1990, "tunnels?")],
  ["general-torrent", GC_FILE, GC_PAGE, "1961", 592, 10, "River racing through a canyon", "Fast brown water races through a canyon", GC_CREDIT, as("internet-archive", 1940, 1990, "torrents?|current|rushing|river")],
  ["general-rig-crane", TH_FILE, TH_PAGE, "2005", 22, 5, "Offshore rig with cranes at sea", "An offshore rig with tall cranes stands in open water", TH_CREDIT, as("dvids", 2000, 2030, "offshore|drill rigs?|oil rigs?|drilling rigs?|platforms?|cranes?|deep[ -]?water|miles (out|offshore)")],
  ["general-sea-swell", TH_FILE, TH_PAGE, "2005", 141.5, 4, "Open sea from the air", "Open sea water seen from the air", TH_CREDIT, as("dvids", 1990, 2030, "sea|ocean|gulf|offshore|open water|waves?|deep[ -]?water|mile (deep|of water)")],
  ["general-drillship", TH_FILE, TH_PAGE, "2005", 132, 4, "Drillship from the air", "A drillship with its derrick on the water", TH_CREDIT, as("dvids", 2000, 2030, "drillships?|derricks?|drilling|wells?\\b|drill pipes?")],
  ["general-helideck", TH_FILE, TH_PAGE, "2005", 135.5, 5, "Helicopter on a ship's helideck", "A helicopter sits on the helideck of an offshore vessel", TH_CREDIT, as("dvids", 2000, 2030, "helidecks?|flew out|fly out|by helicopter")],
  ["general-hoses", FI_FILE, FI_PAGE, "2015", 33.8, 4, "Hoses and fittings at a terminal", "Thick hoses joined to a row of pipe fittings", FI_CREDIT, as("dvids", 2005, 2030, "hoses?|pipelines?|manifolds?|fittings?|loading")],
  ["general-fuel-dock", FI_FILE, FI_PAGE, "2015", 54, 7, "Pipes and warning sign at a dock", "Pipes, hoses and a dangerous cargo sign at a dock", FI_CREDIT, as("dvids", 2005, 2030, "hazard\\w*|dangerous|chemicals?|fuel|cargo|flammable")],
  ["general-hose-hands", FI_FILE, FI_PAGE, "2015", 62, 11, "Hands checking a hose coupling", "Gloved hands work on a hose coupling", FI_CREDIT, as("dvids", 2000, 2030, "hoses?|seals?|sealed|couplings?|connections?|gaskets?|checked")],
  ["general-meeting", FI_FILE, FI_PAGE, "2015", 104, 6, "Crew talking in hard hats", "Workers and inspectors in hard hats talk beside the water", FI_CREDIT, as("dvids", 2005, 2030, "engineers?|inspectors?|hard hats?")],
  ["general-paperwork", FI_FILE, FI_PAGE, "2015", 84, 11, "Inspectors reading files", "Officers go through files at a table", FI_CREDIT, as("dvids", 2005, 2030, "paperwork|documents?|permits?|files|reports?|inspection records?")],
  ["general-supply-boat", FI_FILE, FI_PAGE, "2015", 119.8, 5.5, "Offshore supply vessels in port", "Offshore supply vessels lie in port", FI_CREDIT, as("dvids", 2000, 2030, "supply (boats?|vessels?|ships?)|port\\b|harbou?r|dock(ed|s)?")],
  ["general-engine-room", ER_FILE, ER_PAGE, "2026", 9, 4, "Inspector among pipes and valves", "An inspector works among pipes and valves in an engine room", ER_CREDIT, as("dvids", 2000, 2030, "engines?|engine room|pipes?|valves?|pumps?|machinery|boilers?")],
  ["general-hatch", ER_FILE, ER_PAGE, "2026", 15, 4, "Inspector at a watertight hatch", "An inspector with a flashlight looks into a hatch", ER_CREDIT, as("dvids", 2000, 2030, "inspect\\w*|hatch\\w*|looked inside|checked")],
  ["general-freighter", ER_FILE, ER_PAGE, "2026", 21, 4, "Bulk freighter at a pier", "A red bulk freighter lies at a pier, seen from the air", ER_CREDIT, as("dvids", 2000, 2030, "freighters?|cargo|bulk carriers?|shipping")],
  ["general-tow-a", ST_FILE, ST_PAGE, "2019", 0, 8, "Small boats running at sea", "Boats run on green water seen from the air", ST_CREDIT, as("dvids", 2000, 2030, "sea|ocean|gulf|offshore|open water|boats?|vessels?")],
  ["general-tow-b", ST_FILE, ST_PAGE, "2019", 26, 8, "Cutter under way", "A cutter under way on the sea, seen from the air", ST_CREDIT, as("dvids", 2000, 2030, "cutters?|coast guard|vessels?|ships?|sea|ocean|gulf|offshore|open water")],
  ["general-cutter", RE_FILE, RE_PAGE, "2010", 39, 8, "Cutter on a blue sea", "A white cutter on a blue sea under clouds", RE_CREDIT, as("dvids", 1995, 2030, "cutters?|coast guard|sea|ocean|gulf|offshore|open water")],
  ["general-tanker", RE_FILE, RE_PAGE, "2010", 70, 8, "Tanker at sea", "A large tanker on the sea", RE_CREDIT, as("dvids", 1995, 2030, "tankers?|crude|cargo ships?|shipping")],
  ["general-crane-barge", CL_FILE, CL_PAGE, "2025", 32, 8, "Crane barge at work on a river", "A crane on a barge works beside a river bank", CL_CREDIT, as("dvids", 2000, 2030, "cranes?|barges?|piers?|lift(ed|ing)?")],
  ["general-pier-pour", CL_FILE, CL_PAGE, "2025", 56, 8, "Concrete work from a barge", "Trucks and workers pour concrete from a barge", CL_CREDIT, as("dvids", 2000, 2030, "pour(s|ed|ing)? (the )?concrete|concrete (was )?(poured|pour|work)|placed concrete|concrete crews?")],
  ["general-rail-bridge", CL_FILE, CL_PAGE, "2025", 72, 6, "Steel rail bridge", "A steel truss rail bridge over a river", CL_CREDIT, as("dvids", 1990, 2030, "bridges?|truss\\w*|railroad|rail line")],
  ["general-skyline", CL_FILE, CL_PAGE, "2025", 80, 8, "City on a river", "A city skyline seen across the water", CL_CREDIT, as("dvids", 2015, 2030, "city|downtown|skyline")],
  ["general-pour-crew", DC_FILE, DC_PAGE, "2024", 384, 8, "Night crew at a concrete pour", "A night crew in safety vests guides a concrete pour", DC_CREDIT, as("dvids", 2000, 2030, "pour(s|ed|ing)? (the )?concrete|concrete (was )?(poured|pour|work)|placed concrete|concrete crews?|night shift")],
  ["general-pour-funnels", DC_FILE, DC_PAGE, "2024", 448, 8, "Funnels set for a pour", "Workers stand by funnels set for an underwater pour", DC_CREDIT, as("dvids", 2000, 2030, "pour(s|ed|ing)? (the )?concrete|concrete (was )?(poured|pour|work)|placed concrete|concrete crews?|foundations?|piles?|footings?")],
  ["general-night-site", DC_FILE, DC_PAGE, "2024", 304, 8, "Construction lights at night", "A construction site under lights at night", DC_CREDIT, as("dvids", 1990, 2030, "all night|through the night|construction")],
  ["general-pump-truck", DC_FILE, DC_PAGE, "2024", 675.8, 9, "Concrete pump truck at night", "A concrete pump boom works at night", DC_CREDIT, as("dvids", 2000, 2030, "pour(s|ed|ing)? (the )?concrete|concrete (was )?(poured|pour|work)|placed concrete|concrete crews?|pump trucks?")],
  ["general-site-walk", MO_FILE, MO_PAGE, "2023", 25, 5, "Engineer walking a work site", "An engineer in a hard hat walks along a work site", MO_CREDIT, as("dvids", 2010, 2030, "engineers?|construction site|on site")],
  ["general-dozer", MO_FILE, MO_PAGE, "2023", 60, 8, "Earth movers on a work road", "Earth moving machines work on a dirt road", MO_CREDIT, as("dvids", 2000, 2030, "earth\\w*|soil|bulldozers?|fill\\b|embankments?")],
  ["general-excavator", MO_FILE, MO_PAGE, "2023", 100, 8, "Excavator moving soil", "An excavator digs and moves soil", MO_CREDIT, as("dvids", 2000, 2030, "excavat\\w+|dig(s|ging)?|dug|soil|earth")],
  ["general-slope", MO_FILE, MO_PAGE, "2023", 185, 8, "Excavators on a wooded slope", "Excavators work on a wooded slope", MO_CREDIT, as("dvids", 2000, 2030, "excavat\\w+|slopes?|hillsides?|cleared")],
  ["general-gates-open", TR_FILE, TR_PAGE, "2020", 0, 8, "Spillway gates letting water go", "Water starts down a dam spillway from raised gates", TR_CREDIT, as("dvids", 1990, 2030, "spillways?|gates?\\b|release[sd]?")],
  ["general-chute", TR_FILE, TR_PAGE, "2020", 16, 8, "Water down a spillway", "White water runs down a concrete spillway", TR_CREDIT, as("dvids", 1990, 2030, "spillways?|chute|concrete slabs?")],
  ["general-dam-wide", TR_FILE, TR_PAGE, "2020", 42, 8, "Dam releasing water", "A concrete dam releases water into the river", TR_CREDIT, as("dvids", 1990, 2030, "dams?|reservoirs?|downstream")],
  ["general-beaver-gates", BV_FILE, BV_PAGE, "2020", 0, 10, "Spillway gates at a dam", "Water pours between the piers of a dam spillway", BV_CREDIT, as("dvids", 1990, 2030, "spillways?|gates?\\b|outflow")],
  ["general-beaver-wide", BV_FILE, BV_PAGE, "2020", 18, 10, "Spillway with all gates running", "A dam spillway with every gate running", BV_CREDIT, as("dvids", 1990, 2030, "dams?|spillways?|reservoirs?")],
  ["general-frozen", FP_FILE, FP_PAGE, "2022", 0, 8, "Spillway in winter", "A dam spillway beside a frozen reservoir", FP_CREDIT, as("dvids", 1990, 2030, "winter|ice|frozen|reservoirs?|spillways?")],
  ["general-switchyard", FB_FILE, FB_PAGE, "2023", 8, 6, "Power switchyard", "Towers and lines of a power switchyard", FB_CREDIT, as("dvids", 1990, 2030, "electric\\w*|power (lines?|grid|plant|station)|transformers?|megawatts?")],
  ["general-panel", FB_FILE, FB_PAGE, "2023", 20, 4, "Operator at a wall panel", "A worker in a hard hat checks a wall panel", FB_CREDIT, as("dvids", 2000, 2030, "operators?|panels?|switch(es|ed)?|control room")],
  ["general-gallery", FB_FILE, FB_PAGE, "2023", 32, 7, "Walking a long gallery", "A man walks down a long concrete gallery", FB_CREDIT, as("dvids", 1990, 2030, "tunnels?|galler(y|ies)|inside the dam|conduits?|corridors?")],
  ["general-intake", FB_FILE, FB_PAGE, "2023", 60, 8, "Intake tower from the air", "A tall intake tower above a dam", FB_CREDIT, as("dvids", 1990, 2030, "intake|towers?|outlet works")],
  ["general-hydro", MS_FILE, MS_PAGE, "2020", 102, 8, "Long hydroelectric dam", "A long power dam across a wide river, seen from the air", MS_CREDIT, as("dvids", 1990, 2030, "dams?|hydro\\w*|power (plant|station)|wide river")],
  ["general-river-dam", MS_FILE, MS_PAGE, "2020", 340, 8, "River above a power dam", "A wide river above a power dam", MS_CREDIT, as("dvids", 1990, 2030, "river|upstream|reservoirs?")],
  ["general-staff-gauge", DM_FILE, DM_PAGE, "2024", 24, 5, "Water level gauge on a lock wall", "Painted water level marks on a lock wall", DM_CREDIT, as("dvids", 1990, 2030, "water level|river stage|water marks?|feet of water")],
  ["general-weir", DM_FILE, DM_PAGE, "2024", 71.5, 4, "Water spilling over a weir", "Water spills over a low dam", DM_CREDIT, as("dvids", 1990, 2030, "weirs?|spill(s|ing)? over|current")],
  ["general-lock", DM_FILE, DM_PAGE, "2024", 48, 7, "River lock gates", "The steel gates of a river lock", DM_CREDIT, as("dvids", 1990, 2030, "locks?\\b|navigation|gates?\\b")],
  ["general-towboat", DM_FILE, DM_PAGE, "2024", 144, 6, "Towboat working a barge", "A towboat works a barge on a river", DM_CREDIT, as("dvids", 1990, 2030, "towboats?|tugs?|tugboats?|barges?")],
  ["general-crane", DM_FILE, DM_PAGE, "2024", 250, 8, "Crane on a barge", "A crane on a floating plant", DM_CREDIT, as("dvids", 1990, 2030, "cranes?|hoist(ed|ing)?|lift(ed|ing)?")],
  ["general-slipway", EB_FILE, EB_PAGE, "1918", 63, 9, "Shipyard slipway, 1918", "A hull stands on a slipway among cranes in 1918", EB_CREDIT, as("internet-archive", 1900, 1945, "shipyards?|hulls?|slipway|launch(ed)?")],
  ["general-riveters", EB_FILE, EB_PAGE, "1918", 144, 8, "Riveters at steel plate, 1918", "Workers rivet steel plate in 1918", EB_CREDIT, as("internet-archive", 1890, 1955, "rivet\\w*|steel plates?|welders?|iron workers?|ironworkers?")],
  ["general-machine", EB_FILE, EB_PAGE, "1918", 162, 8, "Machine work on a part, 1918", "A worker shapes a metal part at a machine", EB_CREDIT, as("internet-archive", 1890, 1945, "machinists?|machines?|factory|foundry")],
  ["general-frames", EB_FILE, EB_PAGE, "1918", 225, 9, "Steel frames and scaffolds, 1918", "Men work on scaffolds around steel frames", EB_CREDIT, as("internet-archive", 1890, 1945, "scaffold\\w*|steel frames?|girders?|beams?")],
  ["general-arch", GC_FILE, GC_PAGE, "1961", 447.5, 8, "Arch dam going up", "A concrete arch dam under construction in a canyon", GC_CREDIT, as("internet-archive", 1945, 1985, "dams?|arch dam|canyon")],
  ["general-scaler", GC_FILE, GC_PAGE, "1961", 484, 11, "Man on a rope above a canyon", "A worker hangs on a rope at a canyon wall", GC_CREDIT, as("internet-archive", 1930, 1985, "ropes?|cliffs?|canyon walls?|rock face")],
  ["general-rock-dozer", GC_FILE, GC_PAGE, "1961", 555, 7, "Bulldozer pushing rock", "A bulldozer pushes broken rock", GC_CREDIT, as("internet-archive", 1940, 1985, "bulldozers?|broken rock|rubble|earth")],
  ["general-tunnel", GC_FILE, GC_PAGE, "1961", 574, 9, "Tunnel mouth in rock", "The mouth of a large tunnel cut in rock", GC_CREDIT, as("internet-archive", 1930, 1990, "tunnels?|diversion")],
  ["general-conveyor", GC_FILE, GC_PAGE, "1961", 850, 11, "Conveyor at a material plant", "Stone rides a conveyor at a material plant", GC_CREDIT, as("internet-archive", 1930, 1990, "conveyors?|aggregate|gravel|crushed")],
  ["general-steel-arch", GC_FILE, GC_PAGE, "1961", 392, 6, "Steel arch bridge over a canyon", "A steel arch bridge spans a deep canyon", GC_CREDIT, as("internet-archive", 1955, 2030, "arch bridge|steel arch|bridges?")],
  ["general-core-drill", TV_FILE, TV_PAGE, "1936", 16, 8, "Core drilling at a dam site, 1930s", "Men run a core drill at a site in the 1930s", TV_CREDIT, as("internet-archive", 1920, 1955, "drill(ed|ing)? (into )?(the )?(rock|ground)|core samples?|borings?|geolog\\w+|foundations?")],
  ["general-earthworks", TV_FILE, TV_PAGE, "1936", 294, 10, "Earthworks in the 1930s", "Raw earthworks at a building site in the 1930s", TV_CREDIT, as("internet-archive", 1920, 1955, "excavat\\w+|earth\\w*|soil|pit\\b")],
  ["general-diggers", TV_FILE, TV_PAGE, "1936", 400, 11, "Men digging with shovels", "Workers dig a trench by hand in the 1930s", TV_CREDIT, as("internet-archive", 1900, 1955, "dig(s|ging)?|dug|shovels?|trench(es)?|laborers?|labourers?")],
  ["general-old-chute", TV_FILE, TV_PAGE, "1936", 416, 10, "Material down a chute", "Wet material slides down a chute at a site", TV_CREDIT, as("internet-archive", 1920, 1955, "pour(s|ed|ing)? (the )?concrete|concrete (was )?(poured|pour|work)|placed concrete|concrete crews?")],
  ["general-dump-cars", TV_FILE, TV_PAGE, "1936", 444, 11, "Rail dump cars on a trestle", "Dump cars run along a work trestle", TV_CREDIT, as("internet-archive", 1900, 1950, "dump cars?|rail ?cars?|trestles?|haul(ed|ing)?")],
  ["general-river-boat", TV_FILE, TV_PAGE, "1936", 211.5, 8, "Small boat on a river, 1930s", "Men in a small boat on a river", TV_CREDIT, as("internet-archive", 1900, 1955, "river|boats?")],
  ["general-sitka-snow-flight", "https://d34w7g4gy10iej.cloudfront.net/video/2510/DOD_111345512/DOD_111345512.mp4", "https://www.dvidshub.net/video/984594/coast-guard-air-station-sitka-flight-training", "2025", 121, 7.97, "Helicopter before snowy mountains", "A helicopter flies far off in front of snow-streaked mountains", "U.S. Coast Guard / Petty Officers James Hague and Jose Hernandez via DVIDS", as("dvids", 1990, 2030, "flew out|fly out|by helicopter|helicopter (ride|flight)")],
  ["general-sitka-lake", "https://d34w7g4gy10iej.cloudfront.net/video/2510/DOD_111345512/DOD_111345512.mp4", "https://www.dvidshub.net/video/984594/coast-guard-air-station-sitka-flight-training", "2025", 230, 7.97, "Mountain lake from the air", "An aerial view of a mountain lake and steep rocky slopes", "U.S. Coast Guard / Petty Officers James Hague and Jose Hernandez via DVIDS", as("dvids", 1980, 2030, "lake\\b|mountains?|slopes?")],
  ["general-sitka-valley", "https://d34w7g4gy10iej.cloudfront.net/video/2510/DOD_111345512/DOD_111345512.mp4", "https://www.dvidshub.net/video/984594/coast-guard-air-station-sitka-flight-training", "2025", 252, 8.01, "Mountain valley from the air", "An aerial view of a mountain ridge and valley", "U.S. Coast Guard / Petty Officers James Hague and Jose Hernandez via DVIDS", as("dvids", 1980, 2030, "valley\\w*|mountains?|ridge\\w*")],
  ...PEOPLE_CLIPS,
];

/** Words that tell of the event or its harm: no general picture stands under such a line. */
const EVENT_LINE = /\b(explod\w+|explosion\w*|blasts?|blew|blow[- ]?outs?|fires?|fireball|burn\w*|sank|sink\w*|collaps\w+|fail(s|ed|ure|ures|ing)?|burst\w*|breach\w*|ruptur\w+|gave way|fell|falls?|died|dies|dead|deaths?|kill\w*|injur\w+|disaster\w*|catastroph\w+|crash\w*|leak\w*|spill\w*|flood\w*|broke|broken|crater|erosion|erod\w+|evacuat\w+|damage\w*|fear\w*|hit|hits|struck|strikes?|rammed|brushed|victims?|survivors?|missing|rescue\w*|bodies|body|did not (live|survive|come home)|never came home|lost (his|her|their) li\w+|pour\w* (crude|oil)|gush\w*)\b/i;

/** A stranger's face or back must not pass for a man of the story: no quote, no one's words, nobody lost or mourned. */
const NOT_A_STRANGER = /["“”]|\b(said|says|told|testif\w+|testimony|according|recalled|victims?|bod(y|ies)|missing|lost|never (came|went|returned)|widows?|famil(y|ies)|mourn\w*|memorial|funeral|survivors?|remains)\b|\b(the|these|those)\s+(\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen)\b/i;

/** The row a listed clip was cut from: its page address carries the second. @param {any} e */
export const generalRow = (e) => GENERAL_CLIPS.find((c) => `${c[2]}#t=${c[4]}` === String(e?.sourcePageUrl ?? ""));

/** A clip that shows a whole structure is never put under words for the story's own one ("the bridge"): it would read as it. */
const WHOLE = { river: ["torrent", "river-dam", "river-boat"], bridge: ["steel-arch", "rail-bridge"], dam: ["dam-wide", "beaver-wide", "beaver-gates", "gates-open", "chute", "arch", "hydro", "river-dam", "intake", "frozen", "sitka-lake"], rig: ["rig-crane", "drillship"] };
const OWN_WORDS = { bridge: "bridge|span|main pier", dam: "dam|spillway|reservoir|lake", rig: "rig|platform|horizon", river: "river" };
/** @param {string} id @param {string} line */
const readsAsOwn = (id, line) => Object.entries(WHOLE).some(([k, ids]) => ids.includes(id.slice("general-".length)) && new RegExp(`\\b(the|this|that|its|their)\\s+([a-z-]+\\s+){0,2}?(${OWN_WORDS[/** @type {"dam"} */ (k)]})\\b`, "i").test(line));

/**
 * The kinds of structure the whole story is about: a bridge or dam film shows no other bridge or dam. A rig film keeps its
 * other rigs for general lines (readsAsOwn holds them off "the rig"). @param {string} narration
 */
export const ownKinds = (narration) => ["bridge", "dam", "river"].filter((k) => (String(narration ?? "").match(new RegExp(`\\b${k}s?\\b`, "gi")) ?? []).length >= 4);

/**
 * The general clips a line may be shown over, the closest in words first; [] for a line about the event itself.
 * @param {string} line @param {any[]} clips the bank's clip list (engine/src/topic-banks.mjs bankClipList)
 * @param {{ year?: number, names?: string[], own?: string[] }} o the story's year, the words of the event's own name and the
 * kinds of structure it is about (`ownKinds`)
 */
export function generalFor(line, clips, o = {}) {
  const text = String(line ?? "");
  // The same rule as the general stills (bank-lines.mjs sceneWordFits): no happening, no name, no place, no exact date.
  if (!o.year || EVENT_LINE.test(text) || tellsHarm(text) || namesWhoWhereWhen(text) || (o.names ?? []).some((n) => n && new RegExp(`\\b${String(n).replace(/[^\p{L}\p{N} -]+/gu, "")}\\b`, "iu").test(text))) return [];
  return (clips ?? []).map((e) => {
    const row = /** @type {any} */ (generalRow(e)), from = row?.[9]?.general;
    const year = /** @type {number} */ (o.year);
    // An oil or gas reservoir is rock under the sea floor, not water behind a dam.
    if (!from || (from.people && NOT_A_STRANGER.test(text)) || (WHOLE.dam.includes(String(row[0]).slice(8)) && /\b(?:oil|gas)\b/i.test(text)) || year < from.since || year > from.until || readsAsOwn(String(row[0]), text) || (o.own ?? []).some((k) => /** @type {any} */ (WHOLE)[k]?.includes(String(row[0]).slice(8)))) return null;
    const n = new Set((text.match(new RegExp(`\\b(${from.says})\\b`, "gi")) ?? []).map((w) => w.toLowerCase())).size;
    return n ? { e, n } : null;
  }).filter(Boolean).sort((a, b) => /** @type {any} */ (b).n - /** @type {any} */ (a).n).map((x) => /** @type {any} */ (x).e);
}

/**
 * A bare word card whose line speaks of a kind of work or place takes a general moving picture of it, once each, in place.
 * The shot is marked `general`. No other shot is touched.
 * @param {any[]} video @param {any[]} clips @param {{ captions?: any[], year?: number, names?: string[], bad?: Set<string>, refuse?: (url: string) => boolean }} o
 */
export function generalOnCards(video, clips, o = {}) {
  /** @type {{ id: string, title: string, line: string }[]} */ const out = [];
  const used = new Set(video.map((v) => String(v.url ?? "")));
  const own = ownKinds((o.captions ?? []).map((c) => c.text).join(" "));
  for (const v of video) {
    if (v?.type !== "card" || strategyKind(v) !== "kinetic" || v.moment || v.locked || v.owner || v.coldOpen) continue;
    // A name standing on screen (a lower-third title) would name whoever the footage shows.
    const named = Boolean(String(v.title ?? "").trim());
    const start = Number(v.start), end = Number(v.end);
    const spoken = (o.captions ?? []).filter((c) => Number(c.start) < end && Number(c.end) > start).map((c) => c.text).join(" ");
    const line = `${v.said ?? ""} ${v.text ?? ""} ${spoken}`;
    const e = generalFor(line, clips, { ...o, own }).find((/** @type {any} */ c) => Number(c.seconds) >= end - start && !used.has(c.url) && !(named && /** @type {any} */ (generalRow(c))?.[9]?.general.people) && !o.bad?.has(c.url) && !o.refuse?.(c.url));
    if (!e) continue;
    used.add(e.url);
    for (const f of ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "smallDocument", "mechFill", "backdrop", "backdropIn", "ambientBackdrop", "still", "move", "held", "elsewhere"]) delete v[f];
    Object.assign(v, { type: "clip", shotType: "archival-video", url: e.url, sourceIn: 0, motion: "none", general: true });
    wearRecord(v, e);
    out.push({ id: String(v.id), title: String(e.title), line: line.trim() });
  }
  return out;
}
