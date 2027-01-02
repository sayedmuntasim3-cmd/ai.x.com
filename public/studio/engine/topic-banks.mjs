// @ts-nocheck
// B1 — Topic picture banks: helpers for the "no shot may ever render black or empty" rule,
// and the banks themselves (round 3, part 2).
//
// A bank is harvested BEFORE a film runs (scripts/build-bank.mjs) and stored in R2 under
// banks/<topic>/, with its rights recorded per asset. At film time the picture ladder asks the
// bank first (film-media.mjs `mediaProviders` puts this provider at the front), matching each
// sentence by the names, years and places it says, then by the clip score the rerank pass adds.

import { OFFICIAL_VISIT } from "./place-guard.mjs";
import { bankCaption } from "./bank-captions.mjs";
import { isQuranText, wantsIllustration } from "./owner-library.mjs";
import { TOPIC_CLIPS } from "./topic-clips.mjs";
import { GENERAL_BANK, GENERAL_CLIPS } from "./general-clips.mjs";

export const MIN_PHOTO_WIDTH = 1280;
export const MIN_VIDEO_HEIGHT = 720;
/** Hand-picked footage of the event itself (a seed's `clips`): nobody can film that night again, so its real 480 lines are enough. */
export const MIN_EVENT_VIDEO_HEIGHT = 480;
/** Such a clip is on screen for about five seconds at most: at 1080p its picture is soft. */
export const EVENT_CLIP_SECONDS = 5;
/** A public-domain hand clip may be cut longer, where the scene holds, so that two shots can take two different pieces of it. */
export const HAND_CLIP_SECONDS = 12;
/**
 * Whether an id is one of the moments a person picked and named in a seed's `clips` below. Only the list decides, never a flag a
 * search result could carry. @param {unknown} id a bank asset's id, or a candidate's ("topic-bank:<topic>:<id>")
 */
/** A moment cut from a found video after our eyes looked at it (scripts/bank-moments.mjs): treated as a hand clip is. */
export const MOMENT_PREFIX = "mom-";
export const isHandClip = (id) => { const own = String(id ?? "").split(":").pop() ?? ""; return own.startsWith(MOMENT_PREFIX) || GENERAL_CLIPS.some((c) => c[0] === own) || BANK_TOPICS.some((t) => clipRows(t).some((c) => c[0] === own)); };

/** Not a story, so not among BANK_TOPICS: general moving pictures of kinds of work and places (engine/src/general-clips.mjs). */
export const GENERAL_SEED = Object.freeze({ id: GENERAL_BANK, title: "General engineering footage", aliases: [], general: true, clips: GENERAL_CLIPS });

/** A topic's hand-picked moments: the seed's own `clips` and engine/src/topic-clips.mjs. @param {any} topic @returns {any[][]} */
export const clipRows = (topic) => [...(topic?.clips ?? []), ...(TOPIC_CLIPS[topic?.id] ?? [])].filter((c) => !rightsOpen(c[0]));

/**
 * Pictures whose right of use is not settled: the U.S. Chemical Safety Board's blowout animation and its report drawings. Its site says
 * "All Rights Reserved", the animation's credits name a private studio, and no reuse policy was found (26 Dec 2026). They stay listed and
 * no film or bank takes them; with the agency's written yes, empty this pattern. @param {unknown} id a bank asset's or candidate's id
 */
export const rightsOpen = (id) => /^dwh-(?:clip-)?csb-/.test(String(id ?? "").split(":").pop() ?? "");

// Share-alike joined on 28 Dec (owner's decision after the audit): credited like CC BY, the licence named
// (documentary-media-fetch.mjs classifyLicense allows it unless ZUPONA_SHARE_ALIKE=off).
export const LICENCE_OK = Object.freeze([
  "PD", "PDM-1.0", "CC0-1.0", "CC-BY", "CC-BY-SA",
  "US-GOV-PD", "PUBLIC-DOMAIN", "PEXELS", "PIXABAY",
  // The owner's own picture library (engine/src/owner-library.mjs): his own files and his own AI illustrations.
  "OWNER-LIBRARY",
]);

export function isLicenceOk(licence) {
  if (!licence) return false;
  return LICENCE_OK.includes(String(licence).toUpperCase());
}

export function qualityOk(asset) {
  if (!asset || typeof asset !== "object") return false;
  const w = Number(asset.width);
  const h = Number(asset.height);
  const kind = String(asset.kind || "").toLowerCase();
  if (kind === "footage" || kind === "video") {
    // A hand-picked moment, or a video whose own record names the event (scripts/build-bank.mjs eventVideo), from 480 lines.
    if (!Number.isFinite(h) || h < (isHandClip(asset?.id) || asset?.eventVideo === true ? MIN_EVENT_VIDEO_HEIGHT : MIN_VIDEO_HEIGHT)) return false;
  } else {
    if (!Number.isFinite(w) || w < MIN_PHOTO_WIDTH) {
      // unique historical photos may be marked archive-small
      if (asset.archiveSmall !== true && !(asset.smallDocument === true && w >= 320)) return false;
    }
  }
  if (asset.watermark === true || asset.logo === true) return false;
  return isLicenceOk(asset.licence || asset.license) || isQuotedClip(asset);
}

/** A hand-picked moment marked borrowed (topic-clips.mjs): no free licence, capped by the film's picker. Nothing else may be. @param {any} asset */
const isQuotedClip = (asset) => String(asset?.licence ?? "").toUpperCase() === "QUOTED" && isHandClip(asset?.id);

export function filterBank(assets) {
  if (!Array.isArray(assets)) return [];
  const seen = new Set();
  const out = [];
  for (const a of assets) {
    if (!qualityOk(a)) continue;
    const key = a.fileUrl || a.url || a.file || a.id;
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    out.push(a);
  }
  return out;
}

// The ladder from B1 §0, in order. Each entry is a rung name; callers try rungs in order
// and stop at the first that yields a usable asset.
export const FALLBACK_LADDER = Object.freeze([
  "topic-bank",
  "free-sources",
  "designed-moment",
  "labelled-illustration",
  "related-crop",
  "fallback-card",
]);

export function nextRung(current) {
  const i = FALLBACK_LADDER.indexOf(current);
  if (i < 0 || i + 1 >= FALLBACK_LADDER.length) return null;
  return FALLBACK_LADDER[i + 1];
}

/** @param {any} banks @param {any} topic */
export function bankForTopic(banks, topic) {
  if (!banks || typeof banks !== "object") return [];
  const key = String(topic || "").toLowerCase().trim();
  if (banks[key]) return filterBank(banks[key]);
  // fuzzy: first bank whose key contains the topic
  for (const k of Object.keys(banks)) {
    if (k.includes(key) || key.includes(k)) return filterBank(banks[k]);
  }
  return [];
}

/**
 * Held pictures, in the shape of a seed's `picks`. No build reads this list: DTIC refused automated access to its
 * site, so whether its report copies on the Internet Archive may be used is the owner's decision.
 */
export const HELD_PICKS = Object.freeze([
  ["orc-before-1973", "https://archive.org/download/DTIC_ADA030971/page/n7_w2400.jpg", "https://archive.org/details/DTIC_ADA030971/page/n7#orc-before-1973", "1973", [0.152, 0.165, 0.75, 0.89], "Old River Low Sill before the 1973 flood", "The Old River Low Sill Control Structure in operation from the air, photographed before the 1973 flood."],
  ["orc-south-wing", "https://archive.org/download/DTIC_ADA030971/page/n20_w2400.jpg", "https://archive.org/details/DTIC_ADA030971/page/n20#orc-south-wing", "1973", [0.218, 0.16, 0.782, 0.445], "South wing wall, April 1973", "The south upstream wing wall of the Old River Low Sill, with large vortices behind it, 4-5 April 1973."],
  ["orc-standing-wave", "https://archive.org/download/DTIC_ADA030971/page/n20_w2400.jpg", "https://archive.org/details/DTIC_ADA030971/page/n20#orc-standing-wave", "1973", [0.218, 0.54, 0.782, 0.79], "Standing wave at the south wing wall, April 1973", "A large standing wave along the south upstream wing wall of the Old River Low Sill, 4-5 April 1973."],
  ["orc-north-wing", "https://archive.org/download/DTIC_ADA030971/page/n21_w2400.jpg", "https://archive.org/details/DTIC_ADA030971/page/n21#orc-north-wing", "1973", [0.194, 0.135, 0.756, 0.42], "North wing wall, April 1973", "The north upstream wing wall of the Old River Low Sill during the flood, April 1973."],
  ["orc-dike-work", "https://archive.org/download/DTIC_ADA030971/page/n27_w2400.jpg", "https://archive.org/details/DTIC_ADA030971/page/n27#orc-dike-work", "1973", [0.258, 0.14, 0.8, 0.418], "Building the protective dike, April 1973", "Construction of a protective dike beside the stub of the fallen wing wall at the Old River Low Sill, April 1973."],
  ["orc-wall-stub", "https://archive.org/download/DTIC_ADA030971/page/n27_w2400.jpg", "https://archive.org/details/DTIC_ADA030971/page/n27#orc-wall-stub", "1973", [0.258, 0.48, 0.8, 0.762], "Stub of the collapsed wing wall, April 1973", "What was left of the collapsed wing wall of the Old River Low Sill, 19 April 1973."],
  ["orc-boil", "https://archive.org/download/DTIC_ADA030971/page/n30_w2400.jpg", "https://archive.org/details/DTIC_ADA030971/page/n30#orc-boil", "1973", [0.21, 0.522, 0.805, 0.805], "Boil in front of the Low Sill, April 1973", "A boil in the water in front of gate bay 10 of the Old River Low Sill, 19 April 1973."],
  ["orc-scour-survey", "https://archive.org/download/DTIC_ADA030971/page/n32_w2400.jpg", "https://archive.org/details/DTIC_ADA030971/page/n32#orc-scour-survey", "1973", [0.22, 0.508, 0.808, 0.804], "Surveying the scour hole, May 1973", "Surveying the scour hole at the Old River Low Sill from the gantry crane, 5 May 1973."],
  ["orc-lowsill", "https://archive.org/download/DTIC_ADA072466/page/n10_w2400.jpg", "https://archive.org/details/DTIC_ADA072466/page/n10#orc-lowsill", "1978", [0.33, 0.41, 0.866, 0.684], "Old River Low Sill Structure", "The Old River Low Sill Structure seen across the water."],
  ["orc-rock-dike", "https://archive.org/download/DTIC_ADA072466/page/n11_w2400.jpg", "https://archive.org/details/DTIC_ADA072466/page/n11#orc-rock-dike", "1978", [0.244, 0.53, 0.78, 0.805], "Rock dike and the collapsed wing wall", "The rock dike and the remainder of the collapsed wing wall at the Old River Low Sill after 1973."],
]);

/** @param {any} bank @param {any} usedIds */
export function pickFromBank(bank, usedIds = new Set()) {
  if (!Array.isArray(bank) || !bank.length) return null;
  for (const a of bank) {
    const id = a.id || a.fileUrl || a.url;
    if (id && usedIds.has(id)) continue;
    return a;
  }
  return bank[0] || null;
}

// ---------------------------------------------------------------------------------------------------
// The topics. Harvest terms are what the builder sends to each source; they are the subject first,
// never a mood, so an archive answers with the event and not with whatever the words name.
// ---------------------------------------------------------------------------------------------------

