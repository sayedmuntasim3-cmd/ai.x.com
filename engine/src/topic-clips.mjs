/**
 * Hand-picked moving footage of the event and the place, by topic id (engine/src/topic-banks.mjs reads it beside a seed's
 * own `clips`; scripts/build-bank.mjs cuts each moment into the topic's bank). Every row was looked at before it was added.
 * Same row as a seed's `clips`: [id, file, page, year, starts at second, seconds, title, caption, credit, source].
 * `source`: { source, licence, category }. No row: a US Coast Guard page marked PUBLIC DOMAIN on DVIDS.
 * Pure data (browser + Node).
 */
const STF_FILE = "https://archive.org/download/destruction_of_a_dam/destruction_of_a_dam.mp4";
const STF_PAGE = "https://archive.org/details/destruction_of_a_dam";
const STF_CREDIT = "Destruction of a Dam (1928 newsreel), Prelinger Archives";
const STF = Object.freeze({ source: "internet-archive", licence: "PUBLIC-DOMAIN", category: "1928 newsreel" });

const HVD_FILE = "https://archive.org/download/BoulderD1931_2/BoulderD1931_2.mp4";
const HVD_PAGE = "https://archive.org/details/BoulderD1931_2";
const HVD_CREDIT = "Boulder Dam, U.S. Bureau of Reclamation film, Prelinger Archives";
// `elsewhere`: another structure than the topic's own. The clip never gets the topic's name in its record (scripts/build-bank.mjs clipAssets).
const HVD = Object.freeze({ source: "internet-archive", licence: "PUBLIC-DOMAIN", category: "U.S. Bureau of Reclamation film", elsewhere: "Hoover Dam" });

// The years before the failure. `keep`: the middle share of the frame that is cut out, where the scan shows the film's coloured edge.
// `place`: filmed elsewhere than the topic's own site, so the record carries neither its name nor its place.
const FORD = Object.freeze({ source: "internet-archive", licence: "PUBLIC-DOMAIN", category: "Ford Motor Company film, U.S. National Archives", place: "Los Angeles, California" });
const USDA = Object.freeze({ source: "internet-archive", licence: "PUBLIC-DOMAIN", category: "U.S. Department of Agriculture film", place: "Sierra Nevada, California", keep: 0.92 });
const film = (/** @type {string} */ item, /** @type {string} */ year, /** @type {string} */ credit, /** @type {any} */ from) => (/** @type {string} */ id, /** @type {number} */ at, /** @type {number} */ seconds, /** @type {string} */ title, /** @type {string} */ caption) => [`stf-clip-${id}`, `https://archive.org/download/${item}/${item}.mp4`, `https://archive.org/details/${item}`, year, at, seconds, title, caption, credit, from];
const la16 = film("fc-fc-10", "1916", "Ford Motor Company film, 1916, U.S. National Archives", FORD);
const la20 = film("fc-fc-100", "1920", "Ford Motor Company film, 1920, U.S. National Archives", FORD);
const sierra = film("33-193", "1922", "Crops and Kilowatts, U.S. Department of Agriculture, 1922", USDA);

const TET_FILE = "https://archive.org/download/one-saturday-morning-1976-teton-dam-disaster/One%20Saturday%20Morning%20%281976%20Teton%20Dam%20disaster%29.mp4";
const TET_PAGE = "https://archive.org/details/one-saturday-morning-1976-teton-dam-disaster";
const TET_CREDIT = "One Saturday Morning, Utah Power & Light Company film; added footage Time/Life, KUTV, KSL, KID";
// The page says CC0, but that is only the uploader's claim: the film's end card credits Time/Life and three TV stations for
// added footage. So it is borrowed (QUOTED), and at most BORROWED.max such shots go in a film (rerank.mjs).
const TET = Object.freeze({ source: "internet-archive", licence: "QUOTED", category: "1976 film" });

const USGS_FILE = "https://usgs-ocapsv2-public-output-media.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/20110516_157_flooding/MP4/20110516_157_flooding.mp4";
const USGS_PAGE = "https://www.usgs.gov/media/videos/usgs-measures-flooding-morganza-spillway-and-across-louisiana";
const USGS = Object.freeze({ source: "usgs", licence: "PUBLIC-DOMAIN", category: "2011 Mississippi flood" });
const HESCO_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/1105/DOD_100171432/DOD_100171432.mp4";
const HESCO_PAGE = "https://www.dvidshub.net/video/114927";
const DVIDS = Object.freeze({ source: "dvids", licence: "PUBLIC-DOMAIN", category: "Louisiana" });
const BC_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/2204/DOD_108897787/DOD_108897787.mp4";
const BC_PAGE = "https://www.dvidshub.net/video/837661";

const stf = (/** @type {string} */ id, /** @type {number} */ at, /** @type {number} */ seconds, /** @type {string} */ title, /** @type {string} */ caption) => [`stf-clip-${id}`, STF_FILE, STF_PAGE, "1928", at, seconds, title, caption, STF_CREDIT, STF];
const hvd = (/** @type {string} */ id, /** @type {number} */ at, /** @type {number} */ seconds, /** @type {string} */ title, /** @type {string} */ caption) => [`hvd-clip-${id}`, HVD_FILE, HVD_PAGE, "1933", at, seconds, title, caption, HVD_CREDIT, HVD];
const tet = (/** @type {string} */ id, /** @type {number} */ at, /** @type {number} */ seconds, /** @type {string} */ title, /** @type {string} */ caption) => [`tet-clip-${id}`, TET_FILE, TET_PAGE, "1976", at, seconds, title, caption, TET_CREDIT, TET];
const usgs = (/** @type {string} */ id, /** @type {number} */ at, /** @type {number} */ seconds, /** @type {string} */ title, /** @type {string} */ caption) => [`orc-clip-${id}`, USGS_FILE, USGS_PAGE, "2011", at, seconds, title, caption, "U.S. Geological Survey", USGS];
const guard = (/** @type {string} */ id, /** @type {number} */ at, /** @type {number} */ seconds, /** @type {string} */ title, /** @type {string} */ caption) => [`orc-clip-${id}`, HESCO_FILE, HESCO_PAGE, "2011", at, seconds, title, caption, "Louisiana National Guard, via DVIDS", DVIDS];