// `draws`: what kind of thing the topic is, for the mechanism drawings (render/design-fill.mjs drawingSubject); "" = no family of
// drawings belongs to it (a spacecraft, a reactor, a walkway).
export const BANK_TOPICS = Object.freeze([
  {
    id: "deepwater-horizon",
    draws: "oil well",
    title: "Deepwater Horizon",
    aliases: ["deepwater horizon", "bp oil spill", "gulf oil spill", "macondo", "transocean", "gulf of mexico oil spill"],
    year: "2010",
    place: "Gulf of Mexico",
    things: ["oil rig", "semi-submersible", "blowout preventer", "containment dome", "oil slick", "burning platform", "coast guard"],
    commonsCategories: ["Category:Deepwater Horizon oil spill", "Category:Deepwater Horizon oil spill response", "Category:Satellite pictures of the Deepwater Horizon oil spill"],
    commonsQueries: ["Deepwater Horizon", "Deepwater Horizon oil spill", "Macondo well", "BP oil spill Gulf of Mexico", "oil containment boom Gulf of Mexico", "Discoverer Enterprise", "Q4000", "Deepwater Horizon fire", "Gulf of Mexico oil slick", "Deepwater Horizon response", "controlled burn oil spill", "oil spill cleanup beach Louisiana", "offshore oil platform Gulf of Mexico", "Mississippi Delta oil spill", "United States Coast Guard oil spill"],
    nasaQueries: ["Deepwater Horizon", "Gulf of Mexico oil slick", "oil spill", "Mississippi Delta", "Gulf of Mexico"],
    locQueries: ["Deepwater Horizon oil spill", "Gulf of Mexico oil rig"],
    footageQueries: ["offshore oil platform", "oil rig at sea", "ocean aerial", "coast guard ship", "oil spill boom"],
    // Hand-picks of 2 Jan found these missing: hearings, the memorial, families' tributes; and the work of a rig, never this one.
    extraQueries: ["Deepwater Horizon hearing", "Deepwater Horizon joint investigation testimony", "Deepwater Horizon memorial", "Deepwater Horizon families tribute"],
    generalQueries: ["offshore drilling rig drill floor", "drill floor roughnecks", "drilling rig control room console", "mud pumps drilling rig", "offshore oil platform crew", "offshore platform at night", "drilling rig Gulf of Mexico inspection", "Coast Guard helicopter offshore platform", "Coast Guard rescue boat at sea"],
    // Bank run 51406435463 (23 Dec): of 400 files, cooking oil, spacecraft, old poems and 64 deep sea animals. The record itself must name the spill.
    mustSay: ["deepwater horizon", "bp oil spill", "bp spill", "gulf oil spill", "gulf coast oil spill", "macondo", "mc252", "mc 252", "mississippi canyon 252", "discoverer enterprise", "transocean", "gulf of mexico oil", "oil spill in the gulf of mexico"],
    // The file 15010938489 is titled as the rig on fire; it shows oil burnt on open water. The two 100421-G files repeat a pick below.
    // The second bank held 55 portraits of one official and a street parade.
    refuse: ["mesophotic and deep benthic", "children enjoy visit to stennis", "15010938489", "100421-g-0000l-003", "100421-g-xxxxl", "mermaid parade", "office of the administrator (lisa p. jackson)"],
    // The first bank held no picture of the burning rig. Each looked at before it was added; Wikimedia Commons, U.S. government work, public domain.
    // Moving footage of the event itself, each moment looked at frame by frame (24 Dec 2026). U.S. Coast Guard, each page says PUBLIC DOMAIN.
    // [id, file, page, year, starts at second, seconds, title, caption, credit]. In the hoist the moment ends before a face comes near.
    clips: [
      ["dwh-clip-hoist", "https://d34w7g4gy10iej.cloudfront.net/video/1312/DOD_101056308/DOD_101056308.mp4", "https://www.dvidshub.net/video/315069", "2010", 8, 12, "Coast Guard hoists a survivor from a ship near the burning Deepwater Horizon", "A Coast Guard rescue helicopter hoists a survivor from a support vessel at night after the Deepwater Horizon explosion, April 2010.", "Courtesy video, U.S. Coast Guard Heartland, via DVIDS"],
      ["dwh-clip-night-boats", "https://d34w7g4gy10iej.cloudfront.net/video/1312/DOD_101056309/DOD_101056309.mp4", "https://www.dvidshub.net/video/315070", "2010", 10, 12, "Deepwater Horizon burning at night, boats spraying water", "The Deepwater Horizon rig on fire at night, boats spraying water on the flames, filmed from a Coast Guard helicopter searching for survivors, April 2010.", "Courtesy video, U.S. Coast Guard Heartland, via DVIDS"],
      ["dwh-clip-night-close", "https://d34w7g4gy10iej.cloudfront.net/video/1312/DOD_101056313/DOD_101056313.mp4", "https://www.dvidshub.net/video/315074", "2010", 18, 12, "Flames over the Deepwater Horizon at night, close view", "Flames rise from the Deepwater Horizon drilling rig at night, seen close from a Coast Guard helicopter, April 2010.", "Courtesy video, U.S. Coast Guard Heartland, via DVIDS"],
      ["dwh-clip-day-air", "https://d34w7g4gy10iej.cloudfront.net/video/1312/DOD_101056312/DOD_101056312.mp4", "https://www.dvidshub.net/video/315073", "2010", 11, 10.1, "Deepwater Horizon burning by day, seen from the air", "Smoke rises from the burning Deepwater Horizon rig by day with boats around it, seen from a Coast Guard helicopter, 21 April 2010.", "Courtesy video, U.S. Coast Guard Heartland, via DVIDS"],
      ["dwh-clip-day-close", "https://d34w7g4gy10iej.cloudfront.net/video/1312/DOD_101056312/DOD_101056312.mp4", "https://www.dvidshub.net/video/315073", "2010", 28, 10.1, "Fire boats spray the burning Deepwater Horizon, close view", "Fireboats pour water on the burning Deepwater Horizon rig, flames and black smoke above it, 21 April 2010.", "Courtesy video, U.S. Coast Guard Heartland, via DVIDS"],
      ["dwh-clip-day-smoke", "https://d34w7g4gy10iej.cloudfront.net/video/1312/DOD_101056312/DOD_101056312.mp4", "https://www.dvidshub.net/video/315073", "2010", 41, 12, "Black smoke hides the burning Deepwater Horizon rig", "Thick black smoke hides the Deepwater Horizon rig while a boat sprays water, 21 April 2010.", "Courtesy video, U.S. Coast Guard Heartland, via DVIDS"],
      ["dwh-clip-day-column", "https://d34w7g4gy10iej.cloudfront.net/video/1312/DOD_101056312/DOD_101056312.mp4", "https://www.dvidshub.net/video/315073", "2010", 69, 8.7, "Smoke column over the Deepwater Horizon, a ship passing", "A column of black smoke stands over the Deepwater Horizon rig as a supply ship passes, 21 April 2010.", "Courtesy video, U.S. Coast Guard Heartland, via DVIDS"],
      ["dwh-clip-day-flames", "https://d34w7g4gy10iej.cloudfront.net/video/1312/DOD_101056312/DOD_101056312.mp4", "https://www.dvidshub.net/video/315073", "2010", 78, 12, "Flames inside the smoke of the Deepwater Horizon fire", "Flames show through the smoke of the Deepwater Horizon rig as the fire goes on, 21 April 2010.", "Courtesy video, U.S. Coast Guard Heartland, via DVIDS"],
    ],
    // At most so many pictures of one kind of after-the-fact work (25 Dec: about 42 of 48 looked at showed the clean-up).
    // [words in the title or caption, most]. Hand-picked pictures always stay.
    crowds: [
      ["\\bboom\\b|beach|tar ?ball|clean.?up|decontamin|shoreline", 30],
      ["\\bbirds?\\b|pelican|turtle|wildlife|dolphin", 12],
      ["air (quality|sampl|monitor)|water (test|sampl)|sediment", 6],
      ["town hall|briefing|press conference|\\bvisits?\\b", 8],
    ],
    // The investigation's own drawings (U.S. Chemical Safety Board, a federal agency), one region of a page each, looked at one by one (25 Dec):
    // most lines of this film speak of a part of the well or the blowout preventer that no camera saw. [id, pdf, page, [x, y, w, h] of the page, title, caption]
    figures: [
      ["dwh-csb-bop", "https://csb.gov/assets/1/6/Vol_1_Final.pdf", 29, [0.2, 0.148, 0.62, 0.632], "The Deepwater Horizon blowout preventer", "CSB drawing of the blowout preventer, the five-story stack of valves on the sea floor, with its blind shear ram, pipe rams and control pods.", ["blowout preventer", "last line of defense", "five-story machine"]],
      ["dwh-csb-riser", "https://www.csb.gov/assets/1/7/vol_2_final_version.pdf", 18, [0.08, 0.066, 0.86, 0.754], "Rig, riser and blowout preventer", "CSB drawing of the floating rig joined by a long riser to the blowout preventer on the sea floor, a mile of water below.", ["riser", "mile deep", "mile under"]],
      ["dwh-csb-mud", "https://csb.gov/assets/1/6/Vol_1_Final.pdf", 20, [0.17, 0.07, 0.68, 0.73], "Drilling mud goes down the pipe and back up", "CSB drawing of drilling mud pumped down the drill pipe, through the drill bit and back up to the rig; the weight of the mud column holds back the oil and gas.", ["column of mud", "drilling mud", "mud is heavy"]],
      ["dwh-csb-cement", "https://csb.gov/assets/1/6/Vol_1_Final.pdf", 24, [0.27, 0.07, 0.46, 0.5], "Cementing the casing at the bottom of the well", "CSB drawing of the cement job: cement slurry pumped down the casing and up around it to seal the well.", ["cement job", "cement"]],
      ["dwh-csb-abandon", "https://csb.gov/assets/1/6/Vol_1_Final.pdf", 26, [0.33, 0.155, 0.34, 0.52], "Replacing mud with seawater to leave the well", "CSB drawing of temporary abandonment: the heavy mud taken out and replaced with seawater above a cement plug.", ["temporary abandonment", "seawater"]],
      ["dwh-csb-map", "https://csb.gov/assets/1/6/Vol_1_Final.pdf", 12, [0.11, 0.205, 0.79, 0.28], "Where the Macondo well is", "CSB map of the Gulf of Mexico with the Macondo well, Mississippi Canyon Block 252, off the coast of Louisiana.", ["macondo well", "miles off"]],
      ["dwh-csb-annular", "https://www.csb.gov/assets/1/7/vol_2_final_version.pdf", 19, [0.11, 0.13, 0.2, 0.49], "The annular preventer closes around the pipe", "CSB drawing of an annular preventer, a rubber ring that squeezes shut around the drill pipe or an open hole.", ["annular"]],
      ["dwh-csb-ram", "https://www.csb.gov/assets/1/7/vol_2_final_version.pdf", 20, [0.3, 0.232, 0.4, 0.29], "Pipe rams close around the drill pipe", "CSB drawing of a pipe ram, open and closed, sealing the space around the drill pipe.", ["pipe ram", "pipe rams"]],
      ["dwh-csb-panel", "https://www.csb.gov/assets/1/7/vol_2_final_version.pdf", 24, [0.1, 0.09, 0.82, 0.64], "The button, the cables and the control pods", "CSB drawing: a pushbutton on a control panel on the rig sends an electronic signal down the cable to the blue and yellow control pods.", ["button", "control pod", "control pods", "cables"]],
      ["dwh-csb-battery", "https://www.csb.gov/assets/1/7/vol_2_final_version.pdf", 26, [0.29, 0.2, 0.42, 0.575], "Batteries and solenoid valve inside a control pod", "CSB drawing of the batteries, computers and solenoid valve inside a control pod of the blowout preventer.", ["battery", "batteries", "solenoid"]],
      ["dwh-csb-timeline", "https://www.csb.gov/assets/1/7/vol_2_final_version.pdf", 29, [0.11, 0.065, 0.78, 0.335], "The night of April 20: gas rising to the rig", "CSB chart of oil and gas rising up the well after the negative pressure test, from the first flow to the explosion at 9:49.", ["gas alarms", "half past nine"]],
      ["dwh-csb-wires", "https://www.csb.gov/assets/1/7/vol_2_final_version.pdf", 37, [0.13, 0.42, 0.75, 0.21], "A miswired solenoid valve", "CSB photograph and drawing of the miswired solenoid valve from a control pod: a critical valve wired wrong.", ["miswired", "miswiring"]],
      ["dwh-csb-shear", "https://www.csb.gov/assets/1/7/vol_2_final_version.pdf", 43, [0.2, 0.115, 0.62, 0.45], "The blind shear ram and the off-center drill pipe", "CSB drawing of the blind shear ram blades: they cut a centered drill pipe and seal the well, but miss a buckled pipe.", ["shear ram", "shear rams", "blades"]],
      ["dwh-csb-buckle", "https://www.csb.gov/assets/1/7/vol_2_final_version.pdf", 45, [0.11, 0.065, 0.8, 0.45], "How pressure bent the drill pipe", "CSB drawing of pipe buckling: a large difference between the pressure inside and outside bends the drill pipe.", ["bent", "buckled", "buckling", "differences in pressure"]],
      ["dwh-jit-shoe", "https://www.bsee.gov/sites/bsee.gov/files/reports/safety/dwhfinal.pdf", 41, [0.12, 0.105, 0.73, 0.56], "The bottom of the Macondo well", "Joint investigation drawing of the bottom of the Macondo well: the shoe track, the float collar and the oil and gas sands.", ["shoe track", "float collar", "bottom of the well"], "BOEMRE and U.S. Coast Guard joint"],
      ["dwh-jit-flow-seal", "https://www.bsee.gov/sites/bsee.gov/files/reports/safety/dwhfinal.pdf", 66, [0.32, 0.5, 0.36, 0.31], "Gas rising outside the casing", "Joint investigation drawing of one possible path: gas flowing up outside the casing and through the seal at the wellhead.", ["outside of the pipe", "outside the casing", "annulus"], "BOEMRE and U.S. Coast Guard joint"],
      ["dwh-jit-flow-shoe", "https://www.bsee.gov/sites/bsee.gov/files/reports/safety/dwhfinal.pdf", 71, [0.32, 0.41, 0.36, 0.303], "Gas rising up inside the casing", "Joint investigation drawing of the path the panel found likely: gas entering at the bottom and rising up inside the casing.", ["inside the casing", "up the casing", "up the well", "hydrocarbons"], "BOEMRE and U.S. Coast Guard joint"],
    ],
    picks: [
      // Quiet pictures without a person in view, each looked at (25 Dec): a line that names somebody may not show strangers
      // (engine/src/named-people.mjs), and the bank had four such pictures. Titles say what is seen, so that the rule reads them.
      ["dwh-quiet-boats-sea", "https://upload.wikimedia.org/wikipedia/commons/f/fd/Deepwater_Horizon_explosion_oil_spill_Gulf_of_Mexico.jpg", "https://commons.wikimedia.org/wiki/File:Deepwater_Horizon_explosion_oil_spill_Gulf_of_Mexico.jpg", "2010", null, "Boats on the sea where the rig sank", "Small boats on open water where the Deepwater Horizon drilling rig sank, April 2010.", "U.S. Coast Guard"],
      ["dwh-quiet-tanker", "https://upload.wikimedia.org/wikipedia/commons/6/62/A-whale-tanker.jpg", "https://commons.wikimedia.org/wiki/File:A-whale-tanker.jpg", "2010", null, "A large tanker on the open sea", "The tanker A Whale on open water in the Gulf of Mexico during a test, July 2010.", "Coast Guard photo by Petty Officer 1st Class Matthew Belson"],
      ["dwh-quiet-platforms-horizon", "https://upload.wikimedia.org/wikipedia/commons/1/19/August_7,_Nature_and_Industry_in_the_Gulf_(4900856779).jpg", "https://commons.wikimedia.org/wiki/File:August_7,_Nature_and_Industry_in_the_Gulf_(4900856779).jpg", "2010", null, "A row of platform rigs on the horizon", "Oil platforms stand on the horizon off the Louisiana coast while pelicans fly over, August 2010.", "U.S. EPA"],
      ["dwh-quiet-dock-boats", "https://upload.wikimedia.org/wikipedia/commons/8/8e/August_6,_Shrimp_boats,_outfitted_with_oil_boom,_line_the_docks_near_Leeville,_La_(4900851089).jpg", "https://commons.wikimedia.org/wiki/File:August_6,_Shrimp_boats,_outfitted_with_oil_boom,_line_the_docks_near_Leeville,_La_(4900851089).jpg", "2010", null, "Shrimp boats tied along a dock", "Shrimp boats tied along a dock near Leeville, Louisiana, August 2010.", "U.S. EPA"],
      ["dwh-quiet-instruments", "https://upload.wikimedia.org/wikipedia/commons/d/d1/August_7,_Air_sampling_station,_near_Port_Fourchon,_La_(4900849153).jpg", "https://commons.wikimedia.org/wiki/File:August_7,_Air_sampling_station,_near_Port_Fourchon,_La_(4900849153).jpg", "2010", null, "Instruments standing by the water", "Monitoring instruments by the water near Port Fourchon, Louisiana, August 2010.", "U.S. EPA"],
      ["dwh-quiet-boat-brown-water", "https://upload.wikimedia.org/wikipedia/commons/7/79/A_day%27s_catch._(4605869275).jpg", "https://commons.wikimedia.org/wiki/File:A_day%27s_catch._(4605869275).jpg", "2010", null, "A shrimp boat out on the water", "A shrimp boat out on the water off Louisiana, May 2010.", "U.S. EPA"],
      ["dwh-quiet-boat-rigging", "https://upload.wikimedia.org/wikipedia/commons/3/34/A_lot_at_stake._(4605869393).jpg", "https://commons.wikimedia.org/wiki/File:A_lot_at_stake._(4605869393).jpg", "2010", null, "The rigging of a moored fishing boat", "The rigging and nets of a moored fishing boat in Louisiana, May 2010.", "U.S. EPA"],
      ["dwh-quiet-c130", "https://upload.wikimedia.org/wikipedia/commons/5/53/100505-F-0848C-185_(4587327376).jpg", "https://commons.wikimedia.org/wiki/File:100505-F-0848C-185_(4587327376).jpg", "2010", null, "A C-130 sprays over the sea", "A U.S. Air Force C-130 sprays dispersant over the Gulf of Mexico, 5 May 2010.", "U.S. Department of Defense Current Photos"],
      ["dwh-quiet-vessels-lines", "https://upload.wikimedia.org/wikipedia/commons/1/1c/Defense.gov_photo_essay_100428-G-5682D-001.jpg", "https://commons.wikimedia.org/wiki/File:Defense.gov_photo_essay_100428-G-5682D-001.jpg", "2010", null, "Vessels on the sea near Venice, Louisiana", "Vessels on the sea near Venice, Louisiana, 28 April 2010.", "Petty Officer 2nd Class Prentice Danner"],
      ["dwh-quiet-fleet-drillship", "https://upload.wikimedia.org/wikipedia/commons/4/44/Discoverer-inspiraton-fleet.jpg", "https://commons.wikimedia.org/wiki/File:Discoverer-inspiraton-fleet.jpg", "2010", null, "Drill ships and rigs at the well site", "Transocean's drill ship Discoverer Inspiration with other ships and rigs at the well site in the Gulf of Mexico, 2010.", "U.S. Coast Guard photo by Petty Officer 1st Class Jonathan Caruk"],
      ["dwh-quiet-drillship", "https://upload.wikimedia.org/wikipedia/commons/7/73/Discoverer-clear-leader.jpg", "https://commons.wikimedia.org/wiki/File:Discoverer-clear-leader.jpg", "2010", null, "A drill ship at the well site", "Transocean's drill ship Discoverer Clear Leader at the well site in the Gulf of Mexico, 2010.", "U.S. Coast Guard photo by Petty Officer 1st Class Tiffany Carvalho."],
      ["dwh-quiet-sheen-coast", "https://upload.wikimedia.org/wikipedia/commons/2/21/Defense.gov_photo_essay_100506-N-6436W-023.jpg", "https://commons.wikimedia.org/wiki/File:Defense.gov_photo_essay_100506-N-6436W-023.jpg", "2010", null, "The sea off Mobile, seen from the air", "Oil on the water as it nears the coast of Mobile, Alabama, 6 May 2010.", "Petty Officer 1st Class Michael B. Watkins"],
      ["dwh-quiet-flare-dusk", "https://upload.wikimedia.org/wikipedia/commons/9/9f/Flickr_-_DVIDSHUB_-_Deepwater_Horizon_Flaring_Operation.jpg", "https://commons.wikimedia.org/wiki/File:Flickr_-_DVIDSHUB_-_Deepwater_Horizon_Flaring_Operation.jpg", "2010", null, "A gas flare over the water at dusk", "Gas from the damaged well burns from the drill ship Discoverer Enterprise, 16 May 2010.", "DVIDSHUB"],
      ["dwh-quiet-site-ships", "https://upload.wikimedia.org/wikipedia/commons/f/f2/Drilling_and_recovery_at_impact_site_(5015344582).jpg", "https://commons.wikimedia.org/wiki/File:Drilling_and_recovery_at_impact_site_(5015344582).jpg", "2010", null, "Ships on the sea at the well site", "Ships at the well site in the Gulf of Mexico, 2010, seen from a Coast Guard aircraft on 27 May.", "U.S. Fish and Wildlife Service Southeast Region"],
      ["dwh-quiet-flare-sunset", "https://upload.wikimedia.org/wikipedia/commons/7/78/Flickr_-_DVIDSHUB_-_Deepwater_Horizon_Flaring_Operation_(1).jpg", "https://commons.wikimedia.org/wiki/File:Flickr_-_DVIDSHUB_-_Deepwater_Horizon_Flaring_Operation_(1).jpg", "2010", null, "A flare against the sunset sky", "A gas flare burns from the drill ship Discoverer Enterprise against the evening sky, 16 May 2010.", "DVIDSHUB"],
      ["dwh-quiet-ship-air", "https://upload.wikimedia.org/wikipedia/commons/8/8c/Flight_8_026_(4592740368).jpg", "https://commons.wikimedia.org/wiki/File:Flight_8_026_(4592740368).jpg", "2010", null, "A ship on the grey sea, seen from above", "A ship on the water near the well site in the Gulf of Mexico, 2010, seen from the air.", "U.S. EPA"],
      ["dwh-quiet-ships-scattered", "https://upload.wikimedia.org/wikipedia/commons/5/5c/Flight_11_071_(4592739612).jpg", "https://commons.wikimedia.org/wiki/File:Flight_11_071_(4592739612).jpg", "2010", null, "Ships scattered across the sea, from the air", "Ships on the water near the well site in the Gulf of Mexico, 2010, seen from the air.", "U.S. EPA"],
      ["dwh-quiet-waves-air", "https://upload.wikimedia.org/wikipedia/commons/6/65/Flight_7_012_(4592119631).jpg", "https://commons.wikimedia.org/wiki/File:Flight_7_012_(4592119631).jpg", "2010", null, "Waves on the sea, seen from the air", "Waves and streaks on the sea in the Gulf of Mexico, 2010, seen from the air.", "U.S. EPA"],
      ["dwh-quiet-rig-air", "https://upload.wikimedia.org/wikipedia/commons/9/9e/Flight_11_063_(4592119755).jpg", "https://commons.wikimedia.org/wiki/File:Flight_11_063_(4592119755).jpg", "2010", null, "A rig and two ships seen from high above", "A drilling rig and two ships on the water in the Gulf of Mexico, 2010, seen from the air.", "U.S. EPA"],
      ["dwh-quiet-aircraft-over", "https://upload.wikimedia.org/wikipedia/commons/e/e1/Flight_11_073_(4592120077).jpg", "https://commons.wikimedia.org/wiki/File:Flight_11_073_(4592120077).jpg", "2010", null, "An aircraft low over the sea", "An aircraft flies low over the water in the Gulf of Mexico, 2010.", "U.S. EPA"],
      ["dwh-quiet-lone-ship", "https://upload.wikimedia.org/wikipedia/commons/3/39/Flight_8_089_(4592120753).jpg", "https://commons.wikimedia.org/wiki/File:Flight_8_089_(4592120753).jpg", "2010", null, "A lone vessel on the open sea", "A vessel alone on the water in the Gulf of Mexico, 2010, seen from the air.", "U.S. EPA"],
      ["dwh-quiet-two-ships", "https://upload.wikimedia.org/wikipedia/commons/f/f4/Gulf_of_Mexico_Oil_Spill_(82)_(4592120335).jpg", "https://commons.wikimedia.org/wiki/File:Gulf_of_Mexico_Oil_Spill_(82)_(4592120335).jpg", "2010", null, "Two ships on deep blue water", "Two offshore ships on the water in the Gulf of Mexico, 2010, seen from the air.", "U.S. EPA"],
      ["dwh-quiet-rig-above", "https://upload.wikimedia.org/wikipedia/commons/0/02/Flight_8_141_(4592739210).jpg", "https://commons.wikimedia.org/wiki/File:Flight_8_141_(4592739210).jpg", "2010", null, "A drilling rig seen from above", "A drilling rig at the well site in the Gulf of Mexico, 2010, its deck and derrick seen from the air.", "U.S. EPA"],
      ["dwh-quiet-calm-water", "https://upload.wikimedia.org/wikipedia/commons/c/ca/Spilled_oil_from_Deepwater_Horizon_2010-04-22_2.jpg", "https://commons.wikimedia.org/wiki/File:Spilled_oil_from_Deepwater_Horizon_2010-04-22_2.jpg", "2010", null, "Calm water over the sunken rig", "The sea after the Deepwater Horizon drilling rig sank, April 2010.", "US Coast Guard"],
      ["dwh-quiet-suits", "https://upload.wikimedia.org/wikipedia/commons/d/d5/PPE_at_Theodore_AL_Bird_Rehab_Facility_(4910742228).jpg", "https://commons.wikimedia.org/wiki/File:PPE_at_Theodore_AL_Bird_Rehab_Facility_(4910742228).jpg", "2010", null, "Protective suits hanging in an empty room", "Protective suits hang on a wall in Theodore, Alabama, 2010.", "USFWS/Southeast"],
      ["dwh-quiet-cutter-oak", "https://upload.wikimedia.org/wikipedia/commons/2/2b/US_Navy_100504-N-6268N-084_he_U.S._Coast_Guard_seagoing_buoy_tender_USCGC_Oak_(WLB_211)_gets_underway_from_Naval_Air_Station_Pensacola_to_support_cleanup_efforts_from_the_Deepwater_Horizon_oil_spill.jpg", "https://commons.wikimedia.org/wiki/File:US_Navy_100504-N-6268N-084_he_U.S._Coast_Guard_seagoing_buoy_tender_USCGC_Oak_(WLB_211)_gets_underway_from_Naval_Air_Station_Pensacola_to_support_cleanup_efforts_from_the_Deepwater_Horizon_oil_spill.jpg", "2010", null, "The Coast Guard cutter Oak under way", "The U.S. Coast Guard buoy tender Oak leaves Pensacola, 4 May 2010.", "U.S. Navy photo by Patrick Nichols"],
      ["dwh-quiet-two-cutters", "https://upload.wikimedia.org/wikipedia/commons/5/58/US_Navy_100504-N-6268N-093_The_U.S._Coast_Guard_seagoing_buoy_tender_USCGC_Oak_(WLB_211)_gets_underway_as_the_seagoing_buoy_tender_USCGC_Cypress_(WLB_210)_stands-by_to_deploy_from_Naval_Air_Station_Pensacola.jpg", "https://commons.wikimedia.org/wiki/File:US_Navy_100504-N-6268N-093_The_U.S._Coast_Guard_seagoing_buoy_tender_USCGC_Oak_(WLB_211)_gets_underway_as_the_seagoing_buoy_tender_USCGC_Cypress_(WLB_210)_stands-by_to_deploy_from_Naval_Air_Station_Pensacola.jpg", "2010", null, "Two Coast Guard ships at Pensacola", "The U.S. Coast Guard buoy tenders Oak and Cypress at Pensacola, 4 May 2010.", "U.S. Navy photo by Patrick Nichols"],
      ["dwh-quiet-dusk-water", "https://upload.wikimedia.org/wikipedia/commons/c/c6/Working_into_the_night._(4606484134).jpg", "https://commons.wikimedia.org/wiki/File:Working_into_the_night._(4606484134).jpg", "2010", null, "Dusk over the water in Louisiana", "Evening sky over the water in coastal Louisiana, May 2010.", "U.S. EPA"],
      ["dwh-quiet-helicopter-sky", "https://upload.wikimedia.org/wikipedia/commons/1/1a/USFWS_Contracted_Helicopter_(4902083066).jpg", "https://commons.wikimedia.org/wiki/File:USFWS_Contracted_Helicopter_(4902083066).jpg", "2010", null, "A helicopter in a grey sky", "A helicopter flies over the Gulf coast, July 2010.", "USFWS/Southeast"],
      ["dwh-quiet-chamber-night", "https://upload.wikimedia.org/wikipedia/commons/3/3e/Top-hat-horizon.jpg", "https://commons.wikimedia.org/wiki/File:Top-hat-horizon.jpg", "2010", null, "A steel chamber lowered into the sea at night", "The top hat containment chamber is lowered into the Gulf of Mexico, May 2010.", "U.S. Coast Guard photo by Petty Officer 3rd Class Patrick Kelley."],
      ["dwh-fire-boats", "https://upload.wikimedia.org/wikipedia/commons/9/9d/Deepwater_Horizon_offshore_drilling_unit_on_fire_2010.jpg", "https://commons.wikimedia.org/wiki/File:Deepwater_Horizon_offshore_drilling_unit_on_fire_2010.jpg", "2010", null, "Deepwater Horizon on fire, supply vessels around it", "Supply vessels spray water on the burning oil rig Deepwater Horizon in the Gulf of Mexico, 21 April 2010.", "U.S. Coast Guard"],
      ["dwh-fire-close", "https://upload.wikimedia.org/wikipedia/commons/8/82/Deepwater_Horizon_offshore_drilling_unit_on_fire.jpg", "https://commons.wikimedia.org/wiki/File:Deepwater_Horizon_offshore_drilling_unit_on_fire.jpg", "2010", null, "Fire boats battle the burning Deepwater Horizon", "Fire boats battle the flames above the oil rig Deepwater Horizon while the Coast Guard searches for survivors, 21 April 2010.", "U.S. Coast Guard"],
      ["dwh-fire-far", "https://upload.wikimedia.org/wikipedia/commons/6/67/Deepwater_Horizon_fire_2010-04-21.jpg", "https://commons.wikimedia.org/wiki/File:Deepwater_Horizon_fire_2010-04-21.jpg", "2010", null, "Smoke over the burning Deepwater Horizon", "A column of smoke rises over the burning oil rig Deepwater Horizon, seen from a Coast Guard helicopter, 21 April 2010.", "U.S. Coast Guard"],
      ["dwh-medevac", "https://upload.wikimedia.org/wikipedia/commons/d/d9/US_Coast_Guard_HH-60_medevac_Deepwater_Horizon_rig.jpg", "https://commons.wikimedia.org/wiki/File:US_Coast_Guard_HH-60_medevac_Deepwater_Horizon_rig.jpg", "2010", null, "Medics run to the rescue helicopter with Deepwater Horizon survivors", "Emergency medical technicians rush a gurney to a rescue helicopter bringing survivors of the Deepwater Horizon to New Orleans, April 2010.", "U.S. Coast Guard, Tom Atkeson"],
      ["dwh-top-kill", "https://upload.wikimedia.org/wikipedia/commons/c/c3/Q4000-Discoverer-Enterprise.jpg", "https://commons.wikimedia.org/wiki/File:Q4000-Discoverer-Enterprise.jpg", "2010", null, "Q4000 over the damaged blowout preventer", "The Q4000 holds position over the damaged Deepwater Horizon blowout preventer during the failed top kill, near the drillship Discoverer Enterprise, May 2010.", "U.S. Coast Guard, Patrick Kelley"],
      ["dwh-relief-rig", "https://upload.wikimedia.org/wikipedia/commons/8/8b/Development-driller-3.jpg", "https://commons.wikimedia.org/wiki/File:Development-driller-3.jpg", "2010", null, "Relief well rig at the Deepwater Horizon site", "The rig Development Driller III, ready to drill a relief well at the Deepwater Horizon site, 18 May 2010.", "U.S. Coast Guard, Patrick Kelley"],
      // US Coast Guard photographs on DVIDS, each page PUBLIC DOMAIN, each looked at (25 Dec): the preventer raised, the relief well
      // rigs and the hearing. A ninth field is the words a line must say before the picture may stand under it.
      // 1098142, 1098145 and 1098147 arrive on their side from DVIDS (no camera mark); "#turn=270" stands them up (2 Jan 2027).
      ["dwh-cg-1098142", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1098142/2000w_q95.jpg#turn=270", "https://www.dvidshub.net/image/1098142", "2010", [0, 0, 1, 1], "The blowout preventer raised from the sea floor", "The damaged Deepwater Horizon blowout preventer comes out of the sea beside the Q4000, 4 September 2010.", "U.S. Coast Guard", ["blowout preventer", "raised from the sea floor", "blind shear ram", "five-story machine"]],
      ["dwh-cg-1098143", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1098143/2000w_q95.jpg", "https://www.dvidshub.net/image/1098143", "2010", [0, 0, 1, 1], "The blowout preventer leaving the water", "The damaged Deepwater Horizon blowout preventer is lifted out of the Gulf by the Q4000, 4 September 2010.", "U.S. Coast Guard", ["blowout preventer", "raised from the sea floor", "blind shear ram", "five-story machine"]],
      ["dwh-cg-1098145", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1098145/2000w_q95.jpg#turn=270", "https://www.dvidshub.net/image/1098145", "2010", [0, 0, 1, 1], "The damaged blowout preventer from above", "The damaged Deepwater Horizon blowout preventer and its cap, on board the Q4000, 4 September 2010.", "U.S. Coast Guard", ["blowout preventer", "raised from the sea floor", "blind shear ram", "five-story machine"]],
      ["dwh-cg-1098147", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1098147/2000w_q95.jpg#turn=270", "https://www.dvidshub.net/image/1098147", "2010", [0, 0, 1, 1], "The blowout preventer laid on the deck", "The recovered Deepwater Horizon blowout preventer lies on the deck of the Q4000 at night, 4 September 2010.", "U.S. Coast Guard", ["blowout preventer", "raised from the sea floor", "blind shear ram", "five-story machine"]],
      ["dwh-cg-1095699", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1095699/2000w_q95.jpg", "https://www.dvidshub.net/image/1095699", "2010", [0, 0, 1, 1], "A blowout preventer control panel on a relief well rig", "The controls of a blowout preventer on the relief well rig Development Driller III, May 2010.", "U.S. Coast Guard", ["disconnect button", "pushed the button", "lights on the panel"]],
      ["dwh-cg-1098345", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1098345/2000w_q95.jpg", "https://www.dvidshub.net/image/1098345", "2010", [0, 0, 1, 1], "The driller's control room on a relief well rig", "Drillers watch the drill floor from the control room of Development Driller III, 18 September 2010.", "U.S. Coast Guard", ["drill shack"]],
      ["dwh-cg-1098346", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1098346/2000w_q95.jpg", "https://www.dvidshub.net/image/1098346", "2010", [0, 0, 1, 1], "Roughnecks on the drilling floor of a relief well rig", "Roughnecks handle drill collar on the drilling floor of the relief well rig Development Driller III, 18 September 2010.", "U.S. Coast Guard", ["drill floor", "rig floor"]],
      ["dwh-cg-1097637", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1097637/2000w_q95.jpg", "https://www.dvidshub.net/image/1097637", "2010", [0, 0, 1, 1], "Watching the pressure gauges during the static kill", "Crews watch pressure gauges on the Q4000 while mud is pumped into the Macondo well, 3 August 2010.", "U.S. Coast Guard", ["pressure gauge", "one gauge", "gauge said", "pump heavier mud"]],
      ["dwh-cg-1095288", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1095288/2000w_q95.jpg", "https://www.dvidshub.net/image/1095288", "2010", [0, 0, 1, 1], "The relief well rig Development Driller III at dusk", "The drilling rig Development Driller III, lights on, at the Deepwater Horizon site, 7 May 2010.", "U.S. Coast Guard"],
      ["dwh-cg-1097394", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1097394/2000w_q95.jpg", "https://www.dvidshub.net/image/1097394", "2010", [0, 0, 1, 1], "A rig drilling the relief well", "Development Driller III drills the relief well at the Macondo site, 20 July 2010.", "U.S. Coast Guard"],
      ["dwh-cg-1095697", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1095697/2000w_q95.jpg", "https://www.dvidshub.net/image/1095697", "2010", [0, 0, 1, 1], "A drilling rig drilling a relief well, from the air", "Development Driller II drills a relief well in the Gulf of Mexico, 20 May 2010.", "U.S. Coast Guard"],
      ["dwh-cg-1095659", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1095659/2000w_q95.jpg", "https://www.dvidshub.net/image/1095659", "2010", [0, 0, 1, 1], "Rigs and ships over the Macondo well", "The relief well rig Development Driller III and other vessels at the Deepwater Horizon site, 18 May 2010.", "U.S. Coast Guard"],
      ["dwh-cg-1096999", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1096999/2000w_q95.jpg", "https://www.dvidshub.net/image/1096999", "2010", [0, 0, 1, 1], "A drill ship at the Deepwater Horizon site", "The drill ship Discoverer Clear Leader prepares for drilling work at the spill site, 2010.", "U.S. Coast Guard"],
      ["dwh-cg-1097634", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1097634/2000w_q95.jpg", "https://www.dvidshub.net/image/1097634", "2010", [0, 0, 1, 1], "Crews at the valves and hoses of the static kill", "Crews manage valves on the Q4000 as mud is pumped down to the Macondo well, 3 August 2010.", "U.S. Coast Guard"],
      ["dwh-cg-1097635", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1097635/2000w_q95.jpg", "https://www.dvidshub.net/image/1097635", "2010", [0, 0, 1, 1], "A robot's camera view of the lines on the sea floor", "A monitor on the Q4000 shows the lines feeding mud to the cap on the well, seen by an underwater robot, 3 August 2010.", "U.S. Coast Guard"],
      ["dwh-cg-1095504", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1095504/2000w_q95.jpg", "https://www.dvidshub.net/image/1095504", "2010", [0, 0, 1, 1], "Robot camera screens showing the containment chamber", "Screens aboard Viking Poseidon show the small containment dome being lowered toward the well, May 2010.", "U.S. Coast Guard", ["containment dome", "robots"]],
      ["dwh-cg-1095366", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1095366/2000w_q95.jpg", "https://www.dvidshub.net/image/1095366", "2010", [0, 0, 1, 1], "A containment dome being built on the quay", "Workers build a containment chamber for the leaking well at Port Fourchon, Louisiana, 10 May 2010.", "U.S. Coast Guard", ["containment dome"]],
      ["dwh-cg-1095905", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1095905/2000w_q95.jpg", "https://www.dvidshub.net/image/1095905", "2010", [0, 0, 1, 1], "Christopher Pleasant sworn in at the Deepwater Horizon hearing", "Christopher Pleasant, subsea supervisor on the rig, is sworn in before the joint investigation, 28 May 2010.", "U.S. Coast Guard", ["pleasant"]],
      ["dwh-cg-1095929", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1095929/2000w_q95.jpg", "https://www.dvidshub.net/image/1095929", "2010", [0, 0, 1, 1], "Miles Ezell sworn in at the Deepwater Horizon hearing", "Miles (Randy) Ezell, senior toolpusher on the rig, is sworn in before the joint investigation, 28 May 2010.", "U.S. Coast Guard", ["ezell"]],
      ["dwh-cg-1097368", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1097368/2000w_q95.jpg", "https://www.dvidshub.net/image/1097368", "2010", [0, 0, 1, 1], "Mike Williams testifies at the Deepwater Horizon hearing", "Mike Williams, chief electronics technician on the rig, testifies before the joint investigation, July 2010.", "U.S. Coast Guard", ["mike williams"]],
      ["dwh-cg-1097274", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1097274/2000w_q95.jpg", "https://www.dvidshub.net/image/1097274", "2010", [0, 0, 1, 1], "Stephen Bertone testifies at the Deepwater Horizon hearing", "Stephen Bertone, chief engineer of the rig, testifies before the joint investigation, 19 July 2010.", "U.S. Coast Guard", ["bertone"]],
      ["dwh-cg-1097970", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1097970/2000w_q95.jpg", "https://www.dvidshub.net/image/1097970", "2010", [0, 0, 1, 1], "Daun Winslow testifies at the Deepwater Horizon hearing", "Daun Winslow, a visiting Transocean manager, testifies before the joint investigation, 23 August 2010.", "U.S. Coast Guard", ["winslow"]],
      ["dwh-cg-1095879", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1312/1095879/2000w_q95.jpg", "https://www.dvidshub.net/image/1095879", "2010", [0, 0, 1, 1], "Captain Curt Kuchta testifies at the Deepwater Horizon hearing", "Curt Kuchta, master of the Deepwater Horizon, testifies before the joint investigation, 27 May 2010.", "U.S. Coast Guard", ["captain of deepwater horizon"]],
      ["dwh-night-flares", "https://upload.wikimedia.org/wikipedia/commons/8/87/Q4000_and_Discoverer_Enterprise_flares.jpg", "https://commons.wikimedia.org/wiki/File:Q4000_and_Discoverer_Enterprise_flares.jpg", "2010", null, "Gas flares at night over the Deepwater Horizon well", "The Q4000 and the Discoverer Enterprise burn off gas at night at the Deepwater Horizon site, 8 July 2010.", "U.S. Coast Guard, Matthew Belson"],
      ["dwh-hearing", "https://upload.wikimedia.org/wikipedia/commons/3/3b/Mark_Hafle%2C_with_BP%2C_testifying_in_Kenner%2C_La.%2C_May_28%2C_2010_regarding_Deepwater_Horizon_oil_spill.jpg", "https://commons.wikimedia.org/wiki/File:Mark_Hafle%2C_with_BP%2C_testifying_in_Kenner%2C_La.%2C_May_28%2C_2010_regarding_Deepwater_Horizon_oil_spill.jpg", "2010", null, "Oath at the Deepwater Horizon hearing", "Mark Hafle of BP is sworn in at the Deepwater Horizon joint investigation hearing in Kenner, Louisiana, 28 May 2010.", "U.S. Department of Defense"],
      ["dwh-capping-gear", "https://upload.wikimedia.org/wikipedia/commons/a/ad/Figure_2-_Subsea_Well_Containment_Response_Equipment_%287045774079%29.jpg", "https://commons.wikimedia.org/wiki/File:Figure_2-_Subsea_Well_Containment_Response_Equipment_%287045774079%29.jpg", "2012", null, "How a capping stack closes a deep well", "Diagram of the subsea well containment equipment built after the Deepwater Horizon: capping stack, riser and dispersant lines.", "U.S. Government Accountability Office"],
    ],
  },
  {
    id: "old-river-control",
    draws: "dam",
    title: "Old River Control Structure",
    aliases: ["old river control", "old river low sill", "low sill structure", "old river overbank structure", "old river auxiliary structure", "sidney a. murray"],
    year: "1973",
    place: "Louisiana",
    // Other structures the story names: their pictures belong under the lines that name them (topic-gate.mjs).
    others: ["Bonnet Carre Spillway", "Morganza Spillway", "Atchafalaya River", "Morgan City"],
    things: ["control structure", "spillway", "floodgates", "levee", "river flood", "hydroelectric station", "meander map"],
    commonsCategories: ["Category:Old River Control Structure", "Category:Morganza Spillway", "Category:Bonnet Carré Spillway", "Category:Atchafalaya River", "Category:Great Mississippi Flood of 1927", "Category:2011 Mississippi River floods in Louisiana", "Category:2019 Mississippi River floods"],
    commonsQueries: ["Old River Control Structure", "Morganza Spillway", "Old River Lock Louisiana", "Atchafalaya River aerial", "Bonnet Carre Spillway", "1927 Mississippi flood Louisiana", "Harold Fisk Mississippi meander map", "2011 Mississippi flood Morganza", "Sidney A. Murray hydroelectric station", "Morgan City Louisiana floodwall", "Henry Miller Shreve"],
    nasaQueries: ["Atchafalaya River", "Morganza Spillway", "Mississippi River flood Louisiana", "Bonnet Carre Spillway", "Atchafalaya delta"],
    locQueries: ["Mississippi River flood 1927 Louisiana", "Atchafalaya River", "Old River Louisiana levee", "Henry Shreve"],
    footageQueries: [],
    // "Old River" and "control" are words half the archive says: a picture is this film's only when its own record names one of these.
    mustSay: ["old river control", "old river lock", "old river low sill", "old river, la", "sidney a. murray", "morganza", "bonnet carr", "atchafalaya", "turnbull's bend", "henry miller shreve", "henry m. shreve", "harold fisk", "fisk map", "fisk meander", "1927 mississippi", "mississippi flood of 1927", "flood of 1927", "great mississippi flood", "1973 mississippi", "2011 mississippi", "mississippi river flood", "morgan city", "simmesport"],
    // Looked at one by one (23 Dec 2026, bank run 51281594826): meeting room and close-ups of officials, a clip that opens on a
    // rocket, a whole-coast space shot with the spacecraft in it, a repeat of another frame, a map with modern red circles.
    refuse: ["sanborn", "census enumeration", "warbler", "sherburne wma", "street view", "day beacon", "boats and houseboats", "basketball", "17 june 2024 - 2", "17 june 2024 - 3", "17 june 2024 - 4", "land changes in atchafalaya bay", "apalachicola seen from gemini", "atchafalaya basin near patterson", "john lyons atchafalaya"],
    // Second pass (23 Dec 2026), each looked at: figures out of the US Army Corps of Engineers' own reports on the Internet
    // Archive (Old River Control, 1981, a public library scan) and Library of Congress
    // 1927 photographs marked "no known restrictions". [id, file, page, year, crop x0 y0 x1 y1, title, caption]
    picks: [
      ["orc-dvids-8484050", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/2406/8484050/2000w_q95.jpg", "https://www.dvidshub.net/image/8484050", "2024", [0, 0, 1, 1], "Old River Low Sill Control Structure and its gantry crane", "The Low Sill Control Structure of the Old River Control Complex with its gantry crane, during a tour near Vidalia, Louisiana, 17 June 2024.", "U.S. Army photo by Ryan Labadens"],
      ["orc-dvids-8484052", "https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/2406/8484052/2000w_q95.jpg", "https://www.dvidshub.net/image/8484052", "2024", [0, 0, 1, 1], "Old River Control Auxiliary Structure", "The Old River Control Auxiliary Structure, completed in 1986, which works together with the Low Sill Structure, near Vidalia, Louisiana, June 2024.", "U.S. Army photo by Ryan Labadens"],
      ["orc-repairs", "https://archive.org/download/OldRiverControl/page/n0_w5000.jpg", "https://archive.org/details/OldRiverControl/page/n0#orc-repairs", "1981", [0.015, 0.008, 0.49, 0.173], "Repairs at the Old River Control Structure", "Workmen make repairs in the turbulent tailbay area of the Old River Control Structure after the 1973 flood."],
      ["orc-rendering", "https://archive.org/download/OldRiverControl/page/n0_w5000.jpg", "https://archive.org/details/OldRiverControl/page/n0#orc-rendering", "1981", [0.004, 0.715, 0.76, 0.94], "Old River Control auxiliary structure, rendering", "Artist's rendering of the Old River Control auxiliary structure on an aerial photograph beside the low sill structure."],
      ["orc-lowsill-section", "https://archive.org/download/OldRiverControl/page/n0_w5000.jpg", "https://archive.org/details/OldRiverControl/page/n0#orc-lowsill-section", "1981", [0.016, 0.47, 0.494, 0.622], "Low Sill control structure, cross section", "Engineering drawing: cross section and elevation of the Old River Low Sill control structure."],
      ["orc-aux-section", "https://archive.org/download/OldRiverControl/page/n0_w5000.jpg", "https://archive.org/details/OldRiverControl/page/n0#orc-aux-section", "1981", [0.505, 0.47, 0.992, 0.632], "Old River auxiliary structure, cross section", "Engineering drawing: cross section of the Old River Control auxiliary structure."],
      ["orc-system", "https://archive.org/download/OldRiverControl/page/n1_w5000.jpg", "https://archive.org/details/OldRiverControl/page/n1#orc-system", "1981", [0.258, 0.012, 0.982, 0.29], "Old River Control system from the air", "The Old River system from the air: the Mississippi in the foreground, the Old River low sill and overbank structures on their man-made channel."],
      ["orc-lock", "https://archive.org/download/OldRiverControl/page/n1_w5000.jpg", "https://archive.org/details/OldRiverControl/page/n1#orc-lock", "1981", [0.01, 0.573, 0.5, 0.772], "Old River navigation lock and closure dam", "The Old River navigation lock and closure dam from the air."],
      ["orc-map", "https://archive.org/download/OldRiverControl/page/n1_w5000.jpg", "https://archive.org/details/OldRiverControl/page/n1#orc-map", "1981", [0.008, 0.793, 0.49, 0.99], "Map of the Old River Control project", "Map of the Old River Control project: Mississippi, Red and Atchafalaya Rivers, low sill, overbank and auxiliary structures."],
      ["loc-2002709344", "https://tile.loc.gov/storage-services/service/pnp/cph/3c20000/3c29000/3c29900/3c29944v.jpg", "https://www.loc.gov/item/2002709344/", "1927", [0.056, 0.085, 0.93, 0.84], "Melville railroad bridge and crevasse, 1927", "Melville, Louisiana: the Texas and Pacific Railroad bridge on the Atchafalaya River and the Melville crevasse, flood of 1927."],
      ["loc-2002709250", "https://tile.loc.gov/storage-services/service/pnp/cph/3c20000/3c29000/3c29900/3c29950v.jpg", "https://www.loc.gov/item/2002709250/", "1927", [0.058, 0.098, 0.922, 0.845], "Melville under water from the air, 1927", "Melville, Louisiana, flooded by the Melville crevasse on the Atchafalaya River, 24 May 1927."],
      ["loc-2002707325", "https://tile.loc.gov/storage-services/service/pnp/cph/3c20000/3c29000/3c29400/3c29425v.jpg", "https://www.loc.gov/item/2002707325/", "1927", [0.025, 0.065, 0.97, 0.835], "People on the levee, Bayou des Glaises, 1927", "Bayou des Glaises, Louisiana: inhabitants on a levee after crevasse water flooded the country, Mississippi flood of 1927."],
      ["loc-2002709348", "https://tile.loc.gov/storage-services/service/pnp/cph/3c20000/3c29000/3c29900/3c29948v.jpg", "https://www.loc.gov/item/2002709348/", "1927", [0.062, 0.092, 0.93, 0.85], "Big Cane under water, 1927", "Big Cane, Louisiana, flooded by crevasse waters from the air, Mississippi flood of 1927."],
      ["loc-2002699418", "https://tile.loc.gov/storage-services/service/pnp/cph/3c20000/3c29000/3c29200/3c29297v.jpg", "https://www.loc.gov/item/2002699418/", "1927", [0.022, 0.06, 0.95, 0.74], "Water pouring through the Moreauville crevasse, 1927", "Rushing water in front of the Moreauville crevasse, Louisiana, Mississippi flood of 1927."],
    ],
  },
  {
    id: "francis-scott-key-bridge",
    draws: "bridge",
    title: "Francis Scott Key Bridge",
    aliases: ["francis scott key bridge", "key bridge", "baltimore bridge", "dali container ship"],
    year: "2024",
    place: "Baltimore",
    mustSay: ["key bridge", "francis scott key", "container ship dali", "baltimore bridge"],
    // The other Key Bridge crosses the Potomac in Washington, and one is in the Florida Keys.
    refuse: ["georgetown", "rosslyn", "arlington", "potomac", "plantation key", "m street"],
    things: ["bridge collapse", "container ship", "truss bridge", "harbor", "salvage"],
    commonsCategories: ["Category:Francis Scott Key Bridge collapse", "Category:Francis Scott Key Bridge (Baltimore)"],
    commonsQueries: ["Francis Scott Key Bridge collapse", "Key Bridge Baltimore", "Dali container ship Baltimore", "Francis Scott Key Bridge", "Baltimore harbor bridge wreckage", "Fort McHenry Baltimore"],
    nasaQueries: ["Baltimore bridge"],
    locQueries: ["Francis Scott Key Bridge Baltimore"],
    footageQueries: ["container ship harbor", "bridge over water aerial", "port crane"],
  },
  {
    id: "challenger",
    draws: "",
    title: "Space Shuttle Challenger",
    aliases: ["challenger", "space shuttle challenger", "sts-51-l", "rogers commission"],
    year: "1986",
    place: "Cape Canaveral",
    mustSay: ["challenger", "sts-51-l", "sts-51l", "51-l", "rogers commission"],
    refuse: ["challenger tank", "bombardier", "day of remembrance", "day of rememberance", "memorial", "wreath", "plaque", "glacier", "brakeman"],
    things: ["space shuttle", "solid rocket booster", "launch", "orbiter", "crew"],
    commonsCategories: ["Category:Space Shuttle Challenger disaster", "Category:STS-51-L"],
    commonsQueries: ["Space Shuttle Challenger disaster", "STS-51-L", "Challenger launch", "Challenger crew", "Rogers Commission", "solid rocket booster field joint"],
    nasaQueries: ["Challenger STS-51L", "space shuttle Challenger"],
    locQueries: ["Challenger space shuttle"],
    footageQueries: ["rocket launch", "space shuttle", "mission control"],
  },
  {
    id: "tacoma-narrows",
    draws: "bridge",
    title: "Tacoma Narrows Bridge",
    aliases: ["tacoma narrows", "galloping gertie", "tacoma bridge"],
    year: "1940",
    place: "Washington",
    mustSay: ["tacoma narrows", "galloping gertie", "tacoma bridge"],
    things: ["suspension bridge", "bridge collapse", "wind", "torsion"],
    // A new bridge stands there now: its film must never be offered as the one that fell (bank-moments.mjs laterView).
    later: { name: "the 1950 bridge", year: "1950" },
    commonsCategories: ["Category:Tacoma Narrows Bridge (1940)", "Category:Galloping Gertie"],
    commonsQueries: ["Tacoma Narrows Bridge collapse", "Galloping Gertie", "Tacoma Narrows Bridge 1940"],
    nasaQueries: [],
    locQueries: ["Tacoma Narrows Bridge"],
    footageQueries: ["suspension bridge", "bridge in wind", "1940s America"],
  },
  {
    id: "i-35w-bridge",
    draws: "bridge",
    title: "I-35W Mississippi River bridge",
    aliases: ["i-35w", "i35w", "minneapolis bridge", "i-35w bridge collapse"],
    year: "2007",
    place: "Minneapolis",
    mustSay: ["i-35w", "i35w", "35w bridge", "interstate 35w", "i-35 bridge", "i35 bridge", "i-35 collapse", "bridge 9340", "minneapolis bridge", "bridge collapse in minneapolis", "minnesota bridge collapse", "mdsu", "diving and salvage unit"],
    things: ["steel truss", "gusset plate", "bridge collapse", "river"],
    commonsCategories: ["Category:I-35W Mississippi River bridge", "Category:I-35W Mississippi River bridge collapse"],
    commonsQueries: ["I-35W Mississippi River bridge", "I-35W bridge collapse", "Minneapolis bridge collapse"],
    nasaQueries: [],
    locQueries: ["I-35W bridge Minneapolis"],
    footageQueries: ["mississippi river bridge", "highway traffic aerial"],
  },
  {
    id: "quebec-bridge",
    draws: "bridge",
    title: "Quebec Bridge collapse",
    aliases: ["quebec bridge", "pont de quebec", "pont de qu\u00e9bec", "quebec bridge collapse", "quebec bridge disaster", "saint lawrence bridge"],
    year: "1907",
    place: "Quebec, Canada",
    things: ["cantilever bridge", "steel truss", "Saint Lawrence River", "compression chord", "Sainte-Foy", "Royal Commission"],
    // Quebec City also has 'Quebec' hotels, streets and a city bridge: a picture is this bridge only when its own record says so.
    mustSay: ["quebec bridge", "pont de qu\u00e9bec", "pont de quebec"],
    commonsCategories: ["Category:Quebec Bridge", "Category:Quebec Bridge collapse", "Category:Construction of the Quebec Bridge"],
    commonsQueries: ["Quebec Bridge collapse 1907", "Quebec Bridge 1907", "Quebec Bridge 1916 collapse", "Quebec Bridge construction", "Pont de Qu\u00e9bec", "Quebec Bridge cantilever", "Quebec Bridge wreckage", "Quebec Bridge Saint Lawrence"],
    nasaQueries: [],
    locQueries: ["Quebec Bridge collapse", "Quebec Bridge 1907", "Quebec Bridge construction"],
    footageQueries: [],
  },
  {
    id: "hyatt-regency-walkway",
    draws: "",
    title: "Hyatt Regency walkway collapse",
    aliases: ["hyatt regency", "hyatt walkway", "kansas city walkway"],
    year: "1981",
    place: "Kansas City",
    things: ["walkway", "hanger rod", "atrium", "hotel"],
    commonsCategories: ["Category:Hyatt Regency walkway collapse", "Category:US National Archives series: Records Relating to the Kansas City Hyatt Regency Walkway Collapse", "Category:Hyatt Regency Kansas City"],
    // "Hyatt Regency" names 200 hotels (the bank held Casablanca, Okinawa, Lake Tahoe): a picture is this event only
    // when its own record also says one of these ("kansas city" or "crown center" alone let in Ford's 1976 convention contact sheets; "walkway" alone, Columbus).
    mustSay: ["walkway collapse", "collapsed walkway", "hyatt regency walkway", "skywalk", "hyatt regency kansas city"],
    commonsQueries: ["Hyatt Regency walkway collapse", "Hyatt Regency Kansas City", "Hyatt Regency Kansas City atrium", "Crown Center Kansas City 1981", "skywalk collapse Kansas City", "Hyatt Regency Kansas City rescue 1981", "Hyatt Regency walkway hearing", "Hyatt Regency Kansas City construction", "Crown Center construction Kansas City", "Hyatt Regency walkway box beam hanger rod"],
    nasaQueries: [],
    locQueries: ["Hyatt Regency Kansas City", "Hyatt Regency walkway collapse 1981", "Kansas City hotel skywalk collapse", "Crown Center Kansas City hotel", "Hyatt Regency Kansas City rescue", "Kansas City hotel disaster 1981"],
    // W10c: Internet Archive searches (public-domain-marked items only, build-bank.mjs harvestInternetArchive): newsreels, hearings, photographs.
    iaQueries: ["Hyatt Regency walkway collapse", "Kansas City Hyatt skywalk 1981", "Hyatt Regency Kansas City collapse", "Kansas City hotel collapse 1981 hearing"],
    footageQueries: ["hotel atrium", "1970s city"],
  },
  {
    id: "apollo-11",
    draws: "",
    title: "Apollo 11",
    aliases: ["apollo 11", "apollo", "armstrong", "aldrin", "saturn v"],
    year: "1969",
    place: "Moon",
    mustSay: ["apollo 11", "apollo xi", "apollo-11", "as11-", "ap11", "aldrin", "saturn v", "neil armstrong"],
    things: ["lunar module", "command module", "saturn v", "launch", "moonwalk"],
    commonsCategories: ["Category:Apollo 11", "Category:Apollo 11 (mission)"],
    commonsQueries: ["Apollo 11", "Apollo 11 lunar module", "Buzz Aldrin moon", "Saturn V launch Apollo 11"],
    nasaQueries: ["Apollo 11", "Apollo 11 lunar surface", "Saturn V launch"],
    locQueries: ["Apollo 11"],
    footageQueries: ["rocket launch", "moon surface", "mission control 1969"],
  },
  {
    id: "sl-1",
    draws: "",
    title: "SL-1 reactor",
    aliases: ["sl-1", "stationary low-power reactor", "idaho falls reactor"],
    year: "1961",
    place: "Idaho",
    mustSay: ["sl-1", "reactor testing station", "stationary low"],
    things: ["nuclear reactor", "control rod", "steam explosion", "army reactor"],
    commonsCategories: ["Category:SL-1", "Category:National Reactor Testing Station"],
    commonsQueries: ["SL-1 reactor", "Stationary Low-Power Reactor Number One", "SL-1 accident", "Idaho Falls reactor accident 1961", "Army Reactors Idaho"],
    nasaQueries: [],
    locQueries: ["SL-1 reactor Idaho"],
    footageQueries: ["nuclear reactor", "1950s laboratory"],
  },
  {
    id: "big-dig",
    draws: "tunnel",
    title: "Big Dig ceiling collapse",
    aliases: ["big dig", "central artery tunnel", "boston tunnel"],
    year: "2006",
    place: "Boston",
    mustSay: ["big dig", "central artery", "ted williams tunnel", "zakim", "boston tunnel"],
    things: ["tunnel", "ceiling panel", "epoxy", "highway"],
    commonsCategories: ["Category:Big Dig", "Category:Central Artery/Tunnel Project"],
    commonsQueries: ["Big Dig Boston", "Central Artery Tunnel", "Big Dig ceiling collapse"],
    nasaQueries: [],
    locQueries: ["Big Dig Boston"],
    footageQueries: ["tunnel traffic", "city highway aerial"],
  },
  {
    id: "champlain-towers",
    draws: "",
    title: "Champlain Towers South",
    aliases: ["champlain towers", "surfside", "surfside collapse"],
    year: "2021",
    place: "Surfside, Florida",
    // "Surfside" alone is a beach, a hotel and a bus line all over the world: 165 of the bank's 202 pictures were Nantucket, Gloucester,
    // Aruba, a 1961 TV series and Marines, and they stood in the film (run 52985660615). The town's name counts only with its state or the building.
    mustSay: ["champlain towers", "surfside condo", "surfside building", "surfside collapse", "florida surfside", "surfside, florida", "surfside, fl", "surfside, miami", "surfside florida", "surfside-florida"],
    refuse: ["mayor reception", "visit miami-dade fire rescue department", "ronald manor", "coronado hotel", "publix"],
    things: ["condominium", "collapse", "concrete", "rescue"],
    commonsCategories: ["Category:Surfside condominium building collapse"],
    commonsQueries: ["Champlain Towers South collapse", "Surfside building collapse"],
    nasaQueries: [],
    locQueries: ["Champlain Towers Surfside"],
    footageQueries: ["beachfront condominium", "rescue workers rubble"],
    // The federal investigation's own photographs (NIST, public domain), each looked at on 1 Jan 2027. The town's free archive is about 15
    // pictures of rubble; these show what the story explains: slab, column, rebar, rust, cores. A replica is called a replica.
    picks: [
      ["cts-nist-punching-shear", "https://www.nist.gov/sites/default/files/images/2025/04/10/NCST%20Investigation%20April25%20%2839%20of%204%29.jpg", "https://www.nist.gov/image/champlain-towers-south-shear-failure-washington", "2025", [0, 0, 1, 0.9], "Punching shear: the slab torn away around the column", "A replica of a Champlain Towers South concrete slab where it met its column, tested until the slab was pushed down over the column: a hole where the column stood, torn concrete and bare steel bars.", "NIST"],
      ["cts-nist-slab-column", "https://www.nist.gov/sites/default/files/images/2025/04/10/NCST%20Investigation%20April25%20%289%20of%2038%29.jpg", "https://www.nist.gov/image/champlain-towers-south-failed-test-minnesota", "2025", [0, 0, 1, 0.9], "A concrete slab on its column, broken in a test", "A replica of a Champlain Towers South slab, beam and column after it was tested to failure: the slab, the column and the cracks where they meet.", "NIST"],
      ["cts-nist-joint-crack", "https://www.nist.gov/sites/default/files/images/2025/04/10/NCST%20Investigation%20April25%20%2831%20of%2038%29.jpg", "https://www.nist.gov/image/champlain-towers-south-failed-joint-minnesota", "2025", [0, 0, 1, 0.9], "Concrete cracked open at the slab, beam and column joint", "A replica of a Champlain Towers South slab, beam and column joint after testing: the concrete has cracked and broken away from the steel inside.", "NIST"],
      ["cts-nist-deck-connection", "https://www.nist.gov/sites/default/files/images/2025/06/20/NCST%20Investigation%20Update%20June%202025%20%282%20of%207%29.jpg", "https://www.nist.gov/image/replicas-champlain-towers-south-building-components", "2025", [0, 0, 1, 0.9], "Broken connection under the pool deck slab", "The underside of a replica of the Champlain Towers South pool deck: the connection between the slab and its beam has failed and the concrete is broken.", "NIST"],
      ["cts-nist-broken-beam", "https://www.nist.gov/sites/default/files/images/2025/04/10/NCST%20Investigation%20April25%20%2818%20of%2038%29.jpg", "https://www.nist.gov/image/champlain-towers-south-broken-beam-minnesota", "2025", [0, 0, 1, 0.9], "Slab and beam broken away from their column", "A test of a Champlain Towers South replica, made to copy the collapse of the pool deck: the concrete slab and beam have broken away from the column.", "NIST"],
      ["cts-nist-failed-column", "https://www.nist.gov/sites/default/files/images/2025/04/10/NCST%20Investigation%20April25%20%2840%20of%204%29.jpg", "https://www.nist.gov/image/champlain-towers-south-failed-column-washington", "2025", [0, 0, 1, 0.9], "A concrete column broken open, its steel bars bent", "A replica of a Champlain Towers South reinforced concrete column after it was tested to failure: crushed concrete and bent steel bars.", "NIST"],
      ["cts-nist-lap-splices", "https://www.nist.gov/sites/default/files/images/2025/04/10/NCST%20Investigation%20April25%20%2842%20of%204%29.jpg", "https://www.nist.gov/image/champlain-towers-south-lap-splices", "2025", [0, 0, 1, 0.9], "A concrete column split open, showing the steel inside", "A replica of a Champlain Towers South column that did not meet the original design, after a test to failure: the concrete has split from the steel bars.", "NIST"],
      ["cts-nist-bar-close", "https://www.nist.gov/sites/default/files/images/2025/04/10/NCST%20Investigation%20April25%20%2841%20of%204%29.jpg", "https://www.nist.gov/image/champlain-towers-south-lap-splices-close", "2025", [0, 0, 1, 0.9], "Steel bar inside broken concrete, close up", "Close view of the failed part of a replica of a Champlain Towers South column: a steel reinforcing bar, and the concrete that has broken off it.", "NIST"],
      ["cts-nist-deck-slab", "https://www.nist.gov/sites/default/files/images/2023/09/06/Coring%20and%20MOA%20tests%20%20%28Sep2023%29.jpg", "https://www.nist.gov/image/champlain-towers-pool-deck-slab-specimen", "2023", null, "The pool deck slab from the building, being drilled for cores", "Cores of concrete and steel are drilled out of a piece of the pool deck slab of Champlain Towers South, with its rebar sticking out.", "NIST"],
      ["cts-nist-cores", "https://www.nist.gov/sites/default/files/images/2023/09/06/Coring%20and%20MOA%20tests%20%20%28July2023%29.jpg", "https://www.nist.gov/image/champlain-towers-cores-testing", "2023", null, "Concrete cores from the building, bagged and labelled", "Cores of concrete and steel reinforcement taken from Champlain Towers South wait for testing.", "NIST"],
      ["cts-nist-core-press", "https://www.nist.gov/sites/default/files/images/2023/09/06/Coring%20and%20MOA%20tests4%20%20%28July2023%29.jpg", "https://www.nist.gov/image/champlain-towers-core-sample-compression-test-failure", "2023", null, "A concrete core crushed in a press", "A concrete core from Champlain Towers South is pressed until it breaks, to measure how strong the concrete was.", "NIST"],
      ["cts-nist-core-check", "https://www.nist.gov/sites/default/files/images/2023/09/06/Coring%20and%20MOA%20tests3%20%20%28July2023%29.jpg", "https://www.nist.gov/image/champlain-towers-core-sample-compression-test-prep", "2023", null, "An investigator checks a concrete core in the press", "An investigator looks closely at a concrete core from Champlain Towers South before a strength test.", "NIST"],
      ["cts-nist-core-table", "https://www.nist.gov/sites/default/files/images/2023/09/06/Coring%20and%20MOA%20tests1%20%20%20%28July2023%29.jpg", "https://www.nist.gov/image/champlain-towers-researcher-core-sample", "2023", null, "An investigator examines a concrete core", "An investigator examines a drilled concrete core from Champlain Towers South at a table of tools before testing.", "NIST"],
      ["cts-nist-current", "https://www.nist.gov/sites/default/files/images/2024/09/12/NCSTInvestigation_BrollReel07_v01.00_00_34_13.Still006%20%281%29.jpg", "https://www.nist.gov/image/champlain-towers-electrical-conductivity-testing", "2024", null, "Concrete tested for the current that makes steel rust", "A sample of Champlain Towers South concrete is tested for how well it carries current when wet: the better it does, the faster rust forms on the steel inside.", "NIST"],
      ["cts-nist-soak", "https://www.nist.gov/sites/default/files/images/2024/09/12/NCSTInvestigation_BrollReel07_v01.00_00_14_16.Still005.jpg", "https://www.nist.gov/image/champlain-towers-transport-testing", "2024", null, "Concrete samples soaked in water", "Samples of Champlain Towers South concrete are soaked, to measure how quickly water and the salts it carries get into the concrete.", "NIST"],
      ["cts-nist-rebar-test", "https://www.nist.gov/sites/default/files/images/2024/09/12/NCSTInvestigation_BrollReel08_v04.00_05_01_02.Still009.jpg", "https://www.nist.gov/image/champlain-towers-researchers-prepare-rebar-tension-testing", "2024", null, "Engineers prepare steel rebar for a test", "Engineers examine steel reinforcing bar samples in the Champlain Towers South investigation before they are pulled until they break.", "NIST"],
      ["cts-nist-trailer", "https://www.nist.gov/sites/default/files/images/2023/05/31/image6_0.jpg", "https://www.nist.gov/image/champlain-specimens-trailer-2023", "2023", null, "Broken slabs and columns of the building on a truck", "Pieces of Champlain Towers South, concrete with its rebar sticking out, are moved on a trailer to the warehouse of the investigators.", "NIST"],
      ["cts-nist-warehouse", "https://www.nist.gov/sites/default/files/images/2023/05/31/image4.jpg", "https://www.nist.gov/image/workers-check-champlain-specimen-2023", "2023", null, "Investigators walk among pieces of the building", "Workers check a piece of Champlain Towers South in the warehouse where the evidence of the collapse is kept.", "NIST"],
      ["cts-nist-lab-look", "https://www.nist.gov/sites/default/files/images/2025/04/10/NCST%20Investigation%20April25%20%288%20of%2038%29.jpg", "https://www.nist.gov/image/champlain-towers-south-failed-specimen-minnesota", "2025", [0, 0, 1, 0.9], "An investigator looks up at a cracked beam and slab", "A researcher in a hard hat examines replicas of Champlain Towers South beams and slabs after a test that strained them to failure.", "NIST"],
      ["cts-nist-test-frame", "https://www.nist.gov/sites/default/files/images/2025/04/10/NCST%20Investigation%20April25%20%2828%20of%2038%29.jpg", "https://www.nist.gov/image/champlain-towers-south-specimen-test-minnesota-1-2", "2025", [0, 0, 1, 0.9], "Slab, beam and columns in the test frame", "A replica of part of Champlain Towers South, slab, beam and columns, stands in a test frame before it is loaded.", "NIST"],
      ["cts-nist-mast", "https://www.nist.gov/sites/default/files/images/2025/02/04/MAST%20select.png", "https://www.nist.gov/image/university-minnesota-mast-lab", "2025", null, "A test hall pushes down on a replica of the slab and columns", "Forces are put on a replica of concrete slabs, columns and a beam of Champlain Towers South in the University of Minnesota laboratory.", "NIST"],
      ["cts-nist-column-press", "https://www.nist.gov/sites/default/files/images/2025/02/04/UW%20select%20.JPG", "https://www.nist.gov/image/university-washington-setl-lab", "2025", null, "A tall press pushes down on a concrete column", "A replica of a Champlain Towers South concrete column is pressed to failure in the University of Washington laboratory.", "NIST"],
      ["cts-nist-model", "https://www.nist.gov/sites/default/files/images/2024/11/21/CNST%20CTS%20Update%20Dec.jpg", "https://www.nist.gov/image/examining-computer-model-champlain-towers", "2024", null, "Investigators at a computer model of the building", "Investigators look over a computer model of Champlain Towers South as it stood before the collapse.", "NIST"],
      ["cts-nist-aerial", "https://www.nist.gov/sites/default/files/images/2024/11/21/CNST%20CTS%20Update%20Dec-2.jpg", "https://www.nist.gov/image/reviewing-aeriel-photo-champlain-towers-collapse-site", "2024", null, "Investigators study an aerial photo of the site", "Investigators study an aerial photograph of the Champlain Towers South collapse site on a screen.", "NIST"],
    ],
  },
  {
    id: "st-francis-dam",
    draws: "dam",
    title: "St. Francis Dam",
    aliases: ["st francis dam", "saint francis dam", "san francisquito", "mulholland dam"],
    year: "1928",
    place: "San Francisquito Canyon, California",
    // Its live bank of 23 Dec 2026 held 269 files: "San Francisquito" plants, Saint Francis schools, streets of Seoul. 49 were its own.
    // Another dam: its pictures stand only in a film, and under a line, that names it.
    others: ["Hoover Dam"],
    mustSay: ["st. francis dam", "st francis dam", "saint francis dam", "st. francis abutment", "francisquito canyon", "william mulholland", "los angeles aqueduct", "santa paula, calif", "santa clara river, calif", "santa clara valley", "owens river", "owens valley", "owens lake", "hoover dam, then called boulder dam", "film made by the ford motor company in 19", "film made by the u.s. department of agriculture in 1922"],
    // Seen in the trial sheet of 24 Dec: the 1940s Manzanar camp, a cinder cone, a reservoir with cows, Edison's Big Creek plant, moraines.
    refuse: ["enlistment", "manzanar", "relocation center", "fossil falls", "cinder cone", "crowley lake", "edison, calif", "glacial",
      // 25 Dec, live sheet: a modern subdivision, a view from the space station, another reservoir, and 10 of 48 were construction
      // detail drawings of the aqueduct (sheets 2 and 14, the route and the dams, stay).
      "shangri-la", "iss035", "from iss", "dry canyon reservoir", "ca-298 (sheet 1 of", "ca-298 (sheet 3 of", "ca-298 (sheet 4 of", "ca-298 (sheet 5 of", "ca-298 (sheet 6 of", "ca-298 (sheet 7 of", "ca-298 (sheet 8 of", "ca-298 (sheet 9 of", "ca-298 (sheet 10 of", "ca-298 (sheet 11 of", "ca-298 (sheet 12 of", "ca-298 (sheet 13 of", "ca-298 (sheet 15 of", "ca-298 (sheet 16 of", "ca-298 (sheet 17 of"],
    things: ["concrete dam", "canyon", "flood", "aqueduct", "abutment"],
    commonsCategories: ["Category:St. Francis Dam", "Category:Los Angeles Aqueduct", "Category:William Mulholland"],
    commonsQueries: ["St Francis Dam", "St Francis Dam failure 1928", "St Francis Dam ruins", "San Francisquito Canyon dam", "Santa Clara River flood 1928", "William Mulholland", "Los Angeles Aqueduct 1928", "St Francis Dam Tombstone", "Santa Paula flood 1928"],
    nasaQueries: [],
    locQueries: ["St Francis Dam San Francisquito Canyon", "Santa Clarita Valley", "Santa Paula California"],
    footageQueries: ["concrete dam face", "canyon river water", "1920s Los Angeles street", "flood debris valley"],
    // Each looked at one by one before it was added: USGS Photographic Library (public domain) and two 1913 Los Angeles
    // Aqueduct books on the Internet Archive. [id, file, page, year, crop or null, title, caption, credit]
    picks: [
      ["usgs-71fde2", "https://www.sciencebase.gov/catalog/file/get/51ddb87ce4b0f72b4471fde2?f=__disk__4b%2F5f%2Fef%2F4b5fef03458337283180aab6ff8406ed0d5fdd29", "https://www.sciencebase.gov/catalog/item/51ddb87ce4b0f72b4471fde2", "1928", null, "Wreckage in Santa Paula", "Flood wreckage in Santa Paula, California, after the St. Francis Dam failed, 18 March 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fdc6", "https://www.sciencebase.gov/catalog/file/get/51ddb861e4b0f72b4471fdc6?f=__disk__3e%2Fce%2F6c%2F3ece6ceeb702137c3caf46c9a509882d315b8335", "https://www.sciencebase.gov/catalog/item/51ddb861e4b0f72b4471fdc6", "1928", null, "Remains of the St. Francis Dam", "The remains of the St. Francis Dam and the empty reservoir floor, 17 March 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fddc", "https://www.sciencebase.gov/catalog/file/get/51ddb876e4b0f72b4471fddc?f=__disk__27%2F55%2F6f%2F27556fd8d81efa17590d9821b40fb697a4c96aa0", "https://www.sciencebase.gov/catalog/item/51ddb876e4b0f72b4471fddc", "1928", null, "Railroad track dropped on the highway", "Railroad track dropped on the highway by the St. Francis Dam flood, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fdce", "https://www.sciencebase.gov/catalog/file/get/51ddb869e4b0f72b4471fdce?f=__disk__dc%2F0f%2Fff%2Fdc0fff6bb3ad8520524539e2c6453a209b7e7d98", "https://www.sciencebase.gov/catalog/item/51ddb869e4b0f72b4471fdce", "1928", null, "Where the west side of the dam had been", "Looking toward the former west abutment of the St. Francis Dam and the wing wall after the flood, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fdc4", "https://www.sciencebase.gov/catalog/file/get/51ddb85fe4b0f72b4471fdc4?f=__disk__c4%2F37%2F3a%2Fc4373aabce551e428e6159d4a5f2eb574c1044cb", "https://www.sciencebase.gov/catalog/item/51ddb85fe4b0f72b4471fdc4", "1928", null, "St. Francis Dam before the failure", "The St. Francis Dam and its reservoir in San Francisquito Canyon before the failure.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fdde", "https://www.sciencebase.gov/catalog/file/get/51ddb878e4b0f72b4471fdde?f=__disk__b1%2F5a%2F3b%2Fb15a3b086e3905fb19d1cb301ea6a899f7cd4e3b", "https://www.sciencebase.gov/catalog/item/51ddb878e4b0f72b4471fdde", "1928", null, "Twisted railroad track near Piru", "Twisted railroad track between Castic Junction and Piru after the St. Francis Dam flood, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fdd6", "https://www.sciencebase.gov/catalog/file/get/51ddb870e4b0f72b4471fdd6?f=__disk__cc%2F0f%2F91%2Fcc0f9156cee2a27c02def8ec0ad216e336979b75", "https://www.sciencebase.gov/catalog/item/51ddb870e4b0f72b4471fdd6", "1928", null, "Penstocks at Power House No. 2", "The turbines and penstocks at Power House No. 2 after the St. Francis Dam flood, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fdda", "https://www.sciencebase.gov/catalog/file/get/51ddb874e4b0f72b4471fdda?f=__disk__6e%2F38%2F1e%2F6e381e67bf299ef8e12c960395d37fbf1e62dc2e", "https://www.sciencebase.gov/catalog/item/51ddb874e4b0f72b4471fdda", "1928", null, "Highway washed out between Castic and Piru", "The concrete highway between Castic and Piru washed out by the St. Francis Dam flood, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fdcc", "https://www.sciencebase.gov/catalog/file/get/51ddb867e4b0f72b4471fdcc?f=__disk__68%2F89%2F5f%2F68895f43df2fcc6ccb9ac34c0490dfacd0cfff10", "https://www.sciencebase.gov/catalog/item/51ddb867e4b0f72b4471fdcc", "1928", null, "Huge concrete blocks below the east abutment", "Huge blocks of the St. Francis Dam at the base of the east abutment, dust from landslides still rising, 17 March 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fdca", "https://www.sciencebase.gov/catalog/file/get/51ddb865e4b0f72b4471fdca?f=__disk__4f%2F18%2Fd5%2F4f18d540eb00783fafa1fc5c9965544ca171f437", "https://www.sciencebase.gov/catalog/item/51ddb865e4b0f72b4471fdca", "1928", null, "Landslips on the east abutment", "Landslips in the schist on the east abutment of the St. Francis Dam after the failure, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fdc8", "https://www.sciencebase.gov/catalog/file/get/51ddb863e4b0f72b4471fdc8?f=__disk__31%2F58%2Fb2%2F3158b2d5254ebe5c9eecc7ce8eaa23ee05a0288c", "https://www.sciencebase.gov/catalog/item/51ddb863e4b0f72b4471fdc8", "1928", null, "The standing center block and wing wall", "The center block and wing wall of the St. Francis Dam seen from the east abutment after the failure, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fde4", "https://www.sciencebase.gov/catalog/file/get/51ddb87de4b0f72b4471fde4?f=__disk__c2%2F7d%2F02%2Fc27d0293c9c011a62c224c3d78dd59641d7c7253", "https://www.sciencebase.gov/catalog/item/51ddb87de4b0f72b4471fde4", "1928", null, "A street in Santa Paula after the flood", "A street in Santa Paula with houses torn open by the St. Francis Dam flood, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fde8", "https://www.sciencebase.gov/catalog/file/get/51ddb882e4b0f72b4471fde8?f=__disk__d8%2Fdd%2F70%2Fd8dd704a75ad65de8cf6f2de92e305791cfdfd01", "https://www.sciencebase.gov/catalog/item/51ddb882e4b0f72b4471fde8", "1928", null, "A house on its side in a walnut grove", "A house lying on its side in a walnut grove near Santa Paula after the St. Francis Dam flood, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fde0", "https://www.sciencebase.gov/catalog/file/get/51ddb87ae4b0f72b4471fde0?f=__disk__74%2F8b%2F48%2F748b48578a83febde3fe73fc61c26a05424b3ce0", "https://www.sciencebase.gov/catalog/item/51ddb87ae4b0f72b4471fde0", "1928", null, "Wrecked cars at the Edison construction camp", "Wrecked automobiles at the California Edison construction camp near Piru, St. Francis Dam flood, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fdd0", "https://www.sciencebase.gov/catalog/file/get/51ddb86be4b0f72b4471fdd0?f=__disk__c6%2Fa1%2Fd2%2Fc6a1d271393e5981c6194f8de2de7e7f186522f3", "https://www.sciencebase.gov/catalog/item/51ddb86be4b0f72b4471fdd0", "1928", null, "Concrete blocks carried downstream", "Huge concrete blocks from the west abutment of the St. Francis Dam where the flood left them, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fdd8", "https://www.sciencebase.gov/catalog/file/get/51ddb872e4b0f72b4471fdd8?f=__disk__98%2F3c%2F62%2F983c62f1c9a302e8e1627337d24140249c285e44", "https://www.sciencebase.gov/catalog/item/51ddb872e4b0f72b4471fdd8", "1928", null, "San Francisquito Canyon after the flood", "San Francisquito Canyon after the St. Francis Dam flood, with the gravel bar the water left, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fde6", "https://www.sciencebase.gov/catalog/file/get/51ddb87fe4b0f72b4471fde6?f=__disk__2d%2F45%2F9e%2F2d459e5d42dfe2f2155a19b663a6724a2e23254f", "https://www.sciencebase.gov/catalog/item/51ddb87fe4b0f72b4471fde6", "1928", null, "Houses piled together at Santa Paula", "Clean-up crews among houses piled against each other after the St. Francis Dam flood, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["usgs-71fdd4", "https://www.sciencebase.gov/catalog/file/get/51ddb86ee4b0f72b4471fdd4?f=__disk__5e%2F38%2Ff6%2F5e38f616e455042e4bb18fd0684c310012e5b70b", "https://www.sciencebase.gov/catalog/item/51ddb86ee4b0f72b4471fdd4", "1928", null, "What was left at Power Plant 2", "All that remained of the homes of fifty people at Power Plant 2 in San Francisquito Canyon, St. Francis Dam flood, 1928.", "U.S. Geological Survey, H. T. Stearns"],
      ["laa-mulholland", "https://archive.org/download/historicalsketch00kell/page/n6_w2400.jpg", "https://archive.org/details/historicalsketch00kell/page/n6#laa-mulholland", "1913", [0.11, 0.14, 0.45, 0.785], "William Mulholland, portrait", "William Mulholland, chief engineer of the Los Angeles Aqueduct.", "Historical sketch of the Los Angeles Aqueduct (1913)"],
      ["laa-weir", "https://archive.org/download/historicalsketch00kell/page/n50_w2400.jpg", "https://archive.org/details/historicalsketch00kell/page/n50#laa-weir", "1913", [0.04, 0.055, 0.915, 0.9], "Building the diversion weir at the intake", "Construction of the diversion weir at the Los Angeles Aqueduct intake in the Owens Valley.", "Historical sketch of the Los Angeles Aqueduct (1913)"],
      ["laa-forms", "https://archive.org/download/historicalsketch00kell/page/n60_w2400.jpg", "https://archive.org/details/historicalsketch00kell/page/n60#laa-forms", "1913", [0.04, 0.05, 0.922, 0.86], "Setting forms for the concrete lining", "Setting forms for the concrete lining of the Los Angeles Aqueduct, Alabama Hills section.", "Historical sketch of the Los Angeles Aqueduct (1913)"],
      ["laa-lining", "https://archive.org/download/historicalsketch00kell/page/n74_w2400.jpg", "https://archive.org/details/historicalsketch00kell/page/n74#laa-lining", "1913", [0.048, 0.062, 0.925, 0.912], "Lining the Los Angeles Aqueduct", "Lining the conduit of the Los Angeles Aqueduct, Olancha division.", "Historical sketch of the Los Angeles Aqueduct (1913)"],
      ["laa-ninemile", "https://archive.org/download/historicalsketch00kell/page/n84_w2400.jpg", "https://archive.org/details/historicalsketch00kell/page/n84#laa-ninemile", "1913", [0.062, 0.062, 0.94, 0.9], "Nine-Mile Canyon siphon", "The Nine-Mile Canyon siphon of the Los Angeles Aqueduct.", "Historical sketch of the Los Angeles Aqueduct (1913)"],
      ["laa-pine", "https://archive.org/download/historicalsketch00kell/page/n92_w2400.jpg", "https://archive.org/details/historicalsketch00kell/page/n92#laa-pine", "1913", [0.054, 0.054, 0.93, 0.865], "Pine Canyon siphon", "The Pine Canyon siphon of the Los Angeles Aqueduct crossing the hills.", "Historical sketch of the Los Angeles Aqueduct (1913)"],
      ["laa-tunnel", "https://archive.org/download/historicalsketch00kell/page/n116_w2400.jpg", "https://archive.org/details/historicalsketch00kell/page/n116#laa-tunnel", "1913", [0.044, 0.058, 0.922, 0.903], "Forms in the Elizabeth Tunnel", "Forms for the cement lining in the Elizabeth Tunnel of the Los Angeles Aqueduct.", "Historical sketch of the Los Angeles Aqueduct (1913)"],
      ["laa-first-water", "https://archive.org/download/historicalsketch00kell/page/n139_w2400.jpg", "https://archive.org/details/historicalsketch00kell/page/n139#laa-first-water", "1913", [0.05, 0.048, 0.926, 0.882], "First water into the aqueduct", "Letting the first water into the Los Angeles Aqueduct canal at the intake, 13 February 1913.", "Historical sketch of the Los Angeles Aqueduct (1913)"],
      ["laa-mulholland-desk", "https://archive.org/download/commemorativeofo01davi/page/n7_w2400.jpg", "https://archive.org/details/commemorativeofo01davi/page/n7#laa-mulholland-desk", "1913", [0.225, 0.142, 0.868, 0.645], "William Mulholland reading", "William Mulholland, chief engineer, at the time the Los Angeles Aqueduct opened.", "Commemorative of the official opening, the Los Angeles Aqueduct (1913)"],
      ["la-street-1913", "https://archive.org/download/commemorativeofo01davi/page/n17_w2400.jpg", "https://archive.org/details/commemorativeofo01davi/page/n17#la-street-1913", "1913", [0.248, 0.19, 0.832, 0.74], "A crowded Los Angeles street, 1913", "A crowded downtown street in Los Angeles in 1913, the year the aqueduct opened.", "Commemorative of the official opening, the Los Angeles Aqueduct (1913)"],
    ],
  },
  {
    id: "teton-dam",
    draws: "dam",
    title: "Teton Dam",
    aliases: ["teton dam", "teton river", "rexburg flood"],
    year: "1976",
    place: "Teton River, Idaho",
    mustSay: ["teton dam", "teton river", "teton flood", "rexburg", "sugar city, id", "wilford, id"],
    since: 1960,
    refuse: ["grand teton", "mouth of teton", "mouth of the teton", "autumn prairie"],
    things: ["earthen dam", "piping", "reservoir", "breach", "loess core"],
    commonsCategories: ["Category:Teton Dam", "Category:Teton Dam failure"],
    commonsQueries: ["Teton Dam", "Teton Dam failure 1976", "Teton Dam breach", "Rexburg Idaho flood 1976", "Teton River Idaho", "Bureau of Reclamation Teton Dam", "Teton Dam construction 1975", "Teton Dam reservoir"],
    nasaQueries: ["Teton River Idaho"],
    locQueries: ["Teton Dam Idaho", "Rexburg Idaho", "Sugar City Idaho"],
    footageQueries: ["earthen dam embankment", "bulldozer flood water", "river flooding farmland", "dam reservoir aerial"],
  },
  {
    id: "silver-bridge",
    draws: "bridge",
    title: "Silver Bridge, Point Pleasant",
    aliases: ["silver bridge", "point pleasant bridge", "gallipolis bridge", "eyebar bridge"],
    year: "1967",
    place: "Point Pleasant, West Virginia",
    // Not "gallipolis" (another town) and not "eyebar" (every other eyebar bridge): run 51610008922 kept 22 of Gallipolis.
    mustSay: ["silver bridge", "point pleasant", "kanauga", "silver memorial"],
    // Looked at (25 Dec, run 51723588842): other places of the same name, another bridge, and 1943 farm and family scenes of the town.
    refuse: ["point pleasant beach", "point pleasant, n.j", "point pleasant, new jersey", "bucks county", "hickory run", "clermont county", "mothman", "hi carpenter", "c.c. lewis", "fergusen", "porcelain frog", "long underwear", "small child", "moose temple", "sun bath", "chicken", "marietta manufacturing", "lt boat", "coast guardsm", "grand canyon", "boro", "moody branch", "boy with drag", "dragging the soil", "puppy", "kitten", "farm land", "cow barn", "pilot's wheel"],
    things: ["suspension bridge", "eyebar", "chain", "rocker tower", "Ohio River"],
    commonsCategories: ["Category:Silver Bridge"],
    commonsQueries: ["Silver Bridge Point Pleasant", "Silver Bridge collapse 1967", "Point Pleasant West Virginia bridge", "Silver Memorial Bridge", "Ohio River Point Pleasant"],
    nasaQueries: [],
    locQueries: ["Point Pleasant West Virginia", "Silver Bridge collapse"],
    footageQueries: ["suspension bridge river", "river traffic dusk", "steel chain link close up"],
  },
  {
    id: "boston-molasses-flood",
    draws: "tank",
    title: "Great Boston Molasses Flood",
    aliases: ["boston molasses", "molasses flood", "purity distilling", "great molasses"],
    year: "1919",
    place: "North End, Boston",
    mustSay: ["molasses flood", "molasses disaster", "molasses tank", "molasses explosion", "great molasses", "purity distilling"],
    // The neighbourhood is the story's place only as it then was: of 212 files of 24 Dec, 118 were today's North End.
    placeSays: ["commercial street", "north end"],
    placeUntil: 1940,
    refuse: ["north end of lake", "beacon hill"],
    things: ["steel tank", "molasses", "North End", "elevated railway", "harbor"],
    commonsCategories: ["Category:Great Molasses Flood", "Category:North End, Boston"],
    commonsQueries: ["Great Molasses Flood", "Boston molasses flood 1919", "Purity Distilling Company", "molasses tank Commercial Street", "North End Boston 1919", "molasses flood damage", "Boston elevated railway 1919"],
    nasaQueries: [],
    locQueries: ["North End Boston", "Boston Harbor waterfront", "Commercial Street Boston"],
    footageQueries: ["steel storage tank", "city street crowd 1919", "elevated railway Boston", "harbor ships 1919"],
  },
  {
    id: "oroville-dam",
    draws: "dam",
    title: "Oroville Dam spillways",
    aliases: ["oroville", "oroville dam", "feather river spillway"],
    year: "2017",
    place: "Oroville, California",
    mustSay: ["oroville", "feather river", "hyatt power"],
    // 25 Dec, live sheet: 1904 gold dredges, riffles in British Columbia, a temple, an orange tree and the old Bidwell Bar footbridge.
    since: 1960,
    refuse: ["atlin", "gold dredg", "pond dredg", "dredging lands", "hydraulic mine", "mining equipment", "temple", "orange tree", "tollhouse", "original bidwell bar", "historic bidwell", "near belden"],
    things: ["spillway", "weir", "reservoir", "erosion", "Feather River"],
    commonsCategories: ["Category:Oroville Dam", "Category:Lake Oroville"],
    commonsQueries: ["Oroville Dam", "Oroville Dam spillway damage 2017", "Lake Oroville", "Oroville emergency spillway", "Feather River Oroville", "Oroville evacuation 2017", "Oroville spillway repair 2018"],
    nasaQueries: ["Lake Oroville", "Feather River California"],
    locQueries: ["Oroville Dam California", "Feather River canyon", "Lake Oroville"],
    footageQueries: ["concrete spillway chute", "helicopter dropping rocks", "reservoir at a dam", "river below a dam"],
  },
  {
    id: "hoover-dam",
    draws: "dam",
    title: "Hoover Dam",
    aliases: ["hoover dam", "boulder dam", "black canyon dam"],
    year: "1936",
    place: "Black Canyon, Nevada and Arizona",
    mustSay: ["hoover dam", "boulder dam", "black canyon", "boulder city", "six companies", "lake mead", "frank crowe"],
    refuse: ["herbert hoover dike"],
    things: ["arch dam", "diversion tunnel", "cofferdam", "high scaler", "Lake Mead"],
    commonsCategories: ["Category:Hoover Dam", "Category:Construction of Hoover Dam", "Category:Boulder City, Nevada"],
    commonsQueries: ["Hoover Dam construction", "Boulder Dam construction", "Hoover Dam high scalers", "Hoover Dam diversion tunnel", "Six Companies Boulder Dam", "Black Canyon Colorado River 1931", "Boulder City 1932", "Frank Crowe"],
    nasaQueries: [],
    locQueries: ["Boulder Dam construction", "Hoover Dam", "Boulder City Nevada"],
    footageQueries: [],
  },
  {
    id: "golden-gate-bridge",
    draws: "bridge",
    title: "Golden Gate Bridge",
    aliases: ["golden gate bridge", "golden gate strait bridge"],
    year: "1937",
    place: "San Francisco, California",
    mustSay: ["golden gate bridge", "joseph strauss", "joseph b. strauss", "golden gate strait", "fort point", "bridging the golden gate"],
    refuse: ["golden gate park", "golden gate quartet"],
    things: ["suspension bridge", "tower", "main cable", "anchorage", "safety net"],
    commonsCategories: ["Category:Golden Gate Bridge", "Category:Construction of the Golden Gate Bridge"],
    commonsQueries: ["Golden Gate Bridge construction", "Golden Gate Bridge 1937 opening", "Golden Gate Bridge cable spinning", "Joseph Strauss engineer", "Golden Gate Bridge tower 1934", "Golden Gate strait before bridge", "Fort Point San Francisco bridge construction", "Charles Ellis bridge engineer"],
    nasaQueries: [],
    locQueries: ["Golden Gate Bridge construction", "Golden Gate Bridge"],
    footageQueries: [],
  },
  {
    id: "panama-canal",
    draws: "",
    title: "Panama Canal",
    aliases: ["panama canal", "culebra cut", "gatun dam", "gatun locks"],
    year: "1914",
    place: "Panama",
    mustSay: ["panama canal", "culebra", "gatun", "canal zone", "goethals", "gaillard cut", "pedro miguel", "miraflores"],
    refuse: [],
    things: ["locks", "excavation", "steam shovel", "Gatun Lake", "lock gates"],
    commonsCategories: ["Category:Construction of the Panama Canal", "Category:Culebra Cut", "Category:Gatun Locks"],
    commonsQueries: ["Panama Canal construction", "Culebra Cut steam shovel", "Gatun Locks construction", "Gatun Dam", "French Panama canal works", "George Goethals canal", "Panama Canal 1914 first transit", "Panama Canal Zone yellow fever"],
    nasaQueries: [],
    locQueries: ["Panama Canal construction", "Culebra Cut", "Gatun locks"],
    footageQueries: [],
  },
  {
    id: "johnstown-flood",
    draws: "dam",
    title: "Johnstown Flood",
    aliases: ["johnstown", "south fork dam", "conemaugh", "1889 flood"],
    year: "1889",
    place: "Johnstown, Pennsylvania",
    // "South fork" alone is half the rivers of America: the film of 24 Dec wore a Big South Fork camp site, and its bank held Virginia, Oregon and California dams.
    mustSay: ["johnstown", "south fork dam", "south fork hunting", "south fork fishing", "south fork club", "conemaugh", "cambria iron", "woodvale", "clara barton", "lakebed"],
    // Another Johnstown; a 1950s diner postcard and a Civil War handbill that only share the name.
    refuse: ["johnstown, n.y", "johnstown, n. y", "johnstown, new york", "tops diner", "amalgamationists", "conemaugh river lake", "conemaugh river dam"],
    things: ["earthen dam", "spillway", "flood wave", "Stone Bridge", "South Fork club"],
    // Quiet pictures with no person in them (looked at one by one), for the lines that name somebody; a film showed photographs twice.
    picks: [
      ["jf-canal-1845", "https://tile.loc.gov/image-services/iiif/master:pnp:cph:3c30000:3c34000:3c34800:3c34838u/full/!2400,2400/0/default.jpg", "https://www.loc.gov/pictures/item/2004679022/", "1895", [0.085, 0.11, 0.925, 0.87], "The Pennsylvania Canal aqueduct at Johnstown, 1845", "An aqueduct on the old Pennsylvania Canal at Johnstown as it looked in 1845 (print of about 1895).", "G. W. Storm, Library of Congress"],
      ["jf-portage-tunnel", "https://tile.loc.gov/storage-services/master/pnp/habshaer/pa/pa3600/pa3694/photos/131473pu.tif", "https://www.loc.gov/pictures/item/pa3694.photos.131473p/", "1965", [0.04, 0.06, 0.955, 0.935], "Staple Bend Tunnel above Johnstown", "The sealed west portal of the Staple Bend Tunnel of the Allegheny Portage Railroad, on the canal route above Johnstown, photographed for the Historic American Engineering Record.", "Historic American Engineering Record"],
      ["jf-skew-arch", "https://tile.loc.gov/storage-services/master/pnp/habshaer/pa/pa3600/pa3693/photos/142680pu.tif", "https://www.loc.gov/pictures/item/pa3693.photos.142680p/", "1965", [0.17, 0.215, 0.82, 0.79], "Skew Arch Bridge of the Portage Railroad", "The stone Skew Arch Bridge of the Allegheny Portage Railroad, the canal route across the mountains to Johnstown, photographed in 1965.", "Historic American Engineering Record"],
      ["jf-smith-shop", "https://tile.loc.gov/storage-services/master/pnp/habshaer/pa/pa2200/pa2288/photos/356642pu.tif", "https://www.loc.gov/pictures/item/pa2288.photos.356642p/", "1987", [0.025, 0.06, 0.945, 0.94], "Cambria Iron Company blacksmith shop", "The Cambria Iron Company's octagonal blacksmith shop in Johnstown, built about 1864, photographed in 1987.", "Historic American Engineering Record"],
      ["jf-steam-hammer", "https://tile.loc.gov/storage-services/master/pnp/habshaer/pa/pa2200/pa2288/photos/356655pu.tif", "https://www.loc.gov/pictures/item/pa2288.photos.356655p/", "1987", [0.04, 0.055, 0.955, 0.965], "A steam hammer at Cambria Iron", "A five ton steam hammer of about 1885 in the Cambria Iron Company's blacksmith shop, Johnstown, photographed in 1987.", "Historic American Engineering Record"],
      ["jf-axle-forge", "https://tile.loc.gov/storage-services/master/pnp/habshaer/pa/pa3000/pa3029/photos/358221pu.tif", "https://www.loc.gov/pictures/item/pa3029.photos.358221p/", "1987", [0.025, 0.05, 0.945, 0.945], "Forges inside the Cambria Iron works", "Axle forges inside the merchant mill of the Cambria Iron Company in Johnstown, photographed in the 1980s.", "Historic American Engineering Record"],
      ["jf-cambria-stereo", "https://tile.loc.gov/storage-services/master/pnp/stereo/1s00000/1s08000/1s08800/1s08889u.tif", "https://www.loc.gov/pictures/item/2017651294/", "1870", [0.075, 0.07, 0.49, 0.93], "The Cambria Iron Works before the flood", "The Cambria Iron Works in Johnstown seen across the river, a stereograph made between 1860 and 1880.", "W. T. Purviance, Library of Congress"],
      ["jf-cambria-1888", "https://tile.loc.gov/storage-services/master/pnp/cph/3b30000/3b34000/3b34500/3b34502u.tif", "https://www.loc.gov/pictures/item/2002716598/", "1888", [0.01, 0.015, 0.99, 0.985], "The Cambria Iron Works, 1888", "The Cambria Iron Works and Johnstown the year before the flood, a picture copyrighted in 1888.", "Library of Congress"],
      ["jf-stone-bridge-today", "https://tile.loc.gov/storage-services/master/pnp/habshaer/pa/pa3700/pa3723/photos/361971pu.tif", "https://www.loc.gov/pictures/item/pa3723.photos.361971p/", "1999", [0.025, 0.055, 0.93, 0.94], "The stone railroad bridge at Johnstown today", "The Pennsylvania Railroad's stone bridge over the Conemaugh River at Johnstown, its original arches still standing, photographed in 1999.", "Historic American Engineering Record"],
      ["jf-pittsburgh-court", "https://tile.loc.gov/storage-services/master/pnp/habshaer/pa/pa0000/pa0034/photos/132862pu.tif", "https://www.loc.gov/pictures/item/pa0034.photos.132862p/", "1890", [0.1, 0.09, 0.865, 0.94], "The Allegheny County Courthouse, about 1890", "The Allegheny County Courthouse and jail in Pittsburgh, the club's home city, about 1890.", "Historic American Buildings Survey"],
      ["jf-pittsburgh-court-print", "https://tile.loc.gov/storage-services/master/pnp/habshaer/pa/pa0000/pa0034/photos/132861pu.tif", "https://www.loc.gov/pictures/item/pa0034.photos.132861p/", "1888", [0.15, 0.05, 0.895, 0.94], "A print of the Pittsburgh courthouse", "A lithograph of the Allegheny County Courthouse in Pittsburgh, completed in 1888.", "Historic American Buildings Survey"],
      ["jf-sanborn-01", "https://tile.loc.gov/image-services/iiif/service:gmd:gmd382m:g3824m:g3824jm:g3824jm_g077421886:07742_1886-0001/full/pct:40/0/default.jpg", "https://www.loc.gov/item/sanborn07742_001/?sp=1", "1886", [0.03, 0.03, 0.97, 0.97], "Map of Johnstown and its boroughs, 1886", "The index sheet of a fire insurance map of Johnstown and its boroughs between the rivers, February 1886.", "Sanborn Map Company, Library of Congress"],
      ["jf-sanborn-04", "https://tile.loc.gov/image-services/iiif/service:gmd:gmd382m:g3824m:g3824jm:g3824jm_g077421886:07742_1886-0004/full/pct:40/0/default.jpg", "https://www.loc.gov/item/sanborn07742_001/?sp=4", "1886", [0.03, 0.03, 0.97, 0.97], "Main and Locust Streets, Johnstown, 1886", "Fire insurance map of Johnstown around Main and Locust Streets, house by house, 1886.", "Sanborn Map Company, Library of Congress"],
      ["jf-sanborn-06", "https://tile.loc.gov/image-services/iiif/service:gmd:gmd382m:g3824m:g3824jm:g3824jm_g077421886:07742_1886-0006/full/pct:40/0/default.jpg", "https://www.loc.gov/item/sanborn07742_001/?sp=6", "1886", [0.03, 0.03, 0.97, 0.97], "Johnstown's houses by the river, 1886", "Fire insurance map of the closely built houses beside the river in Johnstown, 1886.", "Sanborn Map Company, Library of Congress"],
      ["jf-sanborn-07", "https://tile.loc.gov/image-services/iiif/service:gmd:gmd382m:g3824m:g3824jm:g3824jm_g077421886:07742_1886-0007/full/pct:40/0/default.jpg", "https://www.loc.gov/item/sanborn07742_001/?sp=7", "1886", [0.03, 0.03, 0.97, 0.97], "Main Street and the park, Johnstown, 1886", "Fire insurance map of the shops on Main Street and the park in Johnstown, 1886.", "Sanborn Map Company, Library of Congress"],
      ["jf-sanborn-08", "https://tile.loc.gov/image-services/iiif/service:gmd:gmd382m:g3824m:g3824jm:g3824jm_g077421886:07742_1886-0008/full/pct:40/0/default.jpg", "https://www.loc.gov/item/sanborn07742_001/?sp=8", "1886", [0.03, 0.03, 0.97, 0.97], "Washington Street and the railroad, Johnstown, 1886", "Fire insurance map of Washington Street and the railroad beside the Conemaugh River in Johnstown, 1886.", "Sanborn Map Company, Library of Congress"],
      ["jf-sanborn-10", "https://tile.loc.gov/image-services/iiif/service:gmd:gmd382m:g3824m:g3824jm:g3824jm_g077421886:07742_1886-0010/full/pct:40/0/default.jpg", "https://www.loc.gov/item/sanborn07742_001/?sp=10", "1886", [0.03, 0.03, 0.97, 0.97], "Cambria Iron offices at the river, Johnstown, 1886", "Fire insurance map of the Cambria Iron Company's offices and houses at the Conemaugh River, Johnstown, 1886.", "Sanborn Map Company, Library of Congress"],
      ["jf-sanborn-11", "https://tile.loc.gov/image-services/iiif/service:gmd:gmd382m:g3824m:g3824jm:g3824jm_g077421886:07742_1886-0011/full/pct:40/0/default.jpg", "https://www.loc.gov/item/sanborn07742_001/?sp=11", "1886", [0.03, 0.03, 0.97, 0.97], "Works and houses along the Conemaugh, 1886", "Fire insurance map of the fire brick works and houses along the Conemaugh River, Johnstown, 1886.", "Sanborn Map Company, Library of Congress"],
      ["jf-sanborn-13", "https://tile.loc.gov/image-services/iiif/service:gmd:gmd382m:g3824m:g3824jm:g3824jm_g077421886:07742_1886-0013/full/pct:40/0/default.jpg", "https://www.loc.gov/item/sanborn07742_001/?sp=13", "1886", [0.03, 0.03, 0.97, 0.97], "Mills and a tannery on the Conemaugh, 1886", "Fire insurance map of the woolen mill, flour mill and tannery along the Conemaugh River, Johnstown, 1886.", "Sanborn Map Company, Library of Congress"],
    ],
    commonsCategories: ["Category:Johnstown Flood", "Category:South Fork Dam"],
    commonsQueries: ["Johnstown Flood 1889", "South Fork Dam", "Lake Conemaugh", "Johnstown Pennsylvania 1889", "Stone Bridge Johnstown flood", "South Fork Fishing and Hunting Club", "Johnstown Flood National Memorial", "Conemaugh River"],
    nasaQueries: [],
    locQueries: ["Johnstown Pennsylvania", "South Fork Dam Pennsylvania", "Conemaugh River valley"],
    footageQueries: ["earthen dam embankment", "flood water valley", "19th century American town", "railroad bridge river"],
  },
]);

/**
 * C1: a topic pack as a bank seed. The pack is what the owner writes for a film (title, aliases, place, year,
 * pictures, shot script), so its bank can be harvested without a second hand-written seed; a seed that exists
 * already wins (it carries the harvest queries and `mustSay`). Pure.
 * @param {any} pack
 * @returns {any}
 */
export function bankSeedFromPack(pack) {
  const id = String(pack?.slug ?? pack?.topic ?? "").toLowerCase().trim();
  const script = pack?.shotScript ?? {};
  const places = [pack?.mapPoint?.label, ...(script?.places ?? [])].filter(Boolean).map(String);
  return {
    id,
    title: String(pack?.title ?? script?.title ?? id),
    aliases: [...new Set([id, ...(script?.aliases ?? []), ...(pack?.aliases ?? [])].filter(Boolean).map(String))],
    year: String(pack?.year ?? script?.year ?? ""),
    place: String(pack?.place ?? script?.place ?? places[0] ?? ""),
    things: [...new Set([...(pack?.keyNumbers ?? []).map((/** @type {any} */ k) => k?.text).filter(Boolean).map(String), ...(script?.things ?? [])])].slice(0, 12),
    commonsCategories: (pack?.pictures ?? []).map((/** @type {any} */ p) => p?.categories).flat().filter(Boolean),
    commonsQueries: [String(pack?.title ?? id), ...(script?.aliases ?? [])].filter(Boolean).map(String),
    nasaQueries: [],
    locQueries: [String(pack?.title ?? id)],
    footageQueries: [],
  };
}

/** @param {string} id */
/** Seeds of this run's own film, made from its script (bank-seed-auto.mjs ownSeed): a story nobody prepared has names too. @type {any[]} */
const RUN_SEEDS = [];
/** @param {any} seed */
export function registerSeed(seed) { if (seed?.id && seed?.title && !BANK_TOPICS.some((t) => t.id === seed.id) && !RUN_SEEDS.some((t) => t.id === seed.id)) RUN_SEEDS.push(seed); }
/** Does a record (lower case) carry a name other places share, beside another word of this story? @param {string} own @param {any} seed */
const saysShared = (own, seed) => Boolean(seed?.sharedName && own.includes(seed.sharedName.name) && (seed.sharedName.with ?? []).some((/** @type {string} */ w) => own.includes(w)));

export function topicSeed(id) {
  const key = String(id ?? "").toLowerCase().trim();
  return BANK_TOPICS.find((t) => t.id === key || t.title.toLowerCase() === key) ?? null;
}

/** The words a bank's assets carry, lower case. @param {any} asset */
const NOT_A_SCENE = /\bherbari|\bspecimens? (?:sheet|label|of the)|\b(?:holotype|isotype|lectotype|syntype)\b|\b(?:herd|stud)[ -]?book\b|\b(?:account|animal|cattle) ledger\b/i;

/**
 * A title that says the picture is of remembering, not of the event: a ceremony, or a grid of many events. (25 Dec: 12 of 48 Vajont
 * pictures were soldiers and bands at the 60th anniversary, one a 16-picture montage of the year 1963.) The title only.
 */
const NOT_THE_EVENT = /\b(?:anniversary|commemoration|observance|remembers|montage|collage)\b/i;
/**
 * A drawing of somebody's opinion. The archive says so in the file's categories, not in its title: "Rush Limbaugh on BP's
 * Gulf of Mexico Oil Spill" (category "2010s political cartoons") stood under "is the seal really holding?" (1 Jan 2027).
 */
const CARTOON = /\b(?:political|editorial) cartoons?\b|\bcaricatures? of\b/i;

/** Libraries of made-to-sell pictures and clips. The one list: own-structure.mjs reads it from here. */
export const STOCK_LIBRARY = /\b(?:pixabay|pexels|unsplash|coverr|mixkit|videvo|videezy|shutterstock|istockphoto|gettyimages|freepik|storyblocks)\b/i;

/**
 * Whether a bank asset is this topic's own picture. A topic whose name is shared by other things (a hotel chain, a
 * common word) lists `mustSay`: the asset's OWN record (title, caption, description, source page, categories; never
 * the keywords the builder copies from the seed) must say one of them. A topic without `mustSay` keeps every asset.
 * @param {any} asset @param {any} topic a BANK_TOPICS seed, or its id
 */
export function assetOnTopic(asset, topic) {
  // The owner's library is niche-level: a picture of "a collapsed walkway" is not an event's own photo, and it does not claim to be.
  // It passes the mustSay wall, and never earns bankTrusted (it is never "the event by provenance").
  if (asset?.library === "owner") return true;
  // A specimen sheet or a breeder's ledger that carries the place's name is never the event.
  if (NOT_A_SCENE.test(`${asset?.title ?? ""} ${asset?.caption ?? ""} ${(asset?.categories ?? []).join(" ")}`)) return false;
  // A report page whose "caption" is the middle of a sentence ("clearly shows a tear in ...") is a page of text that mentions the figure.
  if (/archive\.org\/details\/[^/]+\/page\/n\d/.test(String(asset?.sourceUrl ?? "")) && /^\s*[a-z]/.test(String(asset?.caption ?? ""))) return false;
  if (NOT_THE_EVENT.test(String(asset?.title ?? "")) || OFFICIAL_VISIT.test(String(asset?.title ?? ""))) return false;
  if (CARTOON.test(`${asset?.title ?? ""} ${(asset?.categories ?? []).join(" | ")}`)) return false;
  const seed = typeof topic === "string" ? BANK_TOPICS.find((t) => t.id === topic) : topic;
  // A dated picture from before the story's own structure existed is another story of the same place (`since`: a year).
  const dated = Number(/\b(1[6-9]\d\d|20\d\d)\b/.exec(String(asset?.year ?? ""))?.[1] ?? 0);
  if (dated && dated < Number(seed?.since ?? 0)) return false;
  const must = /** @type {string[]} */ (seed?.mustSay ?? []);
  // Files a person looked at and refused for this topic (another river's lock, a painting, a fair): words in their record.
  const refused = /** @type {string[]} */ (seed?.refuse ?? []);
  if (!must.length && !refused.length) return true;
  let page = String(asset?.sourceUrl ?? "");
  try { page = decodeURIComponent(page); } catch { /* a broken escape keeps the raw text */ }
  const own = [asset?.title, asset?.caption, asset?.description, page, ...(asset?.categories ?? [])].filter(Boolean).join(" ").replace(/[_]+/g, " ").toLowerCase();
  if (refused.some((r) => own.includes(String(r).toLowerCase()))) return false;
  // A stock library sells pictures of anywhere: "dry lakebed" drone clips of another continent were 9 of the 14 best moments of
  // the Johnstown film (25 Dec 2026). Its picture is the event only when its record says the event's own name, never by a loose word.
  if (must.length && STOCK_LIBRARY.test(page)) return [seed?.title, ...(seed?.aliases ?? [])].some((n) => n && own.includes(String(n).toLowerCase()));
  // A picture the event's own encyclopedia article shows (scripts/bank-wiki.mjs) need not repeat the name in its file record.
  if (!must.length || asset?.fromArticle === true || must.some((m) => own.includes(String(m).toLowerCase()))) return true;
  // A name other places carry too ("Buffalo Creek" is in ten states): it counts only beside another word of this story (bank-seed-auto.mjs).
  if (saysShared(own, seed)) return true;
  // A place the story shares with everyone who lives there (`placeSays`, whole words): only a dated picture of the period counts.
  const year = Number(/\b(1[6-9]\d\d|20\d\d)\b/.exec(String(asset?.year ?? ""))?.[1] ?? 0);
  return year > 0 && year <= Number(seed?.placeUntil ?? 0) && /** @type {string[]} */ (seed?.placeSays ?? []).some((p) => new RegExp(`\\b${p.toLowerCase()}\\b`).test(own));
}

export function assetText(asset) {
  if (!asset || typeof asset !== "object") return "";
  return [asset.title, asset.caption, asset.description, asset.place, asset.year, ...(asset.keywords ?? []), ...(asset.names ?? []), asset.kind]
    .filter(Boolean).join(" ").toLowerCase();
}

const STOP = new Set("the a an and or of in on at to from with for by as is was were be been are this that these those it its his her their there here after before during over under into out up down new old".split(" "));
/** @param {string} text */
const tokensOf = (text) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}\s'-]/gu, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));

/**
 * How well one bank asset answers one query: the share of the query's words its own record carries,
 * an exact phrase bonus, then the year and the place, then the clip score when the rerank pass gave one.
 * Pure code, so a film without a brain still picks on the words it has.
 * @param {any} asset @param {string} query
 * @returns {number} 0..1
 */
export function bankRelevance(asset, query) {
  const q = String(query ?? "").toLowerCase().trim();
  if (!q) return 0;
  const words = tokensOf(q);
  if (!words.length) return 0;
  const hay = assetText(asset);
  let hit = 0;
  for (const w of words) if (hay.includes(w)) hit += 1;
  // A sentence is twenty words; a bank title is six. Six of the sentence's own words in the
  // picture's record is already a strong answer, so the coverage is measured against the first six.
  const coverage = hit / Math.min(6, words.length);
  const phrase = hay.includes(q) ? 1 : 0;
  const year = asset?.year && q.includes(String(asset.year)) ? 1 : 0;
  const place = asset?.place && q.toLowerCase().includes(String(asset.place).toLowerCase().split(",")[0]) ? 1 : 0;
  let score = 0.75 * Math.min(1, coverage) + 0.12 * phrase + 0.08 * year + 0.05 * place;
  const clip = Number(asset?.clip);
  if (Number.isFinite(clip) && clip >= 0 && clip <= 1) score = 0.6 * score + 0.4 * clip;
  return Math.max(0, Math.min(1, score));
}

/** The kind of media a bank asset is, in the engine's words. @param {any} asset */
export function mediaKindOf(asset) {
  const kind = String(asset?.kind ?? "").toLowerCase();
  if (kind === "footage" || kind === "video" || kind === "ai-clip") return "video";
  return "image";
}

/** The search that asks a bank for every usable picture it holds, not the best few for some words. */
export const BANK_ALL = "wholebankall";

/**
 * The bank's best assets for one query, best first, each with its relevance.
 * `used` skips ids the film already showed (the 10-minute rule is the film's, not the bank's).
 * @param {any[]} assets @param {string} query
 * @param {{ kind?: "image" | "video", limit?: number, min?: number, used?: Set<string> | { has(id: string): boolean } }} [o]
 * @returns {{ asset: any, relevance: number }[]}
 */
export function rankBankAssets(assets, query, o = {}) {
  if (!Array.isArray(assets) || !assets.length) return [];
  const min = Number.isFinite(o.min) ? Number(o.min) : 0;
  const seen = new Set();
  const out = [];
  for (const asset of assets) {
    if (!asset || !qualityOk(asset)) continue;
    if (o.kind && mediaKindOf(asset) !== o.kind) continue;
    const id = asset.id || asset.file || asset.fileUrl;
    if (id && seen.has(id)) continue;
    if (id && o.used?.has(id)) continue;
    const relevance = bankRelevance(asset, query);
    if (relevance < min) continue;
    if (id) seen.add(id);
    out.push({ asset, relevance });
  }
  out.sort((a, b) => b.relevance - a.relevance || Number(b.asset.width ?? 0) - Number(a.asset.width ?? 0));
  return out.slice(0, Math.max(1, Number(o.limit) || 12));
}

// ---------------------------------------------------------------------------------------------------
// Storage: the bank lives in R2 and is read through the Worker (worker/banks-api.mjs).
// ---------------------------------------------------------------------------------------------------

export const DEFAULT_BANK_BASE_URL = "https://ai-x-com.sayedmuntasim3.workers.dev";

/** @param {string} baseUrl */
export const bankIndexUrl = (baseUrl = DEFAULT_BANK_BASE_URL) => `${String(baseUrl).replace(/\/+$/, "")}/api/banks/index.json`;
/** @param {string} topic @param {string} [baseUrl] */
export const bankManifestUrl = (topic, baseUrl = DEFAULT_BANK_BASE_URL) => `${String(baseUrl).replace(/\/+$/, "")}/api/banks/${encodeURIComponent(String(topic))}/manifest.json`;
/** @param {string} topic @param {string} file @param {string} [baseUrl] */
export const bankFileUrl = (topic, file, baseUrl = DEFAULT_BANK_BASE_URL) => `${String(baseUrl).replace(/\/+$/, "")}/api/banks/${encodeURIComponent(String(topic))}/files/${String(file).split("/").map(encodeURIComponent).join("/")}`;

/**
 * The topic whose names a sentence or a film title carries. A bank is only worth asking when it
 * names this film, so the match is on the aliases (the event's own names), never on a mood word.
 * @param {any} index the banks/index.json (or its `topics` array) @param {string} text
 * @returns {{ id: string, title: string, aliases: string[] } | null}
 */
/**
 * The other event a picture's title names, when it is not this film's own: the Hyatt film (run 47316881380)
 * showed Baltimore's 2024 Key Bridge salvage footage over the 1981 walkway lines. Data-driven from BANK_TOPICS,
 * so a new niche or topic needs no code. Returns that event's id, or "".
 * @param {string | null | undefined} title @param {string} filmText the film's topic
 */
export function otherEventOf(title, filmText) {
  const t = ` ${String(title ?? "").toLowerCase().replace(/[_\-–—,.:;()]+/g, " ").replace(/\s+/g, " ")} `;
  if (!t.trim()) return "";
  // "Francis" is also a kind of turbine: the runner of Grand Coulee stood in the St. Francis Dam film (voice 750, 14:01).
  if (/ francis (?:runner|turbine|type|wheel)s? /.test(t) && !/\bfrancis (?:runner|turbine)/i.test(String(filmText ?? ""))) return "francis-turbine";
  const own = topicForQuery(BANK_TOPICS, filmText)?.id ?? "";
  const ownNames = own ? [own, ...(BANK_TOPICS.find((x) => x.id === own)?.aliases ?? [])].map((n) => n.toLowerCase()) : [];
  for (const topic of BANK_TOPICS) {
    if (topic.id === own) continue;
    for (const name of [topic.title, ...(topic.aliases ?? [])]) {
      const n = ` ${String(name).toLowerCase().replace(/[_\-–—,.:;()]+/g, " ").replace(/\s+/g, " ").trim()} `;
      if (n.trim().length < 6 || ownNames.some((o) => o.includes(n.trim()))) continue;
      if (t.includes(n)) return topic.id;
    }
  }
  return "";
}

export function topicForQuery(index, text) {
  const topics = Array.isArray(index) ? index : Array.isArray(index?.topics) ? index.topics : [];
  const t = String(text ?? "").toLowerCase().replace(/\s+/g, " ");
  if (!t.trim() || !topics.length) return null;
  let best = null;
  let bestScore = 0;
  for (const topic of topics) {
    if (topic.id === GENERAL_BANK) continue; // not a story (general-clips.mjs)
    const names = [topic.id, topic.title, ...(topic.aliases ?? [])].filter(Boolean).map((n) => String(n).toLowerCase());
    let score = 0;
    for (const name of names) {
      if (!name || !t.includes(name)) continue;
      // The longer the name, the stronger the evidence: "i-35w" beats "apollo".
      score = Math.max(score, name.length);
    }
    if (score > bestScore) { best = topic; bestScore = score; }
  }
  return best;
}

/** The seed a script speaks of most (at least twice), or null: "built Hoover Dam" once does not make a Teton film a Hoover film. @param {string} text */
export function seedSpokenOf(text) {
  const t = String(text ?? "").toLowerCase();
  let best = null, most = 1;
  for (const seed of BANK_TOPICS) {
    const names = [...new Set([seed.title, ...(seed.aliases ?? [])].map((n) => String(n).toLowerCase()))].sort((a, b) => b.length - a.length);
    const n = (t.match(new RegExp(`\\b(?:${names.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "g")) ?? []).length;
    if (n > most) { best = seed; most = n; }
  }
  return best;
}

const plain = (/** @type {any} */ x) => String(x ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/_+/g, " ").toLowerCase();
/** "Bonnet Carre Spillway" is said as "Bonnet Carre". @param {string} name */
const shortPlace = (name) => plain(name).split(" ").slice(0, -1).join(" ");

/**
 * The other structure of the topic's story (`others`) that a picture shows instead of the topic's own, "" when it is the
 * topic's own. Its picture belongs only under a line that names that place (96 of 132 Old River pictures were Bonnet Carre).
 * @param {any} asset @param {any} topic a BANK_TOPICS seed, or its id
 */
export function placeElsewhere(asset, topic) {
  const seed = typeof topic === "string" ? BANK_TOPICS.find((t) => t.id === topic) : topic;
  const others = /** @type {string[]} */ (/** @type {any} */ (seed)?.others ?? []);
  if (!others.length) return "";
  let page = String(asset?.sourceUrl ?? "");
  try { page = decodeURIComponent(page); } catch { /* a broken escape keeps the raw text */ }
  const said = plain([asset?.title, asset?.caption, asset?.description, page, ...(asset?.categories ?? [])].filter(Boolean).join(" "));
  if ([seed.title, ...(seed.aliases ?? [])].some((/** @type {string} */ n) => said.includes(plain(n)))) return "";
  return others.find((n) => said.includes(shortPlace(n))) ?? "";
}

/**
 * The topic's own moving pictures (the event's film, cut into moments), for the renderer beside the still ones (run/topic-clips.json).
 * @param {any[]} assets @param {string} topicId @returns {any[]}
 */
export function bankClipList(assets, topicId) {
  return (assets ?? []).filter((a) => a?.kind === "footage" && a?.aiGenerated !== true && a?.library !== "owner" && a?.licence !== "QUOTED" && isHandClip(a?.id) && Number(a?.durationSeconds) > 0 && bankLicenceSafe(a) && !placeElsewhere(a, topicId))
    .map((a) => ({ a, r: bankMediaResult(a, { topic: topicId }) })).filter(({ r }) => r.mediaUrl && r.mediaType === "video")
    .map(({ a, r }) => ({ url: r.mediaUrl, still: false, seconds: Number(a.durationSeconds), title: r.title, caption: r.caption, source: "topic-bank", sourcePageUrl: r.sourcePageUrl, creator: r.creator, licence: r.license ?? r.licence?.name ?? null, origin: String(a.source ?? "") }));
}

/**
 * The seed's own hand-picked pictures the built bank does not hold yet, served from the archive's own address, so that a pick is in the
 * next film and not in the one after the nightly build. Only archives that answer a film directly; the others wait for the build.
 * @param {string} topicId @param {any[]} [assets] the bank's manifest assets @returns {any[]}
 */
export function livePicks(topicId, assets = []) {
  const seed = /** @type {any} */ (BANK_TOPICS.find((t) => t.id === topicId));
  const have = new Set((assets ?? []).flatMap((a) => [a?.id, a?.sourceUrl]).filter(Boolean));
  return (seed?.picks ?? []).filter((/** @type {any[]} */ p) => LIVE_ARCHIVES.test(String(p[1])) && !have.has(p[0]) && !have.has(p[2]))
    .map((/** @type {any[]} */ [id, fileUrl, sourceUrl, year, , title, caption, who]) => ({ id, topic: topicId, kind: "photo", title, caption, categories: [seed.title, who], creator: who, credit: who, licence: "PUBLIC-DOMAIN", source: "nist", sourceUrl, fileUrl, year, bankTrusted: true }));
}
const LIVE_ARCHIVES = /^https:\/\/www\.nist\.gov\/sites\/default\/files\/images\//;

/**
 * The topic's pictures as the renderer's fill list (run/topic-bank.json). `photo` marks a real photograph of the event (not a page or
 * figure scanned from an investigation report, source "report-archive"): the fill prefers photographs and opens the film on one.
 * @param {any[]} assets manifest assets, already filtered @param {string} topicId
 */
export function bankFillList(assets, topicId, filmText = "") {
  const film = plain(filmText);
  return [...(assets ?? []), ...livePicks(topicId, assets)].filter((a) => bankLicenceSafe(a) && !bankCaption(a)?.leaveOut).map((a) => ({ a, r: bankMediaResult(a, { topic: topicId }) }))
    .filter(({ r }) => r.mediaUrl && r.mediaType === "image")
    .map(({ a, r }) => ({ elsewhere: placeElsewhere(a, topicId), a, r }))
    // A picture of another structure of the story is left out of a film that never names it, and stands last in one that does.
    .filter(({ elsewhere }) => !elsewhere || !film || film.includes(shortPlace(elsewhere)))
    // So is one of the same kind of thing and not of this story.
    .sort((x, y) => Number(Boolean(x.elsewhere)) - Number(Boolean(y.elsewhere)) || Number(x.a?.kindOnly === true) - Number(y.a?.kindOnly === true))
    .map(({ a, r, elsewhere }) => ({ ...(elsewhere ? { elsewhere } : {}), ...(/** @type {any} */ (r).borrowed ? { borrowed: /** @type {any} */ (r).borrowed } : {}), ...(drawingSays(topicId, r.sourcePageUrl) ? { says: drawingSays(topicId, r.sourcePageUrl) } : {}), url: r.mediaUrl, still: true, title: r.title, caption: r.caption, source: "topic-bank", sourcePageUrl: r.sourcePageUrl, creator: r.creator, licence: r.license ?? r.licence?.name ?? null, ...(r.year ? { year: r.year } : {}), origin: String(a?.source ?? ""), photo: String(a?.source ?? "") !== "report-archive" && a?.smallDocument !== true, document: a?.smallDocument === true, width: r.width, height: r.height }));
}

/**
 * The words a line must say before a bank drawing or hand-picked picture may stand under it (a seed's `figures` or `picks`),
 * or nothing for any other picture.
 * Chosen by likeness alone the blind shear ram stood under "he swam to a rescue boat, got a knife".
 * @param {string} topicId @param {unknown} sourceUrl @returns {string[] | undefined}
 */
export function drawingSays(topicId, sourceUrl) {
  const url = String(sourceUrl ?? "");
  const id = /[#&]figure=([^&]+)$/.exec(url)?.[1];
  const topic = BANK_TOPICS.find((t) => t.id === topicId);
  if (id) return topic?.figures?.find((/** @type {any[]} */ f) => f[0] === id)?.[6];
  return url ? topic?.picks?.find((/** @type {any[]} */ p) => p[2] === url)?.[8] : undefined;
}

/**
 * The index entry a builder writes for one topic, so a reader knows the size before it downloads
 * anything (and so a film can tell a missing bank from an empty one).
 * @param {any} topic @param {any[]} assets @param {string} [updatedAt]
 */
export function bankIndexEntry(topic, assets, updatedAt = new Date().toISOString()) {
  const list = Array.isArray(assets) ? assets : [];
  return {
    id: topic.id,
    title: topic.title,
    aliases: topic.aliases ?? [],
    year: topic.year ?? "",
    place: topic.place ?? "",
    assets: list.length,
    photos: list.filter((a) => mediaKindOf(a) === "image").length,
    footage: list.filter((a) => mediaKindOf(a) === "video").length,
    manifest: `banks/${topic.id}/manifest.json`,
    updatedAt,
  };
}

/** The licence ids the bank builders write (scripts/build-bank.mjs, bank-sources.mjs): every one is free for a YouTube film. Anything else (empty, "CC-BY-SA", "unknown") is not. */
const BANK_SAFE_LICENCES = new Set(["CC0-1.0", "CC-BY", "CC-BY-SA", "PEXELS", "PIXABAY", "OWNER-LIBRARY", "PD", "PDM-1.0", "US-GOV-PD", "PUBLIC-DOMAIN"]);
/** Whether a bank asset carries a licence that is known and safe. A missing or odd licence used to be read as "Public domain". @param {any} asset */
export function bankLicenceSafe(asset) {
  if (rightsOpen(asset?.id)) return false;
  return BANK_SAFE_LICENCES.has(String(asset?.licence ?? asset?.license ?? "").trim().toUpperCase()) || isQuotedClip(asset);
}

/** Licence fields in the engine's shape (documentary-media-fetch.mjs classifyLicense reads these). @param {any} asset */
export function bankLicence(asset) {
  const licence = String(asset?.licence ?? asset?.license ?? "").toUpperCase();
  if (licence === "CC0-1.0") return { license: "CC0 1.0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/", attributionRequired: false };
  if (licence === "CC-BY-SA") return { license: `CC BY-SA ${asset?.licenceVersion ?? "4.0"}`.trim(), licenseUrl: asset?.licenceUrl ?? `https://creativecommons.org/licenses/by-sa/${asset?.licenceVersion ?? "4.0"}/`, attributionRequired: true };
  if (licence === "CC-BY") return { license: `CC BY ${asset?.licenceVersion ?? "4.0"}`.trim(), licenseUrl: asset?.licenceUrl ?? "https://creativecommons.org/licenses/by/4.0/", attributionRequired: true };
  if (licence === "PEXELS") return { license: "Pexels License", licenseUrl: "https://www.pexels.com/license/", attributionRequired: false };
  if (licence === "OWNER-LIBRARY") return { license: "Owner's own library", licenseUrl: "", attributionRequired: false };
  if (licence === "PIXABAY") return { license: "Pixabay Content License", licenseUrl: "https://pixabay.com/service/license-summary/", attributionRequired: false };
  if (licence === "QUOTED") return { license: "Borrowed footage", licenseUrl: "", attributionRequired: true };
  // PD, PDM-1.0, US-GOV-PD, PUBLIC-DOMAIN: the archive's own public-domain statement.
  return { license: "Public domain", licenseUrl: "https://creativecommons.org/publicdomain/mark/1.0/", attributionRequired: false };
}

/** A title that only numbers the file: "Figure 5.6", "KSC-2011-1236", "E69728". */
const NUMBER_TITLE = /^(?:fig(?:ure|\.)?\s*\d[\w.]*(?:\s+[a-z])?|[A-Z]{1,5}[-_ ]?\d[\d_-]*[a-z]?)$/i;

/**
 * What the picture shows, for a file whose title is only a number: the caption's own words, with the number kept. The judges read
 * the title, and "Figure 5.6" says nothing: 4 of 65 Hyatt pictures "named their line" and 21 true photographs of the fallen
 * walkways were refused (run 52975478289). Null when the title already speaks or the caption does not.
 * @param {any} asset @returns {string | null}
 */
export function saysTitle(asset) {
  const title = String(asset?.title ?? "").trim();
  if (!NUMBER_TITLE.test(title)) return null;
  const said = String(asset?.caption ?? "").replace(/\s+/g, " ")
    .replace(/^\s*scope and content:\s*/i, "")
    .replace(/^[A-Z .]+,\s*[A-Z][a-z]+\.\s*[-\u2013\u2014]+\s*/, "") // "CAPE CANAVERAL, Fla. -- "
    .replace(/^[\s\-\u2013\u2014.:]+/, "")
    .replace(/^this (?:photographs?|pictures?|images?|figures?|drawings?) (?:shows?|depicts?|is (?:of )?)\s*/i, "")
    .replace(/^is\s+/i, "").trim();
  if (/^(?:the following information|please, have this description)\b/i.test(said) || said.split(" ").length < 3) return null;
  const first = (/^.{12,}?[a-z)]{2}\.(?=\s|$)/.exec(said)?.[0] ?? said).replace(/\.$/, "");
  const short = first.length <= 120 ? first : first.slice(0, 120).replace(/\s+\S*$/, "");
  return `${short[0].toUpperCase()}${short.slice(1)} (${title})`;
}

/** The names a story goes by: its title, other names, the name it shares and its town. @param {string} topicId */
function ownNamesOf(topicId) {
  const seed = /** @type {any} */ ([...BANK_TOPICS, ...RUN_SEEDS].find((t) => t.id === topicId));
  const town = String(seed?.place ?? "").split(",")[0];
  return [...new Set([seed?.title, ...(seed?.aliases ?? []), seed?.sharedName?.name, town, topicId.replace(/-/g, " ")].map((n) => plain(n).trim()).filter(Boolean))];
}

/** A seed's own hand pick of our own age: a person looked at it and took it as a quiet view, so its date holds it back from no line. @param {string} topicId @param {any} asset */
const quietPick = (topicId, asset) => Number(asset?.year) >= 1950
  && Boolean(/** @type {any} */ (BANK_TOPICS.find((t) => t.id === topicId))?.picks?.some((/** @type {any[]} */ p) => p[2] === asset?.sourceUrl));

/**
 * One bank asset as the engine's MediaResult, so the whole picture path (licence filter, page
 * verifier, ranking, pick) treats it like any other free archive's result.
 * @param {any} asset @param {{ topic: string, baseUrl?: string }} o
 */
export function bankMediaResult(asset, o) {
  const borrowed = asset?.kindOnly === true ? ownNamesOf(String(o.topic ?? asset?.topic ?? "")) : null;
  const hand = bankCaption(asset);
  const topic = String(o.topic ?? asset?.topic ?? "");
  const baseUrl = o.baseUrl ?? DEFAULT_BANK_BASE_URL;
  const file = asset?.file ?? null;
  const href = file ? bankFileUrl(topic, file, baseUrl) : asset?.fileUrl ?? null;
  const thumb = asset?.thumb ? bankFileUrl(topic, asset.thumb, baseUrl) : href;
  return {
    id: `topic-bank:${topic}:${asset?.id ?? file ?? href}`,
    source: "topic-bank",
    mediaType: mediaKindOf(asset),
    title: hand?.title ?? saysTitle(asset) ?? asset?.title ?? asset?.caption ?? topic,
    // The archive's own words about the picture ("side view of one of the collapsed walkways"): a NARA figure's title
    // is only "Figure 5.30 a", so the caption is what proves it is the event (bankTrusted).
    caption: String(hand?.title ?? asset?.caption ?? "").slice(0, 400),
    // The archive's own categories ("Hyatt Regency walkway collapse", a NARA series): provenance the eyes cannot see.
    categories: Array.isArray(asset?.categories) ? asset.categories.map(String).slice(0, 20) : [],
    previewUrl: thumb,
    mediaUrl: href,
    sourcePageUrl: asset?.sourceUrl ?? href ?? "",
    // `credit` is a whole line ("Jane Doe — Title — Wikimedia Commons — CC BY 2.0"), so it never passed as a name and every bank
    // photographer went unnamed. An old asset whose credit is only a name still counts.
    creator: asset?.creator || (/ — | · |\|/.test(String(asset?.credit ?? "")) ? null : asset?.credit) || null,
    ...bankLicence(asset),
    durationSeconds: mediaKindOf(asset) === "video" ? Number(asset?.durationSeconds) || null : null,
    width: Number(asset?.width) || null,
    height: Number(asset?.height) || null,
    bankTopic: topic,
    // When the archive says the picture was made: without it a photograph of the ruins passed as one from before (engine/src/story-time.mjs).
    ...(asset?.year && !quietPick(topic, asset) ? { year: String(asset.year) } : {}),
    // The builder's own verdict on provenance (#233): a report figure or a newspaper page whose own record names
    // the event. Carried through so the eyes are not asked to re-earn it (bankTrusted below).
    bankTrusted: asset?.bankTrusted === true,
    // A picture of the same kind of thing from another place (scripts/build-bank.mjs separateKind): it carries the story's own
    // names, which the line under it must not say (engine/src/bank-lines.mjs offeredTo).
    ...(borrowed ? { borrowed } : {}),
    assetKind: String(asset?.kind ?? ""),
    // An AI illustration of the owner's library: never shown as real archive (owner-library.mjs AI_KIND).
    aiGenerated: asset?.aiGenerated === true || asset?.kind === "ai-illustration" || asset?.kind === "ai-clip",
  };
}

/**
 * A bank picture whose own record names this film's event (its title or a long alias, or a `mustSay` word) is the
 * event by provenance: a 500M-parameter local model answering "does this show the Hyatt Regency walkway collapse?"
 * cannot overrule it (run 47362989695: the local eyes said No to Kansas City and Yes to an oil rig).
 * @param {any} c a candidate (bankMediaResult shape) @param {string} filmText the film's topic
 */
export function bankTrusted(c, filmText) {
  if (c?.source !== "topic-bank") return false;
  const topic = /** @type {any} */ (topicForQuery(BANK_TOPICS, filmText) ?? topicForQuery(RUN_SEEDS, filmText));
  if (!topic || (c.bankTopic && c.bankTopic !== topic.id)) return false;
  const own = `${c.title ?? ""} ${c.caption ?? ""} ${(c.categories ?? []).join(" ")}`.toLowerCase();
  const names = [topic.title, ...(topic.aliases ?? []).filter((a) => String(a).length >= 8)].map((n) => String(n).toLowerCase());
  // The builder already read the item's own record (a report figure's caption, a newspaper's stripped headline)
  // and marked it: that verdict is the provenance, and it is the only way a page or a figure of the day passes.
  if (c.bankTrusted === true) return true;
  const must = /** @type {string[]} */ (topic.mustSay ?? []);
  // A namesake-prone topic needs its mustSay word; any other needs its own name in the record.
  return must.length ? must.some((m) => own.includes(m)) || saysShared(own, topic) : names.some((n) => own.includes(n));
}

/**
 * The topic bank as a media provider, put at the FRONT of the ladder (film-media.mjs
 * mediaProviders). It reads banks/index.json once, picks the topic the query names, then reads
 * that topic's manifest once and ranks its assets. No key, no search cost, no live web call.
 * A missing bank (404) is simply no results: the ladder goes on to the free sources.
 * @param {{ baseUrl?: string, topic?: string, filmText?: string, manifest?: any, index?: any, fetch?: typeof fetch, ttlSeconds?: number, limit?: number }} [o]
 */
export function bankProvider(o = {}) {
  const baseUrl = String(o.baseUrl ?? DEFAULT_BANK_BASE_URL).replace(/\/+$/, "");
  const get = o.fetch ?? fetch;
  const ttl = Number(o.ttlSeconds ?? 3600) * 1000;
  /** @type {Map<string, { at: number, value: any }>} */
  const cache = new Map();
  /** @param {string} url */
  const readJson = async (url) => {
    const hit = cache.get(url);
    if (hit && Date.now() - hit.at < ttl) return hit.value;
    const res = await get(url, { headers: { accept: "application/json" } });
    if (!res.ok) throw Object.assign(new Error(`bank ${res.status}`), { status: res.status });
    const value = await res.json();
    cache.set(url, { at: Date.now(), value });
    return value;
  };
  /** @type {Promise<any> | null} */
  let indexPromise = null;
  const index = async () => {
    if (o.index) return o.index;
    indexPromise ??= readJson(bankIndexUrl(baseUrl)).catch(() => null);
    return indexPromise;
  };
  /** @param {string} topic */
  const manifest = async (topic) => {
    if (o.manifest && (!o.manifest.topic || o.manifest.topic === topic || o.manifest.id === topic)) return o.manifest;
    try {
      return await readJson(bankManifestUrl(topic, baseUrl));
    } catch {
      return null;
    }
  };
  return {
    id: "topic-bank",
    layer: 1,
    kinds: ["image", "video"],
    cacheTtlSeconds: 86_400,
    // A bank is our own stored manifest, not a remote search: a film's hundred shots are not
    // requests anyone has to pace. A small cap would skip shots ("skipped_busy") for no reason.
    rate: { capacity: 600, windowSeconds: 60 },
    /** Which bank this provider can serve for a piece of text (the film topic, or a shot's sentence). @param {string} text */
    async topicOf(text) {
      if (o.topic) return o.topic;
      const idx = await index();
      const found = topicForQuery(idx, text) ?? (o.filmText ? topicForQuery(idx, o.filmText) : null);
      return found?.id ?? null;
    },
    /** @param {string} query @param {"image" | "video"} kind */
    async search(query, kind) {
      // A shot's search ("BOP stack ram") rarely names the event: the film's own topic decides the bank then
      // (Deepwater run 47253377273 used 0 of the bank's 306 pictures because no shot query said "Deepwater").
      const idx = await index();
      const topic = o.topic || topicForQuery(idx, query)?.id || (o.filmText ? topicForQuery(idx, o.filmText)?.id : null) || null;
      if (!topic) return [];
      const bank = await manifest(topic);
      // Built before a seed said `mustSay`, a bank can still hold other places' pictures: they never leave it.
      // An AI illustration serves only a reconstruction / diagram shot, and never a Quran film (owner-library.mjs).
      const quran = isQuranText(`${o.filmText ?? ""} ${query}`);
      const illustrate = wantsIllustration(query) && !quran;
      // Dec 17: the owner's Meta AI clips (ai-clip) were made to fill the film's shots, so they may serve any shot their
      // name matches, not only a reconstruction; each stays marked aiGenerated, never real archive, and is disclosed.
      const assets = (Array.isArray(bank?.assets) ? bank.assets : Array.isArray(bank) ? bank : []).filter((a) => assetOnTopic(a, topic) && (illustrate || (a?.kind === "ai-clip" && !quran) || !(a?.aiGenerated === true || a?.kind === "ai-illustration" || a?.kind === "ai-clip")))
        // A drawing with its own words is seated by them (bank-lines.mjs seatNamedDrawings), never by a search.
        .filter((/** @type {any} */ a) => !drawingSays(topic, a?.sourceUrl));
      if (!assets.length) return [];
      // A hand caption (bank-captions.mjs) is what the picture is ranked by, and one marked left out is not offered.
      const offered = assets.filter((a) => bankLicenceSafe(a) && !bankCaption(a)?.leaveOut).map((a) => { const t = bankCaption(a)?.title; return t ? { ...a, title: t, caption: t } : a; });
      // The whole bank at once (BANK_ALL): the picture step lays every picture of the film's bank beside the searched ones.
      const found = query === BANK_ALL
        ? offered.filter((a) => mediaKindOf(a) === kind && qualityOk(a))
        : rankBankAssets(offered, query, { kind, limit: o.limit ?? 24 }).filter((x) => x.relevance > 0).map((x) => x.asset);
      return found.map((a) => bankMediaResult(a, { topic, baseUrl }));
    },
  };
}

/**
 * Whether a film's topic has a bank already, and what is missing when it does not:
 * the film path asks this first so a new topic can have its bank built before the pictures stage.
 * @param {any} index @param {string} text
 */
export function bankStatus(index, text) {
  const topic = topicForQuery(index, text);
  if (!topic) return { known: false, built: false, topic: null, assets: 0 };
  const assets = Number(topic.assets) || 0;
  return { known: true, built: assets > 0, topic: topic.id, assets };
}

/**
 * Box 1 (file 20): any archive candidate (Wikimedia, LOC, NARA ...) whose OWN record names the event is verified by
 * provenance, the same rule as the bank: its title, caption, description or categories must hold the topic's mustSay
 * phrase (or, for a topic without one, its title or a long alias). Stock footage never passes this way. Pure.
 * @param {any} c @param {string} filmText
 */
export function recordTrusted(c, filmText) {
  if (!c || /^(pixabay|pexels|unsplash|mixkit|coverr|videvo)$/i.test(String(c.source ?? ""))) return false;
  const topic = /** @type {any} */ (topicForQuery(BANK_TOPICS, filmText) ?? topicForQuery(RUN_SEEDS, filmText));
  if (!topic) return false;
  const own = [c.title, c.caption, c.description, ...(Array.isArray(c.categories) ? c.categories : [])].filter(Boolean).join(" ").replace(/[_]+/g, " ").toLowerCase();
  if (!own) return false;
  const must = /** @type {string[]} */ (topic.mustSay ?? []);
  const names = [topic.title, ...(topic.aliases ?? []).filter((a) => String(a).length >= 8)].map((n) => String(n).toLowerCase());
  return must.length ? must.some((m) => own.includes(String(m).toLowerCase())) || saysShared(own, topic) : names.some((n) => own.includes(n));
}