// Coast Guard footage of the 2010 spill response; each DVIDS page is marked PUBLIC DOMAIN. No `source` row is needed.
const dw = (/** @type {string} */ path, /** @type {string} */ video) => (/** @type {string} */ id, /** @type {number} */ at, /** @type {number} */ seconds, /** @type {string} */ title, /** @type {string} */ caption) => [`dwh-clip-${id}`, `https://d34w7g4gy10iej.cloudfront.net/video/${path}`, `https://www.dvidshub.net/video/${video}`, "2010", at, seconds, title, caption, "U.S. Coast Guard, via DVIDS", DWH];
const DWH = Object.freeze({ source: "dvids", licence: "PUBLIC-DOMAIN", category: "U.S. Coast Guard" });
const DW_HOIST = dw("1312/DOD_101056308/DOD_101056308.mp4", "315069");
const DW_NIGHT = dw("1312/DOD_101056313/DOD_101056313.mp4", "315074");
const DW_DAY = dw("1312/DOD_101056312/DOD_101056312.mp4", "315073");
const DW_SKIM = dw("1312/DOD_101058442/DOD_101058442-720x480-800k.mp4", "315512");
const DW_AIR = dw("1312/DOD_101058563/DOD_101058563-720x480-800k.mp4", "315602");
const DW_FLARE = dw("1312/DOD_101058307/DOD_101058307-720x480-800k.mp4", "315421");
const DW_BURN = dw("1312/DOD_101056350/DOD_101056350-640x480-800k.mp4", "315094");
const DW_BEACH = dw("1312/DOD_101058322/DOD_101058322-720x480-800k.mp4", "315432");
const DW_BOP = dw("1312/DOD_101058908/DOD_101058908.mp4", "315809");
const DW_WALTON = dw("1312/DOD_101058474/DOD_101058474.mp4", "315539");
const DW_BOOM = dw("1312/DOD_101058467/DOD_101058467.mp4", "315533");
const DW_JUNIPER = dw("1312/DOD_101058450/DOD_101058450.mp4", "315518");

/**
 * "Deepwater Horizon Blowout Animation", the U.S. Chemical Safety Board's own film of 5 June 2014: a federal agency's work. It is drawn,
 * so every title says so. Only the drawn moments are used, never its split screens, which hold other people's pictures.
 */
/** Listed, not used: rightsOpen in topic-banks.mjs says why. */
const CSB_FILE = "https://archive.org/download/Deepwater_Horizon_Blowout_Animation/FCVCOWejlag.mp4";
const CSB_PAGE = "https://archive.org/details/Deepwater_Horizon_Blowout_Animation";
const CSB = Object.freeze({ source: "internet-archive", licence: "UNCONFIRMED", category: "U.S. Chemical Safety Board animation" });
const csb = (/** @type {string} */ id, /** @type {number} */ at, /** @type {number} */ seconds, /** @type {string} */ title, /** @type {string} */ caption) => [`dwh-clip-csb-${id}`, CSB_FILE, CSB_PAGE, "2014", at, seconds, `${title} (CSB animation)`, caption, "U.S. Chemical Safety Board, animation", CSB];

/** "The Valley of the Giant", U.S. Army Corps of Engineers, about 1950: 27 minutes, 1.3 GB, so each moment is cut from the address. */
const VG_FILE = "https://archive.org/download/gov.archives.arc.12767/gov.archives.arc.12767.mpeg";
const VG_PAGE = "https://archive.org/details/gov.archives.arc.12767";
const VG = Object.freeze({ source: "internet-archive", licence: "PUBLIC-DOMAIN", category: "Mississippi River" });
const vg = (/** @type {string} */ id, /** @type {number} */ at, /** @type {number} */ seconds, /** @type {string} */ title, /** @type {string} */ caption) => [`orc-clip-vg-${id}`, VG_FILE, VG_PAGE, "1950", at, seconds, title, `${caption} From the U.S. Army Corps of Engineers film The Valley of the Giant.`, "U.S. Army Corps of Engineers, The Valley of the Giant, National Archives", VG];
const VX_FILE = "https://d34w7g4gy10iej.cloudfront.net/video/1105/DOD_100175083/DOD_100175083.mp4";
const VX_PAGE = "https://www.dvidshub.net/video/115476";
const VX = Object.freeze({ source: "dvids", licence: "PUBLIC-DOMAIN", category: "2011 Mississippi flood" });
const vx = (/** @type {string} */ id, /** @type {number} */ at, /** @type {number} */ seconds, /** @type {string} */ title, /** @type {string} */ caption) => [`orc-clip-vx-${id}`, VX_FILE, VX_PAGE, "2011", at, seconds, title, caption, "U.S. Army Corps of Engineers, via DVIDS", VX];

/** @type {Readonly<Record<string, ReadonlyArray<any[]>>>} */
export const TOPIC_CLIPS = Object.freeze({
  // JOB 5: official public-domain salvage B-roll, explicitly dated AFTER the collapse. Never impact/initial rescue.
  "francis-scott-key-bridge": [
    ["key-job5-water-truss","https://d34w7g4gy10iej.cloudfront.net/video/2406/DOD_110351169/DOD_110351169.mp4","https://www.dvidshub.net/video/925903","2024",2,8,"Francis Scott Key Bridge wreckage at the waterline during June salvage","Broken truss legs stand in the Patapsco River on June 1, 2024, during Francis Scott Key Bridge salvage.","Video by Bobby Petty, U.S. Army Corps of Engineers, Baltimore District, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Francis Scott Key Bridge post-collapse salvage"}],
    ["key-job5-wide-wreck","https://d34w7g4gy10iej.cloudfront.net/video/2406/DOD_110351169/DOD_110351169.mp4","https://www.dvidshub.net/video/925903","2024",26,9,"Wide ruined truss during Francis Scott Key Bridge salvage","A wide view of a broken steel truss partly submerged in the Patapsco River during Francis Scott Key Bridge salvage on June 1, 2024.","Video by Bobby Petty, U.S. Army Corps of Engineers, Baltimore District, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Francis Scott Key Bridge post-collapse salvage"}],
    ["key-job5-lifting","https://d34w7g4gy10iej.cloudfront.net/video/2406/DOD_110351169/DOD_110351169.mp4","https://www.dvidshub.net/video/925903","2024",178,10,"Floating crane holds recovered Francis Scott Key Bridge steel overhead","A large crane holds recovered steel section 4B above the water during Francis Scott Key Bridge salvage, June 1, 2024.","Video by Bobby Petty, U.S. Army Corps of Engineers, Baltimore District, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Francis Scott Key Bridge post-collapse salvage"}],
    ["key-job5-barge-lift","https://d34w7g4gy10iej.cloudfront.net/video/2406/DOD_110351169/DOD_110351169.mp4","https://www.dvidshub.net/video/925903","2024",200,10,"Crane and barge beside the Francis Scott Key Bridge wreckage","A barge-mounted crane supports a recovered bridge steel section in Baltimore on June 1, 2024, during post-collapse salvage.","Video by Bobby Petty, U.S. Army Corps of Engineers, Baltimore District, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Francis Scott Key Bridge post-collapse salvage"}],
    ["key-job5-bridge-gap","https://d34w7g4gy10iej.cloudfront.net/video/2406/DOD_110351169/DOD_110351169.mp4","https://www.dvidshub.net/video/925903","2024",221,7,"Crane and broken Francis Scott Key Bridge approach spans","A wide view of the remaining approach spans, gap and salvage crane in Baltimore on June 1, 2024, weeks after the collapse.","Video by Bobby Petty, U.S. Army Corps of Engineers, Baltimore District, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Francis Scott Key Bridge post-collapse salvage"}],
    ["key-job5-transit","https://d34w7g4gy10iej.cloudfront.net/video/2406/DOD_110351169/DOD_110351169.mp4","https://www.dvidshub.net/video/925903","2024",290,10,"Floating crane transports Francis Scott Key Bridge steel","A crane carries a recovered steel section past remaining bridge spans in Baltimore on June 1, 2024, during salvage.","Video by Bobby Petty, U.S. Army Corps of Engineers, Baltimore District, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Francis Scott Key Bridge post-collapse salvage"}],
    ["key-job5-shore-cut","https://d34w7g4gy10iej.cloudfront.net/video/2404/DOD_110236790/DOD_110236790.mp4","https://www.dvidshub.net/video/919217","2024",25,7,"Excavator works on recovered Francis Scott Key Bridge steel at Sparrows Point","On April 15, 2024, an excavator works on recovered steel truss wreckage ashore at Sparrows Point for easier removal; not the March collapse.","Video by Petty Officer 2nd Class Ronald Hodges, U.S. Coast Guard Headquarters, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Francis Scott Key Bridge post-collapse salvage"}],
  ],
  "st-francis-dam": [
    stf("map", 242.5, 4.8, "Newspaper map of the St. Francis Dam flood path", "A pointer follows the path of destruction on a 1928 newspaper map of the St. Francis Dam flood."),
    stf("valley", 250.5, 9, "The valley below the St. Francis Dam after the flood, 1928", "The scoured valley floor below the St. Francis Dam after the flood of March 1928."),
    stf("ruins", 261.4, 4.7, "The ruins of the St. Francis Dam, 1928", "The canyon with the standing centre block of the broken St. Francis Dam, March 1928."),
    stf("block", 270, 6, "The last standing block of the St. Francis Dam", "The tall centre section of the St. Francis Dam still standing after the collapse, 1928."),
    stf("search", 294.6, 8, "Searchers wade the flooded riverbed, March 1928", "A line of searchers wades through the mud and water looking for victims of the St. Francis Dam flood."),
    stf("carry", 305.2, 7.6, "Rescue workers carry a load across the mud, 1928", "Rescue workers carry a load across the flooded riverbed after the St. Francis Dam collapse."),
    stf("washland", 316.2, 10.5, "Searchers cross the washed out ground, 1928", "Searchers cross the washed out ground along the Santa Clara River after the flood."),
    stf("school", 327.4, 8.4, "A school building in the flood debris, 1928", "Debris lies around a school building after the St. Francis Dam flood."),
    stf("house", 336.3, 7.6, "A wrecked house after the St. Francis Dam flood", "A house pushed and wrecked by the flood water, with debris piled in front of it, 1928."),
    stf("houses", 345, 6, "Damaged houses and debris, 1928", "Damaged houses with timber and brush piled against them after the St. Francis Dam flood."),
    stf("car", 370.2, 9, "A car wedged under a house by the flood", "A car jammed against a small house by the St. Francis Dam flood, 1928."),
    stf("store", 379.8, 5.4, "A wrecked grocery store after the flood", "The broken front of a grocery and meat market knocked off its footing by the flood, 1928."),
    stf("debris", 401.5, 5, "Mud and wreckage across the valley, 1928", "Mud and wreckage across the valley floor with hills behind, after the St. Francis Dam flood."),
    stf("wasteland", 411.9, 11.4, "The flood plain covered in wreckage", "Wreckage and mud cover the flood plain below the St. Francis Dam, 1928."),
    stf("bridge", 423.65, 4, "A steel bridge span wrecked by the flood", "A steel bridge span lies twisted and full of debris after the St. Francis Dam flood."),
    stf("people", 428, 8.4, "People stand on a broken bridge, 1928", "People stand on a broken bridge looking at the flood damage, March 1928."),
    stf("vehicles", 447.5, 6.5, "Smashed cars and machinery in the mud", "Smashed automobiles and machinery heaped in the mud after the St. Francis Dam flood."),
    stf("camp", 464.4, 7.6, "The relief camp after the St. Francis Dam flood", "People gather at a relief camp with tents after the St. Francis Dam disaster, 1928."),
    stf("meals", 475.6, 5.6, "Red Cross workers serve food to survivors", "Women serve food to a crowd of survivors after the St. Francis Dam flood, 1928."),
    // 25 Dec: "car" and "store" pointed at the shot before their own (wrecked houses, the car); every row was looked at again.
    stf("block-side", 276, 4, "The standing block of the St. Francis Dam against the canyon side", "The camera moves from the standing centre block of the St. Francis Dam to the bare canyon side, 1928."),
    stf("block-face", 280.4, 5.3, "The stained face of the standing block, from below", "Dark water stains run down the broken face of the standing block of the St. Francis Dam, 1928."),
    stf("street", 351.2, 6, "Broken houses along a mud covered street, 1928", "A row of broken wooden houses stands behind heaps of timber after the St. Francis Dam flood."),
    stf("tracks", 357.4, 6.2, "Tracks through the mud past damaged houses, 1928", "Wheel tracks cross the deep mud in front of damaged houses after the St. Francis Dam flood."),
    stf("torn-houses", 364, 5.6, "Houses torn open by the flood, 1928", "Wooden houses torn open and pushed out of line by the St. Francis Dam flood."),
    stf("timber", 385.6, 4, "A heap of broken timber where buildings stood", "Broken timber and a tilted building beside a street after the St. Francis Dam flood, 1928."),
    stf("brush", 406.6, 4.8, "Uprooted trees and brush left by the flood", "Uprooted trees and brush cover a field after the St. Francis Dam flood, 1928."),
    stf("bridge-deck", 437.2, 8.6, "The torn deck of a river bridge, 1928", "The camera follows the torn deck of a bridge and a tree trunk caught in its steel after the St. Francis Dam flood."),
    stf("serving", 482, 8, "Volunteers hand out food after the flood, 1928", "Volunteers hand plates of food to children and families after the St. Francis Dam flood."),
    // 26 Dec: the city, concrete work and electric power of the time. None shows the dam, and no title says so.
    la16("la-park", 191.8, 6, "People walk in a Los Angeles park, 1916", "A crowd walks through Central Park in downtown Los Angeles, in a film made by the Ford Motor Company in 1916."),
    la16("la-fountain", 199, 8, "The fountain in Central Park, Los Angeles, 1916", "People sit by the fountain in Central Park in downtown Los Angeles, in a film made by the Ford Motor Company in 1916."),
    la16("la-store", 208.5, 4.5, "Shops and cars in Los Angeles, 1916", "Cars pass a department store in Los Angeles in a film made by the Ford Motor Company in 1916."),
    la16("la-tunnel", 324.5, 7.5, "Cars leave a Los Angeles tunnel, 1916", "Cars drive out of the double tunnel on Hill Street in Los Angeles in a film made by the Ford Motor Company in 1916."),
    la20("la-gravel", 124.2, 5.4, "Sand and gravel for concrete, Los Angeles, 1920", "Heaps of sand and gravel wait for the concrete mixer on a road job in Los Angeles, in a film made by the Ford Motor Company in 1920."),
    la20("la-mixer", 131.8, 9, "A steam concrete mixer at work, Los Angeles, 1920", "A steam concrete mixer lifts its bucket on a road job in Los Angeles, in a film made by the Ford Motor Company in 1920."),
    la20("la-crew", 145.4, 5.8, "A crew at the concrete mixer, Los Angeles, 1920", "Workers and cement sacks beside a concrete mixer on a road job in Los Angeles, in a film made by the Ford Motor Company in 1920."),
    la20("la-pour", 153.4, 6, "Workers pour wet concrete from a pipe, 1920", "Workers guide a pipe that pours wet concrete on a road job in Los Angeles, in a film made by the Ford Motor Company in 1920."),
    la20("la-shovel", 162.8, 6.8, "A worker levels wet concrete with a shovel, 1920", "A worker levels wet concrete with a shovel on a road job in Los Angeles, in a film made by the Ford Motor Company in 1920."),
    la20("la-smooth", 188, 5.4, "A worker smooths fresh concrete, 1920", "A worker smooths fresh concrete by hand on a road job in Los Angeles, in a film made by the Ford Motor Company in 1920."),
    la20("la-finish", 197.4, 11, "A crew finishes wet concrete, 1920", "A crew pours and rolls wet concrete on a road job in Los Angeles, in a film made by the Ford Motor Company in 1920."),
    sierra("generator", 405.2, 11, "Generators turn in a California power house, 1922", "Generators turn in a power house in the Sierra Nevada, in a film made by the U.S. Department of Agriculture in 1922."),
    sierra("tailrace", 427, 9, "Water rushes out of a California power house, 1922", "Water rushes out from under a power house in the Sierra Nevada, in a film made by the U.S. Department of Agriculture in 1922."),
    sierra("lines", 462.2, 12, "Power lines cross the California mountains, 1922", "Electric power lines cross the Sierra Nevada, in a film made by the U.S. Department of Agriculture in 1922."),
    hvd("bedrock", 330, 10, "Digging down to bedrock for Hoover Dam", "Shovels and trucks dig down to solid bedrock in the canyon for Hoover Dam, then called Boulder Dam, about 1933."),
    hvd("scalers", 124, 7, "High scalers clear loose rock at Hoover Dam", "Men on ropes clear loose rock from the canyon wall for Hoover Dam, then called Boulder Dam, about 1932."),
    hvd("buckets", 611, 7, "The first concrete for Hoover Dam goes down", "Buckets lower the first concrete to the bedrock of Hoover Dam, then called Boulder Dam, June 1933."),
    hvd("pour", 711, 4.5, "Men spread wet concrete at Hoover Dam", "Workers spread wet concrete between the forms of Hoover Dam, then called Boulder Dam, 1933."),
    hvd("blocks", 926, 7.5, "Hoover Dam rises in separate blocks", "Hoover Dam, then called Boulder Dam, rises in rows of separate concrete blocks, 1934."),
    hvd("face", 1189, 9, "The curved face of Hoover Dam under construction", "The curved concrete face of Hoover Dam, then called Boulder Dam, under construction, about 1934."),
  ],
  "teton-dam": [
    tet("breach-1", 168, 4.8, "Water tears through the breach in the Teton Dam", "Muddy water cuts through the failing Teton Dam earth embankment, 5 June 1976."),
    tet("breach-2", 183.4, 5, "The Teton Dam breach widens", "Water and dust pour through the widening breach of the Teton Dam, 5 June 1976."),
    tet("breach-3", 195, 5, "The Teton Dam collapsing, dust in the breach", "A cloud of spray rises as the Teton Dam embankment collapses into the breach, 1976."),
    tet("breach-4", 204, 5, "The flood pouring out through the Teton Dam", "The reservoir pours through the broken Teton Dam, seen from above, 5 June 1976."),
    tet("town-roofs", 293, 5, "Flooded houses up to their roofs, 1976", "Houses stand in brown flood water up to the roofs after the Teton Dam collapse."),
    tet("homes-water", 311, 4, "Homes under flood water after the Teton Dam failed", "Houses and wreckage stand in deep flood water after the Teton Dam failure, June 1976."),
    tet("roofs-air", 319, 4.5, "Rooftops in the flood", "Rooftops show above the flood water from the Teton Dam, June 1976."),
    tet("aerial-flood", 389, 5, "The flood spread over farm land, from the air", "The Teton Dam flood covers farm land, seen from an aircraft, June 1976."),
    tet("aerial-debris", 400, 5, "Wreckage scattered over the flooded land, from the air", "Uprooted trees and wreckage scattered over flooded ground after the Teton Dam failure."),
    tet("highway", 433, 4, "Flood water running across the land", "Brown flood water runs across the land below the broken Teton Dam, June 1976."),
    tet("farm", 449.2, 5, "A farm standing in flood water", "Farm buildings stand in deep brown flood water after the Teton Dam collapse."),
    tet("wreck-street", 475.1, 4, "Wrecked belongings and a school bus after the flood", "Broken belongings and debris in front of school buses after the Teton Dam flood."),
    tet("house-moved", 495.7, 4, "Homes damaged by the Teton Dam flood", "Homes stand damaged among flood water and wreckage after the Teton Dam failure, June 1976."),
    tet("mud-town", 525, 4.9, "A flooded town from the air", "A town with mud and wreckage between the houses, seen from the air after the Teton Dam flood."),
    tet("road-gone", 910, 5, "A road torn apart where the flood crossed", "A broken road and bridge deck in the mud where the Teton Dam flood crossed."),
    tet("remains", 928.9, 5, "What is left of the Teton Dam", "The remaining side of the broken Teton Dam beside the water left in the river, 1976."),
    tet("plain", 948, 5, "The farm plain below the Teton Dam, from the air", "Green farm fields and roads on the Snake River plain below the Teton Dam."),
    tet("gap-air", 985, 5, "The breached Teton Dam from the air", "An aerial view of the Teton Dam with the great gap torn through it and the reservoir behind."),
    tet("canyon", 998.5, 5, "The Teton River canyon after the flood", "The Teton River running through its stripped canyon after the dam failed."),
    tet("crews-mud", 1203.9, 5, "Utility crews working in the mud, from the air", "Crews and trucks work in the mud to restore power after the Teton Dam flood."),
    tet("cleanup", 1212, 5, "A bulldozer clears a wrecked house", "A bulldozer pulls down a house wrecked by the Teton Dam flood."),
  ],
  "deepwater-horizon": [
    csb("rig-night", 241.8, 6.6, "The Deepwater Horizon rig lit at night", "The drilling rig Deepwater Horizon floats on its columns at night, its derrick and decks lit, before the explosion."),
    csb("rig-line", 82.2, 7.8, "The rig, the long pipe and the well in the sea floor", "From the floating rig the riser pipe runs down through deep water to the blowout preventer and the well in the sea floor."),
    csb("drill-bit", 91.2, 11.5, "The drill bit cuts into rock that holds oil and gas", "The drill bit turns at the bottom of the well, in rock under the sea floor that holds water, crude oil and natural gas."),
    csb("mud", 133, 12, "Drilling mud goes down the pipe and back up the well", "Heavy drilling mud is pumped down the drill pipe, out at the bit and back up around it; its weight holds the pressure back."),
    csb("bop-floor", 154.2, 9, "The blowout preventer standing on the sea floor", "The blowout preventer, a tall stack of valves, stands over the well on the dark sea floor."),
    csb("bop-inside", 107.5, 11.5, "Inside the blowout preventer, with the drill pipe through it", "The view moves up inside the blowout preventer; the drill pipe runs through its open valves."),
    csb("rams", 164.2, 7.4, "The rams of the blowout preventer around the drill pipe", "The metal rams of the blowout preventer wait on both sides of the drill pipe."),
    csb("deep-pipe", 175, 5.6, "The riser pipe goes down through a mile of dark water", "The riser pipe goes down from the surface through deep water to the sea floor."),
    csb("shear", 203.8, 12, "The blind shear ram closes and cuts the drill pipe", "How the blind shear ram should work: two blades close, cut the drill pipe and seal the well in an emergency."),
    csb("gas-rises", 228.6, 8.4, "Gas and oil pass the blowout preventer and rise to the rig", "Oil and gas have already passed the blowout preventer and rise through the riser toward the rig."),
    csb("annular", 251.6, 6.5, "The crew closes the upper rubber seal around the pipe", "A rubber annular preventer closes around the drill pipe, while oil and gas are already above it in the riser."),
    csb("pipe-ram", 264.8, 7.4, "The pipe ram closes and the pressure builds in the well", "The pipe ram closes around the drill pipe and seals the space around it; pressure builds inside the pipe."),
    csb("pressure", 288.5, 12, "Oil and gas push up inside the drill pipe", "Oil and gas at high pressure fill the drill pipe inside the blowout preventer."),
    csb("buckled", 306.8, 6, "The drill pipe buckles inside the blowout preventer", "The drill pipe bends out of the centre inside the blowout preventer; the CSB calls it effective compression."),
    csb("shear-miss", 314.7, 6.6, "The blind shear ram closes on the bent pipe", "The blades of the blind shear ram close, but the drill pipe is bent to one side and is not cut cleanly."),
    csb("puncture", 517.8, 5, "The bent drill pipe is punctured and not sealed", "The blind shear ram punctured the bent drill pipe, and oil and gas could go on escaping."),
    csb("explosion", 326, 12, "The rig explodes and burns at night", "Gas reaches the deck and the Deepwater Horizon explodes and burns in the night."),
    csb("sinking", 340.4, 7.6, "The burning rig tilts and sinks", "Two days after the explosion the burning rig sinks into the Gulf of Mexico."),
    csb("battery", 420.2, 12, "The battery of the blue control pod runs low", "In the blue control pod the backup battery is too weak to work the solenoid valve."),
    csb("wired", 437.8, 12, "A solenoid valve in the yellow pod, wired wrong", "In the yellow control pod one coil of the solenoid valve is wired the wrong way, so the two coils work against each other."),
    DW_SKIM("skim-far", 5.5, 9, "A Coast Guard cutter skimming oil off the coast, June 2010", "A Coast Guard cutter works the water off the Alabama and Florida coast during the Deepwater Horizon oil spill, June 2010."),
    DW_SKIM("skim-boom", 27, 8, "An oil skimmer working inside orange boom", "An oil skimmer draws in oil inside a ring of orange boom, Deepwater Horizon response, June 2010."),
    DW_SKIM("skim-deck", 38, 12, "Crew watch the skimming boom from a Coast Guard cutter", "The crew of a Coast Guard cutter watch the oil boom beside the ship at dusk, June 2010."),
    DW_SKIM("skim-close", 53, 9.1, "Oily water swirls into a skimmer", "Oily water swirls into a skimmer head, seen close, Deepwater Horizon spill, June 2010."),
    DW_SKIM("skim-head", 72.5, 10.7, "A skimmer head pulling in oil", "A skimmer pulls a sheet of oil off the Gulf surface, June 2010."),
    DW_AIR("air-plane", 5, 12, "A Coast Guard aircraft flies over the Gulf spill", "A Coast Guard HC-144 aircraft flies over the Gulf of Mexico looking for heavy oil, June 2010."),
    DW_AIR("air-fleet", 20.5, 9.3, "The fleet of ships at the leaking well, from the air", "Ships and rigs gathered over the leaking Macondo well, seen from the air, June 2010."),
    DW_AIR("air-flares", 44, 12, "Ships flaring gas at the well site, from the air", "Vessels at the well site burn off gas brought up from the damaged well, seen from the air, June 2010."),
    DW_AIR("air-smoke", 57, 8, "Smoke rises over the well site", "A flare and black smoke rise from a ship at the well site, rigs around it, June 2010."),
    DW_AIR("air-sheen", 68, 12, "Oil sheen spreading on the Gulf, from the air", "A pale sheet of oil spreads across the Gulf of Mexico, seen from the air, June 2010."),
    DW_AIR("air-slick", 84, 12, "Streaks of oil on the sea surface", "Streaks and patches of oil cover the sea surface, seen from a Coast Guard aircraft, June 2010."),
    DW_FLARE("flare-dusk", 5, 5.1, "The drillship Discoverer Enterprise flaring at dusk", "The drillship Discoverer Enterprise burns gas from the damaged well at dusk, May 16, 2010."),
    DW_FLARE("flare-close", 17, 5, "The gas flare seen close at night", "A huge gas flame burns at the end of the flare boom of the Discoverer Enterprise, May 2010."),
    DW_FLARE("flare-boom", 65, 5, "Flare boom burning gas from the damaged wellhead", "Gas from the damaged Deepwater Horizon wellhead burns on a flare boom at night, May 2010."),
    DW_FLARE("flare-day", 83, 6.8, "The flare boom under a cloudy sky", "The flare boom of a drillship burns gas from the damaged well under a cloudy sky, May 2010."),
    DW_BURN("burn-wide", 4.5, 12, "Black smoke from a controlled burn of spilled oil", "A tall column of black smoke rises from a controlled burn of spilled oil in the Gulf, April 28, 2010."),
    DW_BURN("burn-near", 21, 10.2, "Vessels beside a controlled oil burn", "Vessels work beside a controlled burn of spilled oil, black smoke above the water, April 2010."),
    DW_BURN("burn-column", 32, 5, "The smoke column of an oil burn at sea", "A controlled burn of oil sends a thick smoke column over calm water, April 2010."),
    DW_BEACH("beach-bags", 9, 12, "A cleanup worker on a Grand Isle beach", "A worker shovels oiled sand on the beach at Grand Isle, Louisiana, May 21, 2010."),
    DW_BEACH("beach-crew", 28, 12, "Cleanup workers shovel oil from the beach", "Contract workers shovel washed-up oil into bags on a Grand Isle beach, May 2010."),
    DW_BEACH("beach-oil", 59.5, 5.2, "Patches of oil on the sand", "Dark patches of washed-up oil lie on the sand at Grand Isle, May 2010."),
    DW_BEACH("beach-work", 66, 12, "Workers bagging oiled sand", "Workers with shovels and bags clear oiled sand along the surf at Grand Isle, May 2010."),
    DW_BEACH("beach-sacks", 87, 7, "Bags of oiled sand on the beach", "Filled bags of oiled sand lie in a row on the Grand Isle beach, May 2010."),
    DW_BOP("bop-rise", 4, 10.8, "The blowout preventer breaks the surface of the Gulf", "The damaged blowout preventer of the Deepwater Horizon well is lifted out of the Gulf by the vessel Q4000, September 2010."),
    DW_BOP("bop-cap", 15, 7.5, "The top of the recovered blowout preventer rises from the water", "Crews of the Q4000 raise the damaged blowout preventer from the sea, September 2010."),
    DW_BOP("bop-lower", 23.5, 7.5, "The lower pipes of the blowout preventer come out of the sea", "The damaged blowout preventer, hoses and frame hanging below it, is lifted clear of the Gulf, September 2010."),
    DW_BOP("bop-surface", 37, 6.5, "The blowout preventer stack at the waterline", "The frame of the recovered blowout preventer at the waterline beside the Q4000, September 2010."),
    DW_BOP("bop-derrick", 64.5, 11.5, "The crane derrick at night during the lift", "The derrick of the Q4000 works at night during the recovery of the blowout preventer, September 2010."),
    DW_BOP("bop-crew", 80.5, 7.5, "Crew on deck secure the recovered equipment", "Crew members of the Q4000 work on deck around the recovered blowout preventer, September 2010."),
    DW_BOP("bop-deck", 89, 11.7, "Workers around the blowout preventer on deck", "Workers gather around the blowout preventer on the deck of the Q4000, September 2010."),
    DW_BOP("bop-stack", 101, 12, "The recovered blowout preventer standing on deck", "The blowout preventer taken from the Deepwater Horizon well stands on the deck of the Q4000, September 2010."),
    DW_WALTON("fwb-lines", 8, 9.7, "A line of washed-up oil on a Florida beach", "A dark line of washed-up oil on the sand at Fort Walton Beach, Florida, June 2010."),
    DW_WALTON("fwb-shovel", 29, 8.7, "Workers in boots clear oil from Fort Walton Beach", "Workers scoop oil from the sand at Fort Walton Beach, Florida, June 2010."),
    DW_WALTON("fwb-oil", 40, 7.7, "A net scoop lifts tar from the sand", "A worker scoops tar patches from the beach sand, Fort Walton Beach, June 2010."),
    DW_WALTON("fwb-shore", 60, 7.7, "A response team stands at the water on a Florida beach", "Cleanup workers and a Coast Guard member at the waterline, Fort Walton Beach, June 2010."),
    DW_BOOM("boom-boat", 17, 10.1, "A Coast Guard boat crew lays orange boom", "Coast Guard and contract crews set oil boom off Raccoon Island, Louisiana, June 2010."),
    DW_BOOM("boom-line", 30, 12, "A long line of boom behind a Coast Guard boat", "A Coast Guard boat tows orange boom off Raccoon Island, Louisiana, June 2010."),
    DW_BOOM("boom-hands", 48, 5, "A crew member reaches down to the boom", "A crew member works on an oil boom from the side of a small boat, Raccoon Island, June 2010."),
    DW_BOOM("boom-crew", 60, 5, "A boat crew works beside the boom", "Coast Guard crew in a small boat beside the orange oil boom, Louisiana, June 2010."),
    DW_BOOM("boom-deck", 89, 5, "Hands tie a section of boom", "Crew tie together a section of oil boom on deck off Raccoon Island, June 2010."),
    DW_BOOM("boom-skiff", 186, 5, "A skiff crew works the boom in oily water", "A small boat crew handles the boom in stained water off Raccoon Island, June 2010."),
    DW_JUNIPER("juniper-oil", 24, 8.7, "Brown oil gathered in a skimming net from a Coast Guard cutter", "Oil collects in a skimming rig beside the Coast Guard cutter Juniper, June 13, 2010."),
    DW_JUNIPER("juniper-slick", 33, 10.7, "A patch of oil held in the boom beside the cutter", "A brown patch of oil held beside the cutter Juniper during skimming, June 2010."),
    DW_HOIST("hoist-basket", 20.3, 9.4, "A rescue basket is hauled up to the helicopter", "A Coast Guard helicopter crew hauls up a rescue basket at night near the burning Deepwater Horizon, April 2010."),
    DW_NIGHT("night-far", 35.4, 12, "The burning Deepwater Horizon at night, seen from a distance", "The Deepwater Horizon rig burns at night with support boats around it, April 2010."),
    DW_NIGHT("night-boats-far", 47.9, 12, "Boats spray water on the burning rig at night", "Boats throw water on the burning Deepwater Horizon at night, April 2010."),
    DW_DAY("day-boats", 90.3, 12, "Fire boats beside the burning rig by day", "Boats spray water into the fire and smoke of the Deepwater Horizon, April 2010."),
    DW_DAY("day-tug", 102.8, 12, "Flames and black smoke over the Deepwater Horizon", "A vessel passes near the flames and smoke of the burning Deepwater Horizon, April 2010."),
    DW_AIR("air-site", 30.5, 12, "Dozens of vessels gathered at the well site", "Ships and rigs gathered around the leaking Macondo well, seen from a Coast Guard aircraft, 2010."),
    DW_AIR("air-oil", 96.3, 10.8, "Oil streaking across the Gulf, from the air", "Bands of oil on the surface of the Gulf of Mexico, seen from the air, 2010."),
    DW_FLARE("flare-evening", 39.1, 8.1, "A flare burning from a boom in the evening", "A flare boom burns gas from the damaged well in the evening, 2010."),
    DW_FLARE("flare-cloud", 74.6, 7.5, "Flaring under heavy clouds", "A drillship burns off gas from the damaged well under a cloudy sky, 2010."),
    DW_BEACH("beach-shovel", 48.6, 10.5, "A shovel scrapes oil from the beach", "A cleanup worker scrapes washed-up oil from the sand at Grand Isle, May 2010."),
    DW_BOP("bop-frame", 56.3, 7.4, "Looking down on the recovered blowout preventer", "The damaged blowout preventer hangs over the water beside the Q4000, September 2010."),
    DW_BOP("bop-night", 113.3, 9.8, "The blowout preventer on deck under work lights", "Crews of the Q4000 work around the recovered blowout preventer at night, September 2010."),
    DW_WALTON("fwb-team", 18.3, 9.4, "A cleanup team collects tar on a Florida beach", "Cleanup workers bag tar from the sand at Fort Walton Beach, Florida, 2010."),
    DW_WALTON("fwb-tape", 48.3, 9.4, "Workers bag oiled material behind beach tape", "Workers clear washed-up oil from a taped-off stretch of beach in Florida, 2010."),
    DW_BOOM("boom-wait", 65.3, 6.3, "A Coast Guard boat beside a line of boom", "A Coast Guard boat crew works beside orange oil boom, 2010."),
    DW_BOOM("boom-tow", 72.2, 8.4, "Boom paid out behind a work vessel", "A line of oil boom stretches out from the deck of a Coast Guard work vessel, 2010."),
    DW_BOOM("boom-fix", 96.6, 12, "Hands fasten a section of oil boom", "Crew members join sections of oil boom on deck, 2010."),
    DW_BOOM("boom-load", 116.4, 12, "A deck crew handles oil boom", "Crews move oil boom on the deck of a Coast Guard work vessel, 2010."),
    DW_BOOM("boom-tender", 130, 10.1, "The Coast Guard tender Axe", "The U.S. Coast Guard tender Axe during the spill response, 2010."),
    DW_BOOM("boom-anchor", 173.2, 12, "A boat crew works the boom from the water", "Crews in a small boat handle orange oil boom on the Gulf, 2010."),
    DW_JUNIPER("juniper-watch", 5.3, 12, "A crew member watches the oil from the bridge", "A crew member looks out from the bridge of a Coast Guard cutter at oil on the water, 2010.")
  ],
  "old-river-control": [
    vg("flood-water", 391, 9, "A Mississippi flood running over the land", "Flood water runs fast over low land along the Mississippi in an early flood."),
    vg("sandbags", 400.6, 11.6, "Men carry sandbags up a Mississippi levee", "A line of men carries sandbags along the top of a levee during an early Mississippi flood."),
    vg("rail-bridge", 412.6, 11.8, "Flood water up to the deck of a long bridge", "A long steel bridge stands with the flood water just below its deck."),
    vg("washout", 429, 10, "Flood water tearing through a town and a road", "Rushing water and a washed-out line in an early flood."),
    vg("wrecked", 442, 7, "Houses wrecked by a flood", "Houses broken open and thrown down by flood water."),
    vg("drowned-town", 463.8, 11, "A town under flood water behind a low wall", "Roofs and trees stand out of the flood water."),
    vg("boat", 479.3, 8.3, "A boat rows between flooded houses", "A small boat moves between flooded houses, then past a drowned bridge."),
    vg("relief", 497, 7.8, "Children receive milk in a flood relief camp", "Children line up for milk at a relief station after an early Mississippi flood."),
    vg("bonnet", 603.4, 12, "The Bonnet Carre Spillway near New Orleans", "The sign and the long concrete piers of the Bonnet Carre Spillway, about 1950."),
    vg("jets", 916, 12, "Water jets cut away a river bank", "High pressure jets and a dredge cut into a high bank to move the river, about 1950."),
    vg("dredge", 934, 12, "A dredge and its pipeline on the Mississippi", "A large dredge and its floating pipeline work on the river, about 1950."),
    vg("dredge-bluff", 967, 11, "A dredge working under a cut bank", "A dredge works beside a freshly cut river bank, about 1950."),
    vg("blast", 991.5, 11, "A charge blows open a new river channel", "An explosion throws up earth where engineers open a cutoff channel, about 1950."),
    vg("breach", 1002.9, 4.7, "The river breaks through the new cut", "Water rushes through the opening of a new channel, about 1950."),
    vg("new-channel", 1012.3, 7, "The river pouring into its new channel", "The river widens a new channel between raw banks, about 1950."),
    vg("fallen-trees", 1028.3, 10, "Trees falling into the river from a caving bank", "Trees lie in the water where the river has eaten its bank."),
    vg("caving", 1038.7, 10, "The river eating into a high bank", "A high bank caves into the fast Mississippi."),
    vg("mat-crane", 1240.7, 10, "A crane lifts concrete mats for the river bank", "Crews load jointed concrete mats that protect the river bank, about 1950."),
    vg("mat-crew", 1254, 9.5, "A crew hauls on the concrete mat", "A large crew works the concrete mat on the deck of a mat-laying barge, about 1950."),
    vg("mat-sink", 1300.7, 9, "A concrete mat slides into the Mississippi", "The jointed concrete mat slides off the barge to cover the river bed, about 1950."),
    vg("mat-tow", 1310, 9, "The mat laying barge at work on the river", "Workers ride the mat as it goes down, with a steam boat behind, about 1950."),
    vg("mat-deck", 1378.2, 11, "Men spread concrete mats on a barge deck", "Dozens of workers and cranes assemble the mats that hold the river in place, about 1950."),
    usgs("gates", 40.8, 4.1, "A long flood control gate structure in Louisiana, 2011", "A long concrete flood control structure with rows of gate bays, filmed during the 2011 Mississippi flood."),
    usgs("trees", 97, 4.5, "Flood water up into the trees, 2011", "Brown flood water stands high in the trees during the 2011 flood in Louisiana."),
    usgs("churn", 105, 4, "The muddy river running fast", "Fast muddy water churns on the river during the 2011 Mississippi flood."),
    usgs("rapids", 131.9, 4, "Flood water running rough along the tree line", "Rough brown water runs along a line of trees during the 2011 flood."),
    guard("levee-water", 12.4, 4, "Flood barriers beside the water at Morgan City, 2011", "Sand-filled flood barriers beside high water at Morgan City, Louisiana, May 2011."),
    guard("barriers", 17.2, 5, "Rows of flood barriers at Morgan City", "A long row of wire and fabric flood barriers built along the water at Morgan City in May 2011."),
    guard("loader", 60.4, 5, "A loader fills the flood barriers", "A Louisiana National Guard loader pours sand into flood barriers at Morgan City, 2011."),
    guard("sand", 80.4, 5, "Heavy machines move sand for the levee", "Guard machines move sand to build flood protection at Morgan City in 2011."),
    ["orc-clip-bonnet", BC_FILE, BC_PAGE, "2022", 3.8, 4.1, "Water spilling through the gates of the Bonnet Carre spillway", "Water spills between the piers of the Bonnet Carre spillway on the Mississippi River above New Orleans.", "U.S. Army Corps of Engineers, via DVIDS", DVIDS],
    vx("river", 5.1, 4, "The swollen Mississippi at Vicksburg, May 2011", "The Mississippi River high against the Vicksburg riverfront during the 2011 flood."),
    vx("bridge", 13.5, 5, "The Vicksburg bridges over the flooded Mississippi", "The bridges at Vicksburg over a wide, muddy Mississippi River, May 2011."),
    vx("piers", 25.5, 5, "Flood water around the bridge piers", "Brown flood water runs past the piers of the Vicksburg bridge, May 2011."),
    vx("floodgate", 40.5, 5, "A closed flood gate holding back the Mississippi", "A closed flood gate in the Vicksburg floodwall holds back the high river, May 2011."),
    vx("street", 57.5, 5, "A warehouse standing in flood water", "Flood water stands around a warehouse in Vicksburg, May 2011."),
    vx("town", 65.5, 5, "Flood water behind the buildings of Vicksburg", "Flood water spreads behind the streets and buildings of Vicksburg, May 2011."),
    vx("barrier", 85.5, 5, "Timber flood barriers across the tracks", "A timber flood barrier braced across railway tracks in Vicksburg, May 2011."),
    vx("station", 100, 5, "A flooded riverfront building in Vicksburg", "An old brick building stands in the water of the 2011 Mississippi flood at Vicksburg."),
  ],
  // JOB 5: DVIDS 510349, public domain. All dates are AFTER the first damage; response footage only.
  "oroville-dam": [
    ["oro-job5-mist","https://d34w7g4gy10iej.cloudfront.net/video/1702/DOD_104091178/DOD_104091178.mp4","https://www.dvidshub.net/video/510349","2017",6,9,"Mist above the Oroville Dam spillway during the response","Mist and whitewater billow below Oroville Dam on February 15, 2017, during emergency response.","Video by Tech. Sgt. Ty Moore, 146 Airlift Wing, California Air National Guard, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Oroville Dam emergency response, 15 February 2017"}],
    ["oro-job5-gates","https://d34w7g4gy10iej.cloudfront.net/video/1702/DOD_104091178/DOD_104091178.mp4","https://www.dvidshub.net/video/510349","2017",21,9,"Water pours below the Oroville Dam spillway gates during the response","Water pours down the gated Oroville Dam spillway amid spray on February 15, 2017, after the initial damage.","Video by Tech. Sgt. Ty Moore, 146 Airlift Wing, California Air National Guard, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Oroville Dam emergency response, 15 February 2017"}],
    ["oro-job5-chute-close","https://d34w7g4gy10iej.cloudfront.net/video/1702/DOD_104091178/DOD_104091178.mp4","https://www.dvidshub.net/video/510349","2017",174,9,"Whitewater races down the Oroville Dam chute during the response","Whitewater fills the concrete chute at Oroville Dam on February 15, 2017, during emergency repairs.","Video by Tech. Sgt. Ty Moore, 146 Airlift Wing, California Air National Guard, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Oroville Dam emergency response, 15 February 2017"}],
    ["oro-job5-intake","https://d34w7g4gy10iej.cloudfront.net/video/1702/DOD_104091178/DOD_104091178.mp4","https://www.dvidshub.net/video/510349","2017",216,5,"Swirling surface water at Oroville Dam during the response","Water swirls beside a barrier at Oroville Dam on February 15, 2017; the view does not establish a cause of damage.","Video by Tech. Sgt. Ty Moore, 146 Airlift Wing, California Air National Guard, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Oroville Dam emergency response, 15 February 2017"}],
    ["oro-job5-night-chute","https://d34w7g4gy10iej.cloudfront.net/video/1702/DOD_104091178/DOD_104091178.mp4","https://www.dvidshub.net/video/510349","2017",239,10,"Floodlit whitewater at Oroville Dam during emergency repairs","Water rushes down the Oroville Dam spillway under lights at night during the February 15, 2017 response.","Video by Tech. Sgt. Ty Moore, 146 Airlift Wing, California Air National Guard, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Oroville Dam emergency response, 15 February 2017"}],
    ["oro-job5-eddy","https://d34w7g4gy10iej.cloudfront.net/video/1702/DOD_104091178/DOD_104091178.mp4","https://www.dvidshub.net/video/510349","2017",266,8,"Close view of turbulent water at Oroville Dam during the response","A large eddy and foam turn in green water at Oroville Dam on February 15, 2017; not a view beneath the concrete.","Video by Tech. Sgt. Ty Moore, 146 Airlift Wing, California Air National Guard, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Oroville Dam emergency response, 15 February 2017"}],
    ["oro-job5-work-road","https://d34w7g4gy10iej.cloudfront.net/video/1702/DOD_104091178/DOD_104091178.mp4","https://www.dvidshub.net/video/510349","2017",306,6,"Repair equipment on the access road at Oroville Dam","Vehicles and repair equipment stand along the access road at Oroville Dam on February 15, 2017 during emergency repairs.","Video by Tech. Sgt. Ty Moore, 146 Airlift Wing, California Air National Guard, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Oroville Dam emergency response, 15 February 2017"}],
    ["oro-job5-rock-haul","https://d34w7g4gy10iej.cloudfront.net/video/1702/DOD_104091178/DOD_104091178.mp4","https://www.dvidshub.net/video/510349","2017",326,9,"A truck hauling repair rock at Oroville Dam","A dump truck carries large rocks along a repair road at Oroville Dam on February 15, 2017.","Video by Tech. Sgt. Ty Moore, 146 Airlift Wing, California Air National Guard, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Oroville Dam emergency response, 15 February 2017"}],
    ["oro-job5-loaded-truck","https://d34w7g4gy10iej.cloudfront.net/video/1702/DOD_104091178/DOD_104091178.mp4","https://www.dvidshub.net/video/510349","2017",341,8,"A loaded dump truck drives on rock fill at Oroville Dam","A dump truck travels over rock fill at the Oroville Dam emergency repair site on February 15, 2017.","Video by Tech. Sgt. Ty Moore, 146 Airlift Wing, California Air National Guard, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Oroville Dam emergency response, 15 February 2017"}],
    ["oro-job5-night-wide","https://d34w7g4gy10iej.cloudfront.net/video/1702/DOD_104091178/DOD_104091178.mp4","https://www.dvidshub.net/video/510349","2017",382,7,"Illuminated Oroville Dam emergency repair site at dusk","The lit emergency repair site beside the crest of Oroville Dam is seen at dusk on February 15, 2017.","Video by Tech. Sgt. Ty Moore, 146 Airlift Wing, California Air National Guard, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Oroville Dam emergency response, 15 February 2017"}],
    ["oro-job5-night-flow","https://d34w7g4gy10iej.cloudfront.net/video/1702/DOD_104091178/DOD_104091178.mp4","https://www.dvidshub.net/video/510349","2017",481,6,"Floodlit water racing down the Oroville Dam spillway during the response","Floodlit whitewater runs down the Oroville Dam spillway beside the emergency repair works on February 15, 2017.","Video by Tech. Sgt. Ty Moore, 146 Airlift Wing, California Air National Guard, via DVIDS. The appearance of U.S. DoD visual information does not imply endorsement.",{"source":"dvids","licence":"PUBLIC-DOMAIN","category":"Oroville Dam emergency response, 15 February 2017"}],
  ],
});
