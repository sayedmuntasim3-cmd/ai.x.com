#!/usr/bin/env node
/**
 * B1 part 2 — build a topic picture bank, BEFORE any film runs.
 *
 *   node scripts/build-bank.mjs --topic deepwater-horizon [--limit 400] [--no-download] [--no-upload]
 *   node scripts/build-bank.mjs --topic all
 *   node scripts/build-bank.mjs --topic challenger --report https://www.ntsb.gov/.../report.pdf
 *
 * Sources, all free and all with their rights recorded per asset:
 *   - Wikimedia Commons: by category and by search; PD, CC0 and CC BY only (share-alike is refused
 *     because the film pipeline refuses -SA for the whole film); exact credit line from the file page.
 *   - NASA Image and Video Library (public domain, no key).
 *   - Library of Congress (only items its own record says are public domain or unrestricted).
 *   - Pexels and Pixabay footage when PEXELS_API_KEY / PIXABAY_API_KEY are set (their own licences).
 *   - Investigation reports (--report): the photos and figures out of the PDF with pdfimages, kept as
 *     public-domain US-government report figures with their page number.
 *
 * The bank is written to banks/<topic>/ (manifest.json + files/) and, unless --no-upload, sent to the
 * studio's R2 through the Worker's bank routes with STUDIO_TOKEN, index last so a reader never sees a
 * half bank. Nothing here touches a film: this is a build step.
 */
import { cleanDvidsKey } from "../engine/src/open-archives-lib.mjs";
import { showsScene } from "../engine/src/bank-lines.mjs";
import { harvestOwnReports } from "./bank-reports.mjs";
import { bankCaption } from "../engine/src/bank-captions.mjs";
import { wrongPlace } from "../engine/src/place-guard.mjs";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { BANK_TOPICS, GENERAL_SEED, DEFAULT_BANK_BASE_URL, assetOnTopic, bankIndexEntry, bankManifestUrl, rightsOpen, bankFileUrl, bankIndexUrl, topicForQuery, MIN_PHOTO_WIDTH, MIN_EVENT_VIDEO_HEIGHT, MIN_VIDEO_HEIGHT, clipRows, isHandClip, bankSeedFromPack, placeElsewhere } from "../engine/src/topic-banks.mjs";
import { largestOfEach, mountBox, pixels, samePairs } from "./same-picture.mjs";
import { REPORT_ARCHIVE, reportFigureAssets } from "../engine/src/archive-report.mjs";
import { logoSource } from "../render/picture-taste.mjs";
import {
  footageCandidate, footageDocs, footageFiles, titleNamesEvent,
  MAX_PICTURE_WIDTH, MAX_SOURCE_BYTES, MAX_UPLOAD_BYTES, archiveSmallFor, categoriesNameEvent, commonsThumbUrl, creditOf, cropImage, fitImage, http, net, parseDvids, parseDvidsAsset,
  parseEuropeana, parseIaFiles, parseIaSearch, parseLocResults, parseNara, parseSmithsonian, probeImage, stripTags, topicQueries, topicRelevant,
  parseCleveland, parseChroniclingAmerica, parseDigitalCommonwealth, parseDigitalNz, parseFlickr, parseNasaSvs, parseNypl, parseRijksRecord, parseWellcome,
} from "./bank-sources.mjs";
import { eyeSims, harvestOwnerLibrary } from "./owner-library-harvest.mjs";
import { LEFT_VIEW, cardKind, greyGrid, pageGrid, printedPage } from "./bank-card.mjs";
import { momentsFromVideos } from "./bank-moments.mjs";
import { BEFORE_MIN, GENERAL_MIN, phaseSearches, knownBefore, generalBefore, phaseCounts } from "./bank-phase.mjs";
import { nameWords, wikiFacts, withWiki } from "./bank-wiki.mjs";
import { KINDS } from "../engine/src/bank-seed-auto.mjs";
import { newspaperCrop, newspaperCropFilter, parseAltoHeadline } from "../engine/src/newspaper-shot.mjs";
import { detectSceneCuts, firstSceneAfter } from "../render/clip-probe.mjs";

const run = promisify(execFile);

/** @param {string[]} argv */
function args(argv) {
  /** @type {Record<string, any>} */
  const o = { topic: "", match: "", limit: 400, download: true, upload: true, out: "banks", base: process.env.BANK_BASE_URL || DEFAULT_BANK_BASE_URL, report: [], perSource: 120, delayMs: 250, source: "", concurrency: 6, minutes: 60, reports: true, grow: true, most: 0, saveEveryMs: 30_000, sent: new Set(), replaced: new Set(), stopNow: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--topic") o.topic = argv[++i] ?? "";
    else if (a === "--match") o.match = argv[++i] ?? "";
    else if (a === "--pack") o.pack = argv[++i] ?? "";
    else if (a === "--seed-file") o.seedFile = argv[++i] ?? "";
    else if (a === "--limit") o.limit = Number(argv[++i]);
    else if (a === "--out") o.out = argv[++i] ?? "banks";
    else if (a === "--base") o.base = argv[++i] ?? o.base;
    else if (a === "--report") o.report.push(argv[++i]);
    else if (a === "--per-source") o.perSource = Number(argv[++i]);
    else if (a === "--source") o.source = argv[++i] ?? "";
    else if (a === "--concurrency") o.concurrency = Number(argv[++i]);
    else if (a === "--save-every") o.saveEveryMs = Number(argv[++i]) * 1000;
    else if (a === "--minutes") o.minutes = Number(argv[++i]);
    else if (a === "--no-download") o.download = false;
    else if (a === "--no-upload") o.upload = false;
    else if (a === "--no-owner-library") o.ownerLibrary = false;
    else if (a === "--only") o.only = argv[++i] ?? "";
    else if (a === "--library-folder") (o.libraryFolders ??= []).push(argv[++i] ?? "");
    else if (a === "--no-report") o.reports = false;
    else if (a === "--fresh") o.grow = false;
    else if (a === "--most") o.most = Number(argv[++i]);
    else if (a === "--help" || a === "-h") o.help = true;
  }
  // Downloads stop this many minutes after the start, so the upload still fits in the job's 90 minutes.
  o.deadline = o.minutes > 0 ? Date.now() + o.minutes * 60_000 : Infinity;
  // A short harvest (the film's own, 4 minutes) asks sources for half its time and downloads in the other half.
  o.searchDeadline = o.minutes > 0 && o.minutes <= 10 ? Date.now() + o.minutes * 30_000 : Infinity;
  return o;
}

const HELP = `build-bank: harvest a topic's picture bank.

  --topic <id,id|all>  ${BANK_TOPICS.map((t) => t.id).join(", ")}
  --match "<text>"     the bank for a film's topic, by the event it names (a film calls it this way)
  --pack <slug>        harvest a topic pack's own bank (engine/data/topic-packs/<slug>.json)
  --limit <n>          most assets kept per topic (default 400)
  --out <dir>          where the bank is written (default banks/)
  --base <url>         the studio origin for uploads and file URLs
  --report <pdf url>   extract report figures too (needs pdfimages)
  --no-report          skip the official investigation reports of this topic
  --per-source <n>     most results asked of each source per query (default 120)
  --source <id>        keep one source only (commons, nasa, loc, chronicling-america, nara, dvids, smithsonian, europeana, archive-org, nypl, digital-commonwealth, flickr, nasa-svs, cleveland, rijksmuseum, wellcome, digitalnz, stock, report)
  --concurrency <n>    downloads at once (default 6)
  --minutes <n>        stop downloading this many minutes after the start; what finished is uploaded (default 60)
  --no-download        manifest only, no files
  --no-upload          local only
  --fresh              build from nothing: the stored bank is replaced, not grown
  --most <n>           most assets a grown bank holds (default 1000 for a film topic, the --limit for the rest)
`;

const sleep = (/** @type {number} */ ms) => net.sleep(ms);

/**
 * The licence a Commons file's own metadata states, in the bank's vocabulary, or null when a film may not use it.
 * @param {any} meta extmetadata
 */
function commonsLicence(meta) {
  const short = stripTags(meta?.LicenseShortName?.value);
  const code = stripTags(meta?.License?.value).toLowerCase();
  const text = `${short} ${code}`;
  if (/cc[ -]?by[ -]?(?:sa[ -]?)?(nc|nd)|noncommercial|no[ -]?deriv/i.test(text)) return null;
  // Share-alike with credit since the owner's 28 Dec decision (the Deepwater bank refused 49 such pictures); ZUPONA_SHARE_ALIKE=off refuses it.
  if (/cc[ -]?by[ -]?sa|share[ -]?alike/i.test(text)) {
    if (process.env.ZUPONA_SHARE_ALIKE === "off") return null;
    const v = /(\d(?:\.\d)?)/.exec(short) ?? /by-sa-(\d(?:\.\d)?)/.exec(code);
    return { licence: "CC-BY-SA", licenceVersion: v?.[1] ?? "4.0" };
  }
  if (/^cc0|cc[ -]?zero/i.test(text)) return { licence: "CC0-1.0" };
  if (/public domain|^pd\b|no known restrictions|\bpd-|pd-[a-z]/i.test(text)) return { licence: "PUBLIC-DOMAIN" };
  const by = /^cc[ -]?by[ -]?(\d(?:\.\d)?)?/i.exec(short) ?? /\bcc-by-(\d(?:\.\d)?)/i.exec(code);
  if (by) return { licence: "CC-BY", licenceVersion: by[1] ?? "4.0" };
  return null;
}

/** @param {string} file */
async function exists(file) {
  try { await stat(file); return true; } catch { return false; }
}

/**
 * Wikimedia Commons: category members and searches, photos and footage. Rights from the file page.
 * @param {any} topic @param {any} o @param {any} stats
 */
async function harvestCommons(topic, o, stats, articleImages = []) {
  /** @type {any[]} */
  const found = [];
  const seenSha = new Set();
  const seenTitle = new Set();
  // The wall's own phrases name the topic too: every "Los Angeles Aqueduct" file of the St. Francis film was refused without them.
  // A generic kind word ("suspension bridge") of a script-made seed is not a name.
  const generic = new Set(KINDS.flatMap((k) => k.must));
  const strongNames = [topic.title, ...(topic.aliases ?? []), ...(topic.mustSay ?? []).filter((/** @type {string} */ m) => !generic.has(m)), ...(topic.placeSays ?? [])].map((n) => String(n).toLowerCase()).filter((n) => n.length >= 8);
  /**
   * @param {any} page
   * @param {boolean} [requireMatch] true for a category member: a Commons category tree also holds
   *   the albums of everyone connected to the event (a marine biologist's fish, a meeting expo), and
   *   only a member whose own record names the event is the event.
   */
  /** Why a Commons file was refused, kept for the log: which event pictures a rule turns away (D1: Hyatt had 154 candidates and kept 4). */
  const sample = (/** @type {string} */ kind, /** @type {any} */ page, /** @type {string} */ detail) => { (stats.samples ??= []).push({ kind, title: String(page?.title ?? "").replace(/^File:/, "").slice(0, 90), detail: String(detail ?? "").slice(0, 60) }); };
  const take = (page, requireMatch = false, fromArticle = false) => {
    const info = page?.imageinfo?.[0];
    if (!info || !info.url) return;
    if (seenTitle.has(page.title)) return;
    const meta = info.extmetadata ?? {};
    const lic = commonsLicence(meta);
    if (!lic) { stats.refusedLicence += 1; sample("licence", page, stripTags(meta.LicenseShortName?.value) || stripTags(meta.UsageTerms?.value)); return; }
    const mime = String(info.mime ?? "");
    const isVideo = mime.startsWith("video/");
    const isImage = mime.startsWith("image/") && !/svg|tiff?$/.test(mime);
    if (!isVideo && !isImage) { stats.refusedKind += 1; return; }
    const ownText = `${String(page.title ?? "")} ${stripTags(meta.ObjectName?.value)} ${stripTags(meta.ImageDescription?.value)} ${stripTags(meta.Categories?.value)}`.toLowerCase();
    if (requireMatch && !strongNames.some((n) => ownText.includes(n))) { stats.refusedUnrelated += 1; sample("unrelated", page, "category member that does not name the event"); return; }
    // W10d: a file whose own words name another city or state than the topic's (the Hyatt in Columbus) is not this event.
    if (wrongPlace({ title: String(page.title ?? ""), caption: stripTags(meta.ImageDescription?.value), description: stripTags(meta.ObjectName?.value) }, `${topic.title} ${topic.place ?? ""}`).wrong) { stats.refusedUnrelated += 1; return; }
    const title = stripTags(meta.ObjectName?.value) || String(page.title ?? "").replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ");
    if (logoSource({ title, id: page.title, url: info.descriptionurl })) { stats.refusedLogo += 1; return; }
    // A screenshot of a viewer or a map application is not a picture of the event (2 of 60 in the
    // first Deepwater sheet were NOAA SOSx screenshots with a toolbar around the photo).
    if (/watermark|logo of|screenshot|screen capture|\bSOSx\b/i.test(`${title} ${stripTags(meta.ImageDescription?.value)} ${stripTags(meta.Categories?.value)}`)) { stats.refusedLogo += 1; return; }
    const sha = String(info.sha1 ?? "");
    if (sha && seenSha.has(sha)) { stats.refusedDuplicate += 1; return; }
    const width = Number(info.width) || 0;
    const height = Number(info.height) || 0;
    const yearGuess = (/\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(stripTags(meta.DateTimeOriginal?.value)) ?? [])[1] ?? "";
    const archiveSmall = !isVideo && width < MIN_PHOTO_WIDTH && archiveSmallFor(yearGuess, width);
    // A small free picture whose OWN record names the event (a Commons diagram of the collapse, 333-480 px) is kept as a document figure: the
    // film shows it framed on a page behind it, never filling the screen (render/picture-taste.mjs). Never a small photograph of something else.
    const smallDocument = !isVideo && !archiveSmall && width >= 320 && width < MIN_PHOTO_WIDTH && strongNames.some((n) => ownText.includes(n));
    // A video whose own record names the event is the event moving: kept from 480 lines, like a hand-picked moment (Deepwater's
    // Commons videos of the rig and the spill were refused at 480 and 640x360 on 28 Dec while 113 of a film's 152 clips were stock).
    const eventVideo = isVideo && height >= MIN_EVENT_VIDEO_HEIGHT && height < MIN_VIDEO_HEIGHT && strongNames.some((n) => ownText.includes(n));
    if (isVideo ? height < MIN_VIDEO_HEIGHT && !eventVideo : width < MIN_PHOTO_WIDTH && !archiveSmall && !smallDocument) { stats.refusedSmall += 1; sample("small", page, `${width}x${height}`); return; }
    // The photo is taken at 1920 px wide (a 4K original is not needed for a 1080p film and costs
    // requests and disk); a smaller original stays its own size. The width kept is the width served.
    const thumb = isImage ? (width > MAX_PICTURE_WIDTH && info.thumburl ? String(info.thumburl).split("?")[0] : commonsThumbUrl(String(info.url))) : null;
    // A big original is served as its 1920 px thumb; a small original that is over the file cap still has a thumb to fall back to.
    const served = isImage && width > MAX_PICTURE_WIDTH ? { url: thumb || String(info.url), width: MAX_PICTURE_WIDTH, height: Math.round((height * MAX_PICTURE_WIDTH) / width) } : { url: String(info.url), width, height };
    const thumbCandidates = isImage ? [thumb, commonsThumbUrl(String(info.url), 1280), String(info.url)].filter((u) => u && u !== served.url) : [];
    if (sha) seenSha.add(sha);
    seenTitle.add(page.title);
    const credit = creditOf(stripTags(meta.Artist?.value), stripTags(meta.Credit?.value), "Wikimedia Commons", lic.licence === "CC-BY" ? `CC BY ${lic.licenceVersion ?? "4.0"}` : lic.licence === "CC-BY-SA" ? `CC BY-SA ${lic.licenceVersion ?? "4.0"}` : "");
    const year = (/\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(stripTags(meta.DateTimeOriginal?.value)) ?? [])[1] ?? "";
    found.push({
      id: sha ? sha.slice(0, 16) : `commons-${found.length}`,
      topic: topic.id,
      kind: isVideo ? "footage" : "photo",
      ...(eventVideo ? { eventVideo: true } : {}),
      title,
      caption: stripTags(meta.ImageDescription?.value).slice(0, 400),
      // The file's own Commons categories ("A|B|C"): what tells the event's own photo from a namesake (mustSay).
      categories: stripTags(meta.Categories?.value).split("|").map((c) => c.trim()).filter(Boolean).slice(0, 20),
      credit,
      creator: stripTags(meta.Artist?.value).slice(0, 160) || null,
      licence: lic.licence,
      licenceVersion: lic.licenceVersion,
      licenceUrl: lic.licence === "CC-BY" ? `https://creativecommons.org/licenses/by/${lic.licenceVersion ?? "4.0"}/` : lic.licence === "CC-BY-SA" ? `https://creativecommons.org/licenses/by-sa/${lic.licenceVersion ?? "4.0"}/` : "https://creativecommons.org/publicdomain/mark/1.0/",
      source: "wikimedia",
      sourceUrl: String(info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`),
      fileUrl: served.url,
      fileCandidates: thumbCandidates,
      width: served.width,
      height: served.height,
      durationSeconds: isVideo ? Number(info.duration) || null : null,
      year: year || (/2010|2011/.test(title) ? topic.year : ""),
      place: /\bgulf|louisiana|alabama|mississippi|texas\b/i.test(title) ? topic.place : "",
      keywords: [...new Set([topic.title, ...(topic.aliases ?? []), ...(topic.things ?? []), ...title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3)].slice(0, 30))],
      names: (topic.aliases ?? []).filter((a) => title.toLowerCase().includes(a)),
      // Box 3: the file's own Commons categories or archive series name the event (the film's eyes are not asked to re-earn it).
      bankTrusted: categoriesNameEvent(topic, stripTags(meta.Categories?.value).split("|")),
      sha1: sha || null,
      archiveSmall,
      ...(smallDocument ? { smallDocument: true } : {}),
      bytes: Number(info.size) || null,
      ...(fromArticle ? { fromArticle: true, bankTrusted: true } : {}),
    });
  };
  const PROPS = "prop=imageinfo&iiprop=url|size|mime|sha1|extmetadata&iiurlwidth=1920&iilimit=1&iiextmetadatafilter=LicenseShortName|License|Artist|Credit|ImageDescription|ObjectName|DateTimeOriginal|Categories";
  const API = "https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2";
  /** Read every page of one generator query (the API stops at 500 results and hands back a continuation). @param {string} first @param {string} label */
  const pagesOf = async (first, label, requireMatch = false, fromArticle = false) => {
    let cont = "";
    // imageinfo is only filled for 50 titles per request, so every request asks for 50 and follows the continuation.
    for (let page = 0; page < 10; page += 1) {
      const url = `${first}${cont ? `&${cont}` : ""}`;
      try {
        const res = await http(url, {}, { attempts: 5 });
        if (!res.ok) { stats.errors.push(`${label}: ${res.status}`); return; }
        const data = await res.json();
        for (const p of data?.query?.pages ?? []) take(p, requireMatch, fromArticle);
        if (!data?.continue) return;
        cont = Object.entries(data.continue).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&");
      } catch (error) { stats.errors.push(`${label}: ${error.message}`); return; }
      await sleep(o.delayMs);
    }
  };
  // A category tree holds people connected to the event, and their own upload streams (a marine
  // biologist's Flickr fish, a meeting expo): those are not the event. A subcategory is crawled
  // only when its name shares a word with the topic itself.
  const topicWords = [...new Set([topic.title, ...(topic.aliases ?? []), ...(topic.things ?? []), topic.place ?? ""]
    .join(" ").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 4))];
  /** @param {string} title */
  const relatedCategory = (title) => {
    const t = String(title).toLowerCase();
    return topicWords.some((w) => t.includes(w));
  };
  /** One level of subcategories: a spill's category is mostly subcategories (satellite pictures, response, beaches). @param {string} cat */
  const subcatsOf = async (/** @type {string} */ cat, own = false) => {
    try {
      const res = await http(`${API}&list=categorymembers&cmtitle=${encodeURIComponent(cat)}&cmtype=subcat&cmlimit=100`);
      if (!res.ok) return [];
      const data = await res.json();
      return (data?.query?.categorymembers ?? []).map((m) => String(m.title)).filter((t) => t.startsWith("Category:") && (own || relatedCategory(t)));
    } catch (error) { stats.errors.push(`commons subcategories ${cat}: ${error.message}`); return []; }
  };
  /**
   * Box 3: the whole category tree, recursive (breadth first, depth 4, 60 categories at most). Everything under a
   * category that itself names the event is the event's own; under any other root a subcategory is crawled only when
   * its name shares a word with the topic (the upload-stream rule above).
   */
  const crawled = new Set();
  /** @param {string} root */
  const crawlTree = async (root) => {
    /** @type {{ cat: string, depth: number, own: boolean }[]} */
    const queue = [{ cat: root, depth: 0, own: categoriesNameEvent(topic, [root.replace(/^Category:/, "")]) }];
    while (queue.length && crawled.size < 60) {
      const { cat, depth, own } = /** @type {any} */ (queue.shift());
      if (crawled.has(cat)) continue;
      crawled.add(cat);
      await pagesOf(`${API}&generator=categorymembers&gcmtitle=${encodeURIComponent(cat)}&gcmtype=file&gcmlimit=50&${PROPS}`, `commons category ${cat}`, true);
      if (depth >= 4) continue;
      for (const sub of await subcatsOf(cat, own)) queue.push({ cat: sub, depth: depth + 1, own });
      await sleep(o.delayMs);
    }
  };
  // First the article's own pictures, so a later search that finds one of them again keeps this record.
  for (let i = 0; i < articleImages.length; i += 50) {
    await pagesOf(`${API}&titles=${articleImages.slice(i, i + 50).map((t) => encodeURIComponent(t)).join("|")}&${PROPS}`, "article pictures", false, true);
    await sleep(o.delayMs);
  }
  for (const cat of topic.commonsCategories ?? []) await crawlTree(cat);
  const curated = new Set(topic.commonsQueries ?? []);
  for (const q of [...curated, ...topicQueries(topic).filter((x) => !curated.has(x))].slice(0, 12)) {
    // A query that is not in the seed's own list must name the event in the file's own record.
    await pagesOf(`${API}&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrnamespace=6&gsrlimit=50&${PROPS}`, `commons search "${q}"`, !curated.has(q));
    await sleep(o.delayMs);
  }
  return found;
}

/**
 * Every file of one NASA item, its mp4s first in the order a film can use them: the original, then the
 * large (1080) cut, then the small one. NASA's asset host names them `~orig`, `~large`, `~small` and
 * `~preview`, and the bank's own file limit decides which of them is actually kept.
 * @param {string} nasaId
 * @returns {Promise<string[]>}
 */
async function nasaVideoFiles(nasaId) {
  const res = await http(`https://images-api.nasa.gov/asset/${encodeURIComponent(nasaId)}`);
  if (!res.ok) return [];
  const data = await res.json();
  const rank = (/** @type {string} */ url) => (/~orig\./.test(url) ? 0 : /~large\./.test(url) ? 1 : /~small\./.test(url) ? 2 : /~preview\.|~mobile\./.test(url) ? 3 : 4);
  return (data?.collection?.items ?? [])
    .map((/** @type {any} */ i) => String(i?.href ?? ""))
    .filter((url) => /\.(mp4|mov)$/i.test(url))
    .sort((a, b) => rank(a) - rank(b));
}

/**
 * NASA Image and Video Library: public domain, no key. The search API returns the collection page of
 * each result, whose first image link is the asset we download and size ourselves.
 *
 * ADD-ON §7 needs real motion from a US federal archive, and NASA's library is one: a satellite pass
 * over the Gulf slick is footage, not a still with a zoom. Videos are harvested beside the photographs,
 * under the same public-domain licence, so the film's picture ladder can take a clip instead of a photo.
 * @param {any} topic @param {any} o @param {any} stats
 */
async function harvestNasa(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  for (const q of topic.nasaQueries ?? []) {
    try {
      const res = await http(`https://images-api.nasa.gov/search?q=${encodeURIComponent(q)}&media_type=image&page_size=40`);
      if (!res.ok) { stats.errors.push(`nasa "${q}": ${res.status}`); continue; }
      const data = await res.json();
      for (const item of data?.collection?.items ?? []) {
        const d = item?.data?.[0];
        if (!d?.nasa_id) continue;
        const text = `${d.title ?? ""} ${d.description ?? ""}`;
        // NASA's own rule does not cover a third party's picture inside its library.
        if (/©|\(c\)|copyright|courtesy|getty|reuters|associated press|spacex|\besa\b|jaxa/i.test(text)) { stats.refusedLicence += 1; continue; }
        if (logoSource({ title: d.title, id: d.nasa_id, url: item.href })) { stats.refusedLogo += 1; continue; }
        const year = (/\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(String(d.date_created ?? "")) ?? [])[1] ?? "";
        found.push({
          id: String(d.nasa_id), topic: topic.id, kind: "photo",
          title: stripTags(d.title) || String(d.nasa_id),
          caption: stripTags(d.description).slice(0, 400),
          credit: creditOf("NASA", d.center ? `${d.center}` : "", "public domain"),
          creator: "NASA",
          licence: "US-GOV-PD",
          licenceUrl: "https://www.nasa.gov/nasa-brand-center/images-and-media/",
          source: "nasa",
          sourceUrl: `https://images.nasa.gov/details-${encodeURIComponent(d.nasa_id)}`,
          // The NASA asset host serves sized copies under a predictable name; ~large is 1920 px wide.
          fileUrl: `https://images-assets.nasa.gov/image/${encodeURIComponent(d.nasa_id)}/${encodeURIComponent(d.nasa_id)}~large.jpg`,
          width: null, height: null, durationSeconds: null,
          year, place: /\bgulf|mexico\b/i.test(text) ? topic.place : "",
          keywords: [...new Set([topic.title, ...(d.keywords ?? []), ...String(d.title ?? "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3)])].slice(0, 30),
          names: (topic.aliases ?? []).filter((a) => text.toLowerCase().includes(a)),
          archiveSmall: false,
        });
      }
    } catch (error) { stats.errors.push(`nasa "${q}": ${error.message}`); }
    await sleep(o.delayMs);
    // Real motion from the same federal archive (§7): the library's video collection, not its stills.
    try {
      const res = await http(`https://images-api.nasa.gov/search?q=${encodeURIComponent(q)}&media_type=video&page_size=25`);
      if (!res.ok) { stats.errors.push(`nasa video "${q}": ${res.status}`); continue; }
      const data = await res.json();
      for (const item of data?.collection?.items ?? []) {
        const d = item?.data?.[0];
        if (!d?.nasa_id) continue;
        const text = `${d.title ?? ""} ${d.description ?? ""}`;
        // NASA's own rule does not cover a third party's film inside its library.
        if (/©|\(c\)|copyright|courtesy|getty|reuters|associated press|\besa\b|jaxa/i.test(text)) { stats.refusedLicence += 1; continue; }
        const files = await nasaVideoFiles(String(d.nasa_id)).catch(() => []);
        if (!files.length) { stats.errors.push(`nasa video ${d.nasa_id}: no mp4 file`); continue; }
        found.push({
          id: String(d.nasa_id), topic: topic.id, kind: "footage",
          title: stripTags(d.title) || String(d.nasa_id),
          caption: stripTags(d.description).slice(0, 400),
          credit: creditOf("NASA", d.center ? `${d.center}` : "", "public domain"),
          creator: "NASA",
          licence: "US-GOV-PD",
          licenceUrl: "https://www.nasa.gov/nasa-brand-center/images-and-media/",
          source: "nasa",
          sourceUrl: `https://images.nasa.gov/details-${encodeURIComponent(d.nasa_id)}`,
          fileUrl: files[0],
          fileCandidates: files.slice(1),
          // A federal clip is minutes long: the bank keeps a 8 s, 720p cut of it (fetchExcerpt).
          excerptSeconds: EXCERPT_SECONDS,
          excerptAt: 0,
          width: null, height: null, durationSeconds: null,
          year: (/\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(String(d.date_created ?? "")) ?? [])[1] ?? "",
          place: /\bgulf|mexico\b/i.test(text) ? topic.place : "",
          keywords: [...new Set([topic.title, ...(d.keywords ?? []), ...String(d.title ?? "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3)])].slice(0, 30),
          names: (topic.aliases ?? []).filter((a) => text.toLowerCase().includes(a)),
          archiveSmall: false,
        });
      }
    } catch (error) { stats.errors.push(`nasa video "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/**
 * Library of Congress through its JSON API: the photo collection (`/photos/`) and the HABS/HAER/HALS
 * collection (buildings, bridges, dams: measured drawings and photographs, US government work).
 * Only items whose own record says public domain or no known restrictions. A slow or 503 answer is
 * retried with backoff (the library asks for slow clients); IIIF 1920 px renditions come first.
 * @param {any} topic @param {any} o @param {any} stats
 */
export async function harvestLoc(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  const PHOTOS = "https://www.loc.gov/photos/?";
  const HABS = "https://www.loc.gov/collections/historic-american-buildings-landscapes-and-engineering-records/?";
  const queries = [...new Set([...(topic.locQueries ?? []), ...topicQueries(topic, 4)])].slice(0, 7);
  // One request a query: the `at=results` listing already carries each item's own rights (item.rights_advisory). Asking every item
  // for its record (20 more requests a query) went over the 20-a-minute limit, and loc.gov then answers nothing for an hour.
  const asks = [...queries.map((q) => [PHOTOS, q]), ...queries.slice(0, 3).map((q) => [HABS, q])];
  for (const [base, q] of asks) {
    try {
      const res = await http(`${base}q=${encodeURIComponent(q)}&fo=json&c=100&at=results`, {}, { timeoutMs: 60_000, attempts: 2 });
      // A block is a 429 or a CAPTCHA page: asking on only makes it longer.
      if (res.status === 429 || res.status === 403) { stats.errors.push(`loc "${q}": ${res.status}, blocked for now; loc.gov is not asked again in this build`); break; }
      if (!res.ok) { stats.errors.push(`loc "${q}": ${res.status}`); continue; }
      const data = await res.json().catch(() => null);
      if (!data) { stats.errors.push(`loc "${q}": not JSON (a CAPTCHA page); loc.gov is not asked again in this build`); break; }
      const results = (data.results ?? []).filter((r) => r?.image_url && /^https?:\/\/www\.loc\.gov\/(item|resource)\//.test(String(r.url ?? r.id ?? "")));
      for (const r of results) {
        r.rights_advisory = r.item?.rights_advisory ?? r.rights_advisory ?? "";
        r.rights_information = r.item?.rights_information ?? r.rights_information ?? "";
        r.description = [].concat(r.description ?? [], r.item?.summary ?? []);
      }
      found.push(...parseLocResults({ results }, topic, stats, logoSource));
    } catch (error) { stats.errors.push(`loc "${q}": ${error.message}`); }
  }
  return found;
}

/** The newspaper search and its page reading together. */
export const NEWSPAPER_MS = 6 * 60_000;

/**
 * The papers of the day (BIG-10 Part 1): front pages from the Library of Congress's Chronicling America
 * collection for the event's year, cut to the headline that names it. Free, no key, public domain to 1963.
 * Each page's own ALTO OCR is read for the headline and its box (`engine/src/newspaper-shot.mjs`); a page
 * whose OCR cannot be read is kept whole and reported, never guessed at. The close-up is cut at download
 * time (`fetchAsset`), so the bank holds the newspaper shot itself and the film's ordinary slow push lands
 * on the words, masthead and date line still in frame.
 * @param {any} topic @param {any} o @param {any} stats
 */
export async function harvestNewspapers(topic, o, stats) {
  const year = String(topic.year ?? "").slice(0, 4);
  if (!/^(1[89]\d\d|20[0-2]\d)$/.test(year)) { stats.errors.push("newspapers: the topic has no year, skipped"); return []; }
  /** @type {any[]} */
  const found = [];
  const queries = [...new Set([...(topic.newspaperQueries ?? []), ...topicQueries(topic, 4)])].slice(0, 4);
  const BASE = "https://www.loc.gov/collections/chronicling-america/";
  // Four queries name the same page often: it is kept once, and its OCR is read once.
  const seen = new Set();
  let pagesRead = 0;
  // 25 Dec: a slow loc.gov held this search 22 and 24 minutes and the downloads were cut at the deadline. What was read is kept.
  const ends = Date.now() + (o.newspaperMs ?? NEWSPAPER_MS);
  for (const q of queries) {
    if (Date.now() >= ends) { stats.errors.push(`newspapers: its ${Math.round((o.newspaperMs ?? NEWSPAPER_MS) / 60_000)} minutes are used, "${q}" not asked`); break; }
    try {
      const url = `${BASE}?q=${encodeURIComponent(q)}&dates=${year}/${year}&fo=json&c=25&at=results`;
      const res = await http(url, {}, { timeoutMs: 45_000, attempts: 4 });
      if (!res.ok) { stats.errors.push(`newspapers "${q}": ${res.status}`); continue; }
      for (const c of parseChroniclingAmerica(await res.json(), topic, stats)) {
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        if (pagesRead < 30 && c.ocrUrl && Date.now() < ends) {
          pagesRead += 1;
          try {
            const ocr = await http(String(c.ocrUrl), {}, { timeoutMs: 45_000, attempts: 2 });
            const alto = ocr.ok ? parseAltoHeadline(await ocr.text()) : null;
            if (alto) {
              c.headline = alto.headline;
              c.headlineBox = alto.box;
              c.caption = [(c.caption || ""), alto.headline].filter(Boolean).join(" — ").slice(0, 400);
              c.title = `${c.newspaperName}, ${c.newspaperDate}: “${alto.headline}”`.slice(0, 300);
              // The page names the event in its own headline: that is the trust the eyes are not asked to re-earn (#233).
              c.bankTrusted = topicRelevant(topic, `${c.title} ${c.caption}`);
            } else stats.errors.push(`newspapers OCR ${c.ocrUrl}: no headline read`);
          } catch (error) { stats.errors.push(`newspapers OCR ${c.ocrUrl}: ${error instanceof Error ? error.message : error}`); }
          await sleep(o.delayMs);
        }
        if (!c.bankTrusted && !c.headline) c.caption = c.caption || "front page of the day";
        found.push(c);
      }
    } catch (error) { stats.errors.push(`newspapers "${q}": ${error instanceof Error ? error.message : error}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/**
 * The official report of an event, where one exists: the agency's own landing page, from which the builder
 * reads the PDF link (never an invented file path). BIG-10 Part 1: the report's figures and photos are the
 * event's own public domain material, and the report itself is the document of record.
 * @type {Record<string, { title: string, page: string }[]>}
 */
export const REPORT_CATALOG = {
  "hyatt-regency-walkway": [{ title: "NBS Investigation of the Kansas City Hyatt Regency Walkways Collapse (NBSIR 82-2465)", page: "https://www.nist.gov/publications/investigation-kansas-city-hyatt-regency-walkways-collapse" }],
  "deepwater-horizon": [{ title: "CSB investigation of the Macondo blowout and explosion", page: "https://www.csb.gov/macondo-blowout-and-explosion/" }],
  "i-35w-bridge": [{ title: "NTSB Highway Accident Report: I-35W Mississippi River bridge collapse", page: "https://www.ntsb.gov/investigations/AccidentReports/Pages/HAR0801.aspx" }],
  "oroville-dam": [{ title: "Independent Forensic Team report on the Oroville Dam spillway incident", page: "https://damsafety.org/oroville" }],
};

/**
 * W10d: a landing page that links the report by DOI only (NIST: "doi.org/10.6028/NBS.IR.82-2465A") carries no .pdf link.
 * The DOI is followed; it counts only when it resolves to a PDF (content-type application/pdf). Nothing is guessed.
 * @param {string} html @param {string} pageUrl @param {typeof fetch} [fetcher]
 * @returns {Promise<string | null>}
 */
export async function doiPdf(html, pageUrl, fetcher = fetch) {
  const dois = [...new Set([...html.matchAll(/href\s*=\s*["'](?:https?:\/\/dx\.doi\.org\/)?(https?:\/\/(?:dx\.)?doi\.org\/10\.[^"'\s]+)["']/gi)].map((m) => m[1]))].slice(0, 4);
  for (const doi of dois) {
    try {
      const r = await fetcher(doi, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(45_000), headers: { "user-agent": "Mozilla/5.0 (compatible; ZuponaBank/1.0)" } });
      const type = String(r.headers.get("content-type") ?? "");
      try { await r.body?.cancel(); } catch { /* the body is not needed */ }
      if (r.ok && /application\/pdf/i.test(type)) return String(r.url);
    } catch { /* the next DOI */ }
  }
  void pageUrl;
  return null;
}

/**
 * The PDF a report landing page links to: the first link that looks like the report itself, absolute.
 * A page that cannot be read, or that links no PDF, returns null and is reported, never guessed.
 * @param {string} pageUrl
 */
export async function resolveReportPdf(pageUrl) {
  if (/\.pdf(\?|$)/i.test(pageUrl)) return pageUrl;
  const res = await http(pageUrl, {}, { timeoutMs: 45_000, attempts: 2 });
  if (!res.ok) return null;
  const html = await res.text();
  const links = [...html.matchAll(/href\s*=\s*["']([^"']+\.pdf(?:\?[^"']*)?)["']/gi)].map((m) => m[1]);
  if (!links.length) return doiPdf(html, pageUrl);
  const scored = links
    .map((href) => ({ href, score: (/report|final|investig|volume|study|pdf\/|\/files\//i.test(href) ? 2 : 0) + (/hyatt|macondo|deepwater|oroville|i-?35|bridge|collapse|spillway/i.test(href) ? 3 : 0) }))
    .sort((a, b) => b.score - a.score);
  try {
    return new URL(scored[0].href, pageUrl).toString();
  } catch {
    return null;
  }
}

/**
 * NARA catalog v2: federal records online and unrestricted. Needs NARA_API_KEY (free, from NARA);
 * without it the source is skipped and said so.
 * @param {any} topic @param {any} o @param {any} stats
 */
export async function harvestNara(topic, o, stats) {
  const key = process.env.NARA_API_KEY;
  if (!key) { stats.errors.push("nara: NARA_API_KEY not set, skipped"); return []; }
  /** @type {any[]} */
  const found = [];
  for (const q of topicQueries(topic, 4)) {
    try {
      const res = await http(`https://catalog.archives.gov/api/v2/records/search?q=${encodeURIComponent(q)}&limit=50&availableOnline=true&typeOfMaterials=Photographs%20and%20other%20Graphic%20Materials`, { headers: { "x-api-key": key } });
      if (!res.ok) { stats.errors.push(`nara "${q}": ${res.status}`); continue; }
      found.push(...parseNara(await res.json(), topic, stats));
    } catch (error) { stats.errors.push(`nara "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/**
 * DVIDS: US military photographs and video (public domain; the Coast Guard publishes here).
 * DVIDS_API_KEY needed. A video's mp4 files come from its asset record and are cut to a short excerpt.
 * @param {any} topic @param {any} o @param {any} stats
 */
export async function harvestDvids(topic, o, stats) {
  // Trimmed: a stored secret with a line end is answered "API key is not in a valid format", as a wrong key is.
  const stored = String(process.env.DVIDS_API_KEY ?? "");
  const key = cleanDvidsKey(stored);
  if (!key) { stats.errors.push("dvids: DVIDS_API_KEY not set, skipped"); return []; }
  // Yes or no only: never the key or its length (the log is public).
  console.log(`  dvids: the stored key begins with key-: ${stored.trim().startsWith("key-") ? "yes" : "no"}`);
  /** @type {any[]} */
  const found = [];
  for (const q of topicQueries(topic, 4)) {
    try {
      const res = await http(`https://api.dvidshub.net/search?api_key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&type%5B%5D=image&type%5B%5D=video&max_results=50&sort=score`);
      // Why DVIDS says no (403 on every query since 27 Dec): its own words, the key never.
      if (!res.ok) { const why = (await res.text().catch(() => "")).replace(/\s+/g, " ").replace(key, "KEY").slice(0, 160); stats.errors.push(`dvids "${q}": ${res.status} ${why}`); continue; }
      for (const c of parseDvids(await res.json(), topic, stats)) {
        if (c.dvidsAssetId) {
          const files = await http(`https://api.dvidshub.net/asset?api_key=${encodeURIComponent(key)}&id=${encodeURIComponent(c.dvidsAssetId)}`).then((r) => (r.ok ? r.json() : null)).then((d) => (d ? parseDvidsAsset(d) : [])).catch(() => []);
          if (!files.length) continue;
          found.push({ ...c, fileUrl: files[0], fileCandidates: files.slice(1), excerptSeconds: EXCERPT_SECONDS, excerptAt: 0 });
        } else found.push(c);
      }
    } catch (error) { stats.errors.push(`dvids "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/** Smithsonian Open Access, CC0 only (SMITHSONIAN_API_KEY, a free api.data.gov key). @param {any} topic @param {any} o @param {any} stats */
export async function harvestSmithsonian(topic, o, stats) {
  const key = process.env.SMITHSONIAN_API_KEY;
  if (!key) { stats.errors.push("smithsonian: SMITHSONIAN_API_KEY not set, skipped"); return []; }
  /** @type {any[]} */
  const found = [];
  for (const q of topicQueries(topic, 4)) {
    try {
      const res = await http(`https://api.si.edu/openaccess/api/v1.0/search?api_key=${encodeURIComponent(key)}&rows=100&q=${encodeURIComponent(`${q} AND online_media_type:"Images" AND media_usage:"CC0"`)}`);
      if (!res.ok) { stats.errors.push(`smithsonian "${q}": ${res.status}`); continue; }
      found.push(...parseSmithsonian(await res.json(), topic, stats));
    } catch (error) { stats.errors.push(`smithsonian "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/**
 * The U.S. Geological Survey Photographic Library (ScienceBase, no key): its geologists photographed the dam failures, floods and
 * slides of the last century themselves. Public domain. @param {any} topic @param {any} o @param {any} stats
 */
export async function harvestUsgs(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  const seen = new Set();
  for (const name of [...new Set([topic.title, ...(topic.aliases ?? [])])].slice(0, 4)) {
    try {
      const res = await http(`https://www.sciencebase.gov/catalog/items?q=${encodeURIComponent(`"${name}"`)}&format=json&max=100&fields=title,summary,files,identifiers,dates`, {}, { timeoutMs: 60_000, attempts: 3 });
      if (!res.ok) { stats.errors.push(`usgs "${name}": ${res.status}`); continue; }
      for (const item of (await res.json())?.items ?? []) {
        const file = (item?.files ?? []).find((/** @type {any} */ f) => f?.contentType === "image/jpeg" && f?.url);
        // Only the photograph library's own items: the catalogue also holds other people's data and maps.
        if (seen.has(item.id) || !file || !(item.identifiers ?? []).some((/** @type {any} */ x) => x?.scheme === "photoLibrary")) continue;
        seen.add(item.id);
        const year = String(item.dates?.[0]?.dateString ?? "").slice(0, 4);
        const title = stripTags(item.title);
        found.push({
          id: `usgs-${String(item.id).slice(-10)}`, topic: topic.id, kind: "photo", title, caption: stripTags(item.summary).slice(0, 400), categories: ["U.S. Geological Survey"],
          credit: "U.S. Geological Survey Photographic Library", creator: "U.S. Geological Survey", licence: "PUBLIC-DOMAIN", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
          source: "usgs", sourceUrl: `https://www.sciencebase.gov/catalog/item/${item.id}`, fileUrl: file.url, width: null, height: null, year, place: topic.place ?? "",
          keywords: [...new Set(title.toLowerCase().split(/[^a-z0-9]+/).filter((/** @type {string} */ w) => w.length > 3))].slice(0, 30), names: [],
          archiveSmall: archiveSmallFor(year),
        });
      }
    } catch (error) { stats.errors.push(`usgs "${name}": ${error instanceof Error ? error.message : error}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/** Europeana images that are public domain, CC0 or CC BY (EUROPEANA_API_KEY). @param {any} topic @param {any} o @param {any} stats */
export async function harvestEuropeana(topic, o, stats) {
  const key = process.env.EUROPEANA_API_KEY;
  if (!key) { stats.errors.push("europeana: EUROPEANA_API_KEY not set, skipped"); return []; }
  /** @type {any[]} */
  const found = [];
  for (const q of topicQueries(topic, 4)) {
    try {
      const res = await http(`https://api.europeana.eu/record/v2/search.json?wskey=${encodeURIComponent(key)}&query=${encodeURIComponent(q)}&qf=TYPE:IMAGE&qf=MIME_TYPE:image/jpeg&media=true&reusability=open&rows=60&profile=rich`);
      if (!res.ok) { stats.errors.push(`europeana "${q}": ${res.status}`); continue; }
      found.push(...parseEuropeana(await res.json(), topic, stats));
    } catch (error) { stats.errors.push(`europeana "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/**
 * Internet Archive: only items that carry a public-domain mark or CC0 in their own metadata.
 * Films are cut to an excerpt, pictures are fetched as their largest JPEG.
 * @param {any} topic @param {any} o @param {any} stats
 */
export async function harvestInternetArchive(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  // No hand-picked clip for this topic: every video whose title names the event, licence stated or not (bank-moments.mjs looks at them).
  if (!clipRows(topic).length) {
    const names = [...new Set([topic.title, ...(topic.aliases ?? []).filter((/** @type {string} */ a) => a.length >= 5)])].slice(0, 5);
    try {
      const fl = ["identifier", "title", "description", "subject", "creator", "licenseurl", "collection", "year"].map((f) => `fl%5B%5D=${f}`).join("&");
      const query = `title:(${names.map((n) => `"${String(n).replace(/"/g, "")}"`).join(" OR ")}) AND mediatype:movies`;
      const res = await http(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&${fl}&rows=80&sort%5B%5D=downloads+desc&output=json`);
      if (!res.ok) stats.errors.push(`internet archive footage: ${res.status}`);
      // 20 films, not 10: a grown bank already holds the first ten (Deepwater kept 75 clips on 28 Dec and again on 29 Dec).
      else for (const d of footageDocs((await res.json())?.response?.docs ?? [], topic).slice(0, 20)) {
        const meta = await http(`https://archive.org/metadata/${encodeURIComponent(d.identifier)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        const files = meta ? footageFiles(meta) : [];
        if (files.length) found.push({ ...footageCandidate(topic, d), fileUrl: files[0], fileCandidates: files.slice(1, 3), excerptSeconds: EXCERPT_SECONDS, excerptAt: 0 });
        await sleep(o.delayMs);
      }
    } catch (error) { stats.errors.push(`internet archive footage: ${error.message}`); }
  }
  for (const q of [...new Set([...(topic.iaQueries ?? []), ...topicQueries(topic, 3)])].slice(0, 8)) {
    try {
      const query = `(${q.replace(/[()"]/g, " ")}) AND mediatype:(movies OR image) AND (licenseurl:*publicdomain*)`;
      const fl = ["identifier", "title", "description", "creator", "licenseurl", "mediatype", "year"].map((f) => `fl%5B%5D=${f}`).join("&");
      const res = await http(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&${fl}&rows=25&output=json`);
      if (!res.ok) { stats.errors.push(`internet archive "${q}": ${res.status}`); continue; }
      for (const c of parseIaSearch(await res.json(), topic, stats)) {
        const meta = await http(`https://archive.org/metadata/${encodeURIComponent(c.iaIdentifier)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        const files = meta ? parseIaFiles(meta, c.kind === "footage") : [];
        if (!files.length) continue;
        found.push({ ...c, fileUrl: files[0], fileCandidates: files.slice(1, 4), ...(c.kind === "footage" ? { excerptSeconds: EXCERPT_SECONDS, excerptAt: 0 } : {}) });
      }
    } catch (error) { stats.errors.push(`internet archive "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/** Does the file's own title name the topic and say what happened to it ("Deepwater Horizon ... on fire")? @param {any} asset @param {any} topic */
export function showsEvent(asset, topic) {
  const title = String(asset?.title ?? "").toLowerCase().replace(/[_-]+/g, " ");
  const names = [topic?.title, ...(topic?.aliases ?? [])].map((n) => String(n ?? "").toLowerCase()).filter((n) => n.length > 5);
  return names.some((n) => title.includes(n)) && /\b(?:on fire|fire|burning|burnt|collaps\w*|explo\w*|wreck\w*|ruins?|remains|sinking|sank|fallen|broken|breach\w*|failure|damaged?|destroyed|debris|rescue\w*|survivors?|medevac)\b/.test(title);
}

/** The photographs and figures listed out of public-domain government reports (engine/data/report-pictures.json), per topic id. */
const REPORT_PICTURES = new URL("../engine/data/report-pictures.json", import.meta.url);

/** A page of a report: "<pdf>#page=12". Such a picture is rendered from the page, then cut by its crop. */
const PDF_PAGE = /#page=(\d+)/;

/**
 * The listed report pictures of a topic as pick rows (see pickAssets). One row per figure: the report's page, the part of it that is
 * the picture, and what it shows. A topic with none answers [].
 * @param {string} topicId @param {any} [data]
 */
export async function reportPicks(topicId, data) {
  const docs = (data ?? JSON.parse(await readFile(REPORT_PICTURES, "utf8"))).topics?.[topicId] ?? [];
  return docs.flatMap((/** @type {any} */ d) => d.figures.map((/** @type {any[]} */ [page, crop, caption, turn], /** @type {number} */ i) => [
    `${topicId}-p${createHash("sha1").update(`${d.doc} ${page} ${crop}`).digest("hex").slice(0, 10)}`,
    `${d.doc}#page=${page}${turn === 90 ? "&turn=90" : ""}`, `${d.item}#page=${page}&n=${i + 1}`, d.year, crop, caption, `${caption}. ${d.report}, page ${page} of the PDF.`, d.agency,
  ]));
}

/**
 * The ffmpeg filter for a source that serves its own photograph on its side: "#turn=270" on the file's address is a quarter
 * turn anticlockwise, "#turn=90" clockwise. Looked at by eye, never guessed: DVIDS sends such a file with no camera mark.
 * @param {string} url
 */
export function turnFilter(url) {
  const turn = /#turn=(90|270)$/.exec(url)?.[1];
  return turn ? (turn === "90" ? "transpose=1" : "transpose=2") : "";
}

/** One page of a report PDF as a JPEG (poppler's pdftoppm; the report is downloaded once a build). @param {string} url @param {string} dir @param {string} name @param {any} stats */
async function renderPage(url, dir, name, stats) {
  const page = PDF_PAGE.exec(url)?.[1] ?? "1";
  const pdf = await fetchSource(url.replace(/#.*$/, ""), dir, stats);
  const out = join(dir, `page-${name}`);
  await run("pdftoppm", ["-f", page, "-l", page, "-singlefile", "-jpeg", "-jpegopt", "quality=92", "-scale-to", "3200", pdf, out], { timeout: 180_000 });
  const buf = await readFile(`${out}.jpg`);
  await rm(`${out}.jpg`, { force: true });
  // A photograph printed sideways is stood upright (a quarter turn clockwise) before its crop.
  if (!url.includes("&turn=90")) return buf;
  const turned = await cropImage(buf, "transpose=1", { maxBytes: MAX_SOURCE_BYTES });
  if (!turned) throw new Error("the page could not be turned");
  return turned.buf;
}

/** The large TIFF master of a Library of Congress service picture, given its service JPEG or its IIIF rendition. @param {string} url */
export function locMaster(url) {
  const iiif = /^https:\/\/tile\.loc\.gov\/image-services\/iiif\/service:(pnp:[^/]+)\//i.exec(String(url));
  const file = iiif ? null : /^https?:\/\/(?:tile|cdn)\.loc\.gov\/.*\/service\/(pnp\/.+?)[rv]?\.jpg$/i.exec(String(url));
  const path = iiif ? iiif[1].replace(/:/g, "/") : file?.[1];
  return path ? `https://tile.loc.gov/storage-services/master/${path}u.tif` : null;
}

/**
 * The kept rows with one picture only once: rows with the same bytes (sha1) are one, and a hand-picked row wins.
 * @param {any[]} rows @param {Set<string>} [picked]
 */
export function onceOnly(rows, picked = new Set()) {
  const first = new Map();
  for (const a of [...rows.filter((r) => picked.has(r.id)), ...rows.filter((r) => !picked.has(r.id))]) if (a.sha1 && !first.has(a.sha1)) first.set(a.sha1, a);
  return rows.filter((a) => !a.sha1 || first.get(a.sha1) === a);
}

/**
 * A seed's hand-picked pictures (`picks`): each one looked at one by one before it was added, its own page as the source, its caption
 * naming the place, and the crop that cuts the photograph out of the printed page.
 * @param {any} topic
 */
export function pickAssets(topic) {
  return (topic.picks ?? []).map(([id, fileUrl, sourceUrl, year, crop, title, caption, who]) => {
    const loc = sourceUrl.startsWith("https://www.loc.gov/");
    const usgs = sourceUrl.startsWith("https://www.sciencebase.gov/");
    const commons = sourceUrl.startsWith("https://commons.wikimedia.org/");
    const dvids = sourceUrl.startsWith("https://www.dvidshub.net/");
    const nist = sourceUrl.startsWith("https://www.nist.gov/image/");
    // A Commons original refuses a crowd: the 1920 px copy is asked first, as the harvest does, the original last.
    const files = commons ? [commonsThumbUrl(fileUrl), commonsThumbUrl(fileUrl, 1280), fileUrl].filter(Boolean) : [fileUrl];
    const agency = who ?? (loc ? "Library of Congress" : "US Army Corps of Engineers");
    const report = PDF_PAGE.test(fileUrl);
    return {
      id, topic: topic.id, kind: "photo", title, caption, categories: [topic.title, agency],
      credit: report ? `${agency} — ${/^(US|USGS|U\.S\.|National)\b/.test(agency) ? "US government report" : "public-domain publication"}` : loc ? `Library of Congress, ${/sanborn/.test(sourceUrl) ? "Geography and Map Division" : "Prints and Photographs Division"}` : usgs ? `${agency} — USGS Photographic Library` : commons ? `${agency} — Wikimedia Commons` : dvids ? `${agency}, via DVIDS` : nist ? "National Institute of Standards and Technology (NIST)" : `${agency} — Internet Archive`,
      creator: agency, licence: "PUBLIC-DOMAIN", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
      source: report ? "report" : loc ? "loc" : usgs ? "usgs" : commons ? "wikimedia" : dvids ? "dvids" : nist ? "nist" : "report-archive", sourceUrl, fileUrl: files[0], ...(files.length > 1 ? { fileCandidates: files.slice(1), smallDocument: true } : {}), crop, year, place: topic.place ?? "",
      keywords: [...new Set(caption.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3))].slice(0, 30),
      names: [], bankTrusted: true, archiveSmall: archiveSmallFor(year),
    };
  });
}

/**
 * A seed's hand-picked report drawings (`figures`): one region of one page of a federal investigation's PDF, rendered as a picture
 * (pdfimages finds no drawing made of vectors, and takes a page's photographs without their labels).
 * @param {any} topic @param {string} work @param {any} stats
 */
export async function figureAssets(topic, work, stats) {
  /** @type {any[]} */ const found = [];
  if (!topic.figures?.length) return found;
  const dir = join(work, "figures");
  await mkdir(dir, { recursive: true });
  /** @type {Map<string, string | null>} */ const pdfs = new Map();
  for (const [id, url, page, [x, y, w, h], title, caption, , agency = "U.S. Chemical Safety Board"] of topic.figures) {
    if (rightsOpen(id)) continue;
    try {
      if (!pdfs.has(url)) {
        pdfs.set(url, null);
        const res = await http(url);
        if (!res.ok) throw new Error(String(res.status));
        const file = join(dir, `${pdfs.size}.pdf`);
        await writeFile(file, Buffer.from(await res.arrayBuffer()));
        pdfs.set(url, file);
      }
      const pdf = pdfs.get(url);
      if (!pdf) continue;
      // A letter page at 220 dots per inch.
      const W = 1870, H = 2420, px = (/** @type {number} */ n) => String(Math.round(n));
      await run("pdftoppm", ["-f", String(page), "-l", String(page), "-scale-to-x", String(W), "-scale-to-y", String(H), "-x", px(x * W), "-y", px(y * H), "-W", px(w * W), "-H", px(h * H), "-jpeg", "-singlefile", pdf, join(dir, id)]);
      const buf = await readFile(join(dir, `${id}.jpg`));
      const probe = probeImage(buf);
      found.push({
        id, topic: topic.id, kind: "report-figure", title, caption, categories: [topic.title, agency],
        credit: `${agency} investigation report, page ${page} — US government work, public domain`, creator: agency,
        licence: "US-GOV-PD", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/", source: "report", sourceUrl: `${url}#page=${page}&figure=${id}`, fileUrl: null,
        pageNumber: page, bankTrusted: true, buffer: buf, width: probe?.width ?? null, height: probe?.height ?? null, durationSeconds: null,
        year: topic.year, place: topic.place ?? "", keywords: [...new Set(caption.toLowerCase().split(/[^a-z0-9]+/).filter((/** @type {string} */ k) => k.length > 3))].slice(0, 30), names: [],
      });
    } catch (error) { stats.errors.push(`figure ${id}: ${error.message}`); }
  }
  return found;
}

/**
 * A seed's hand-picked moments of real footage (`clips`): the same path as every bank clip (fetchExcerpt cuts it), with the moment
 * a person chose and the page's own credit. The page link carries the second, so two moments of one film are two pictures.
 * @param {any} topic
 */
export function clipAssets(topic) {
  return clipRows(topic).map(([id, fileUrl, page, year, at, seconds, title, caption, credit, from]) => ({
    id, topic: topic.id, kind: "footage", title, caption, categories: [...(from?.elsewhere || from?.place ? [] : [topic.title]), from?.category ?? "U.S. Coast Guard"], credit, creator: credit,
    licence: from?.licence ?? "PUBLIC-DOMAIN", licenceUrl: page, source: from?.source ?? "dvids", sourceUrl: `${page}#t=${at}`, fileUrl, excerptAt: at, excerptSeconds: seconds, ...(from?.keep ? { excerptKeep: from.keep } : {}),
    year, place: from?.place ?? (from?.elsewhere ? "" : topic.place ?? ""), keywords: [...new Set(caption.toLowerCase().split(/[^a-z0-9]+/).filter((/** @type {string} */ w) => w.length > 3))].slice(0, 30),
    names: [], bankTrusted: true, archiveSmall: false,
  }));
}

/**
 * C1: the figures inside the topic's own investigation report. The Internet Archive scans a federal report and
 * serves each page as an image; the scan's OCR names the pages that carry a numbered figure, and the report's own
 * caption goes into the bank with the agency's credit. Public domain, no key, no search cost.
 * @param {any} topic @param {any} o @param {any} stats
 */
export async function harvestReportArchive(topic, o, stats) {
  const seed = REPORT_ARCHIVE[topic.id] ?? (await findReport(topic, stats));
  if (!seed) return [];
  try {
    const res = await http(`https://archive.org/download/${encodeURIComponent(seed.id)}/${encodeURIComponent(seed.id)}_djvu.xml`, {}, { timeoutMs: 120_000 });
    if (!res.ok) { stats.errors.push(`report scan ${seed.id}: ${res.status}`); return []; }
    const xml = await res.text();
    const assets = reportFigureAssets(xml, seed, topic);
    if (!assets.length) stats.errors.push(`report scan ${seed.id}: no figure caption found in the OCR`);
    return assets;
  } catch (error) {
    stats.errors.push(`report scan ${seed.id}: ${error instanceof Error ? error.message : error}`);
    return [];
  }
}

/** A United States federal body's own publication is public domain; a state's, a company's or a writer's book may not be. */
const FEDERAL = /\(U\.S\.\)|^United States|United States\.|National (?:Bureau of Standards|Transportation Safety Board|Institute of Standards)|Bureau of Reclamation|Geological Survey|Corps of Engineers|Chemical Safety/i;

/**
 * The event's own federal investigation report for a subject nobody listed: a scanned book on the Internet Archive whose title names
 * the subject, written by a federal body within eight years of the event. Pure choice; null when none is certain.
 * @param {any[]} docs advancedsearch rows @param {any} topic
 */
export function pickReport(docs, topic) {
  const want = nameWords(topic.title);
  const year = Number(topic.year) || 0;
  if (!want.length || !year) return null;
  const hit = (docs ?? []).find((d) => {
    const title = String([].concat(d?.title ?? "").join(" ")).toLowerCase();
    const by = [].concat(d?.creator ?? []).join("; ");
    const y = Number(d?.year);
    return want.every((w) => title.includes(w)) && /fail|collapse|explosion|disaster|accident|flood|investigat|report/.test(title) && FEDERAL.test(by) && y >= year && y <= year + 8;
  });
  return hit ? { id: String(hit.identifier), title: String(hit.title), agency: String([].concat(hit.creator)[0]), report: String(hit.title).slice(0, 120), year: String(hit.year), limit: 40 } : null;
}

/** @param {any} topic @param {any} stats */
async function findReport(topic, stats) {
  const want = nameWords(topic.title);
  if (!want.length) return null;
  try {
    const q = `title:(${want.join(" AND ")}) AND mediatype:texts`;
    const res = await http(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&fl%5B%5D=year&rows=50&output=json`);
    const found = res.ok ? pickReport((await res.json())?.response?.docs, topic) : null;
    if (found) console.log(`  official report found: ${found.title} (${found.agency}, ${found.year})`);
    return found;
  } catch (error) { stats.errors.push(`report search: ${error instanceof Error ? error.message : error}`); return null; }
}

/**
 * The "more archives" harvesters (PR #4's catalog, ported to the bank). Each reads one free archive through
 * bank-sources.mjs's polite client and parser; a source whose key is missing is skipped and said so in
 * `stats.errors`, never failed. Keys (all optional): NYPL_API_TOKEN, FLICKR_API_KEY, DIGITALNZ_API_KEY.
 * Not ported, on purpose: USGS and NOAA photo libraries have no stable documented search API (Commons, LoC and
 * NARA already carry their pictures).
 */

/** NYPL Digital Collections, public domain only (NYPL_API_TOKEN, free). @param {any} topic @param {any} o @param {any} stats */
export async function harvestNypl(topic, o, stats) {
  const token = process.env.NYPL_API_TOKEN;
  if (!token) { stats.errors.push("nypl: NYPL_API_TOKEN not set, skipped"); return []; }
  /** @type {any[]} */
  const found = [];
  for (const q of topicQueries(topic, 4)) {
    try {
      const res = await http(`https://api.repo.nypl.org/api/v2/items/search?q=${encodeURIComponent(q)}&publicDomainOnly=true&per_page=50`, { headers: { authorization: `Token token="${token}"`, accept: "application/json" } });
      if (!res.ok) { stats.errors.push(`nypl "${q}": ${res.status}`); continue; }
      found.push(...parseNypl(await res.json(), topic, stats));
    } catch (error) { stats.errors.push(`nypl "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/** Digital Commonwealth (Massachusetts), no key: open items and CC0 / CC BY ones. @param {any} topic @param {any} o @param {any} stats */
export async function harvestDigitalCommonwealth(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  const host = "https://www.digitalcommonwealth.org";
  for (const q of topicQueries(topic, 5)) {
    for (const reuse of ["no restrictions", "creative commons"]) {
      try {
        const res = await http(`${host}/search.json?q=${encodeURIComponent(q)}&per_page=50&f%5Breuse_allowed_ssi%5D%5B%5D=${encodeURIComponent(reuse)}`);
        if (!res.ok) { stats.errors.push(`digital commonwealth "${q}": ${res.status}`); continue; }
        found.push(...parseDigitalCommonwealth(await res.json(), topic, stats));
      } catch (error) { stats.errors.push(`digital commonwealth "${q}": ${error.message}`); }
      await sleep(o.delayMs);
    }
  }
  return found;
}

/**
 * Flickr: the Flickr Commons institutions' photographs ("no known copyright restrictions", licence 7) and anyone's
 * CC0 / public domain mark photographs (9, 10). FLICKR_API_KEY (free) needed.
 * @param {any} topic @param {any} o @param {any} stats
 */
export async function harvestFlickr(topic, o, stats) {
  const key = process.env.FLICKR_API_KEY;
  if (!key) { stats.errors.push("flickr: FLICKR_API_KEY not set, skipped"); return []; }
  /** @type {any[]} */
  const found = [];
  const extras = "license,owner_name,date_taken,tags,description,url_o,url_k,url_h,url_l";
  for (const q of topicQueries(topic, 4)) {
    for (const commons of [true, false]) {
      try {
        const url = `https://api.flickr.com/services/rest/?method=flickr.photos.search&api_key=${encodeURIComponent(key)}&text=${encodeURIComponent(q)}&license=${commons ? "7,8,9,10" : "9,10"}${commons ? "&is_commons=true" : ""}&content_type=1&media=photos&safe_search=1&sort=relevance&per_page=60&extras=${extras}&format=json&nojsoncallback=1`;
        const res = await http(url);
        if (!res.ok) { stats.errors.push(`flickr "${q}": ${res.status}`); continue; }
        const data = await res.json();
        if (data?.stat === "fail") { stats.errors.push(`flickr "${q}": ${data.message ?? "failed"}`); continue; }
        found.push(...parseFlickr(data, topic, stats, { commons }));
      } catch (error) { stats.errors.push(`flickr "${q}": ${error.message}`); }
      await sleep(o.delayMs);
    }
  }
  return found;
}

/** NASA Scientific Visualization Studio, no key: search, then each page's own image list. @param {any} topic @param {any} o @param {any} stats */
export async function harvestNasaSvs(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  for (const q of topicQueries(topic, 3)) {
    try {
      const res = await http(`https://svs.gsfc.nasa.gov/api/search/?search=${encodeURIComponent(q)}&limit=8`, {}, { attempts: 2 });
      if (!res.ok) { stats.errors.push(`nasa svs "${q}": ${res.status}`); continue; }
      const ids = [...new Set(((await res.json())?.results ?? []).map((/** @type {any} */ r) => r?.id).filter(Boolean))].slice(0, 5);
      for (const id of ids) {
        const page = await http(`https://svs.gsfc.nasa.gov/api/${id}/`, {}, { attempts: 2 }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (page) found.push(...parseNasaSvs(page, topic, stats));
      }
    } catch (error) { stats.errors.push(`nasa svs "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/** Cleveland Museum of Art Open Access, CC0, no key. @param {any} topic @param {any} o @param {any} stats */
export async function harvestCleveland(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  for (const q of topicQueries(topic, 4)) {
    try {
      const res = await http(`https://openaccess-api.clevelandart.org/api/artworks/?q=${encodeURIComponent(q)}&cc0=1&has_image=1&limit=50`);
      if (!res.ok) { stats.errors.push(`cleveland "${q}": ${res.status}`); continue; }
      found.push(...parseCleveland(await res.json(), topic, stats));
    } catch (error) { stats.errors.push(`cleveland "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/** Rijksmuseum (Linked Art data services, no key): search hits, then each object's own record and rights. @param {any} topic @param {any} o @param {any} stats */
export async function harvestRijksmuseum(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  const headers = { accept: "application/ld+json" };
  const seen = new Set();
  for (const q of topicQueries(topic, 3)) {
    try {
      const res = await http(`https://data.rijksmuseum.nl/search/collection?title=${encodeURIComponent(q)}&imageAvailable=true`, { headers });
      if (!res.ok) { stats.errors.push(`rijksmuseum "${q}": ${res.status}`); continue; }
      const ids = [...new Set(((await res.json())?.orderedItems ?? []).map((/** @type {any} */ h) => h?.id).filter(Boolean))].filter((id) => !seen.has(id)).slice(0, 12);
      for (const id of ids) {
        seen.add(id);
        const rec = await http(String(id), { headers }, { attempts: 2 }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (rec) found.push(...parseRijksRecord(rec, topic, stats));
      }
    } catch (error) { stats.errors.push(`rijksmuseum "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/** Wellcome Collection: public domain mark, CC0, CC BY; no key. @param {any} topic @param {any} o @param {any} stats */
export async function harvestWellcome(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  for (const q of topicQueries(topic, 3)) {
    try {
      const res = await http(`https://api.wellcomecollection.org/catalogue/v2/images?query=${encodeURIComponent(q)}&pageSize=50&locations.license=cc-0,pdm,cc-by&include=source.contributors`);
      if (!res.ok) { stats.errors.push(`wellcome "${q}": ${res.status}`); continue; }
      found.push(...parseWellcome(await res.json(), topic, stats));
    } catch (error) { stats.errors.push(`wellcome "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/** DigitalNZ, open-use images; DIGITALNZ_API_KEY is used when set (the API answers without one, at a lower rate). @param {any} topic @param {any} o @param {any} stats */
export async function harvestDigitalNz(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  const key = process.env.DIGITALNZ_API_KEY;
  if (!key) stats.errors.push("digitalnz: DIGITALNZ_API_KEY not set, searching without a key (lower rate limit)");
  for (const q of topicQueries(topic, 3)) {
    try {
      const url = `https://api.digitalnz.org/records.json?text=${encodeURIComponent(q)}&per_page=50&and%5Bcategory%5D%5B%5D=Images&and%5Busage%5D%5B%5D=Use%20commercially&and%5Busage%5D%5B%5D=Modify${key ? `&api_key=${encodeURIComponent(key)}` : ""}`;
      const res = await http(url);
      if (!res.ok) { stats.errors.push(`digitalnz "${q}": ${res.status}`); continue; }
      found.push(...parseDigitalNz(await res.json(), topic, stats));
    } catch (error) { stats.errors.push(`digitalnz "${q}": ${error.message}`); }
    await sleep(o.delayMs);
  }
  return found;
}

/** The more-archives set, in the order the build runs it. */
const MORE_ARCHIVES = /** @type {[string, (topic: any, o: any, stats: any) => Promise<any[]>][]} */ ([
  ["nypl", harvestNypl], ["digital-commonwealth", harvestDigitalCommonwealth], ["flickr", harvestFlickr], ["nasa-svs", harvestNasaSvs],
  ["cleveland", harvestCleveland], ["rijksmuseum", harvestRijksmuseum], ["wellcome", harvestWellcome], ["digitalnz", harvestDigitalNz],
]);

/**
 * Modern b-roll footage from the two stock libraries whose keys the owner already has.
 * @param {any} topic @param {any} o @param {any} stats
 */
async function harvestStock(topic, o, stats) {
  /** @type {any[]} */
  const found = [];
  const pexels = process.env.PEXELS_API_KEY;
  const pixabay = process.env.PIXABAY_API_KEY;
  for (const q of topic.footageQueries ?? []) {
    if (pexels) {
      try {
        const res = await http(`https://api.pexels.com/videos/search?query=${encodeURIComponent(q)}&per_page=20&orientation=landscape`, { headers: { authorization: pexels } });
        if (!res.ok) stats.errors.push(`pexels "${q}": ${res.status}`);
        else {
          const data = await res.json();
          for (const v of data?.videos ?? []) {
            const files = (v.video_files ?? []).filter((f) => Number(f.height) >= MIN_VIDEO_HEIGHT && Number(f.width) >= MIN_PHOTO_WIDTH).sort((a, b) => Number(a.height) - Number(b.height));
            const file = files[0] ?? (v.video_files ?? [])[0];
            if (!file?.link) continue;
            found.push({
              id: `pexels-${v.id}`, topic: topic.id, kind: "footage",
              title: stripTags(v.url ? String(v.url).split("/").filter(Boolean).pop()?.replace(/-/g, " ") : q),
              caption: q, credit: creditOf(v.user?.name ? `Pexels / ${v.user.name}` : "Pexels", "Pexels License"),
              creator: v.user?.name ?? null, licence: "PEXELS", licenceUrl: "https://www.pexels.com/license/",
              source: "pexels", sourceUrl: String(v.url ?? ""), fileUrl: String(file.link),
              width: Number(file.width) || null, height: Number(file.height) || null,
              durationSeconds: Number(v.duration) || null, year: topic.year, place: topic.place,
              keywords: [...q.toLowerCase().split(/\s+/), ...(topic.things ?? [])], names: [],
            });
          }
        }
      } catch (error) { stats.errors.push(`pexels "${q}": ${error.message}`); }
      await sleep(o.delayMs);
    }
    if (pixabay) {
      try {
        const res = await http(`https://pixabay.com/api/videos/?key=${encodeURIComponent(pixabay)}&q=${encodeURIComponent(q)}&per_page=20&video_type=film`);
        if (!res.ok) stats.errors.push(`pixabay "${q}": ${res.status}`);
        else {
          const data = await res.json();
          for (const v of data?.hits ?? []) {
            const best = v.videos?.large ?? v.videos?.medium;
            if (!best?.url) continue;
            found.push({
              id: `pixabay-${v.id}`, topic: topic.id, kind: "footage", title: stripTags(v.tags) || q, caption: q,
              credit: creditOf(v.user ? `Pixabay / ${v.user}` : "Pixabay", "Pixabay Content License"),
              creator: v.user ?? null, licence: "PIXABAY", licenceUrl: "https://pixabay.com/service/license-summary/",
              source: "pixabay", sourceUrl: String(v.pageURL ?? ""), fileUrl: String(best.url),
              width: Number(best.width) || null, height: Number(best.height) || null,
              durationSeconds: Number(v.duration) || null, year: topic.year, place: topic.place,
              keywords: String(v.tags ?? "").toLowerCase().split(/,\s*/), names: [],
            });
          }
        }
      } catch (error) { stats.errors.push(`pixabay "${q}": ${error.message}`); }
      await sleep(o.delayMs);
    }
  }
  return found;
}

/** Whether this machine can read a report's text (poppler's pdftotext, usually installed beside pdfimages). */
let pdftotextFound = /** @type {boolean | null} */ (null);
async function hasPdftotext() {
  if (pdftotextFound === null) {
    try { await run("pdftotext", ["-v"], { timeout: 20_000 }); pdftotextFound = true; } catch { pdftotextFound = false; }
  }
  return pdftotextFound;
}

/**
 * The text of one page of a report PDF, or "" when this machine cannot read it (the figure is then kept
 * with its page number alone). @param {string} pdf @param {number} page
 */
async function pageText(pdf, page) {
  if (!(page > 0) || !(await hasPdftotext())) return "";
  try {
    const { stdout } = await run("pdftotext", ["-layout", "-f", String(page), "-l", String(page), pdf, "-"], { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
    return String(stdout);
  } catch {
    return "";
  }
}

/**
 * The figure's own caption on a report page: its "Figure 3.2" (or "Photo 4") line and the words under it.
 * The caption is what tells a report figure of the event from a plot or a diagram of something else.
 * @param {string} text
 * @returns {{ number: string, caption: string }}
 */
export function figureCaption(text) {
  const lines = String(text ?? "").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const at = lines.findIndex((l) => /^(?:fig(?:ure)?\.?\s*[0-9]|photo(?:graph)?\s*[0-9])/i.test(l));
  if (at < 0) return { number: "", caption: "" };
  const first = lines[at];
  const number = (/^(?:fig(?:ure)?\.?|photo(?:graph)?)\s*([0-9][0-9A-Za-z.\u2013-]*)/i.exec(first)?.[1] ?? "").replace(/[.\u2013-]+$/, "");
  const more = lines.slice(at + 1, at + 3).filter((l) => !/^(?:fig(?:ure)?\.?\s*[0-9]|table\s+[0-9])/i.test(l));
  return { number, caption: [first, ...more].join(" ").slice(0, 300) };
}

/**
 * Investigation-report figures: the photos out of the report PDF, public domain because a US
 * government investigation wrote it. `pdfimages` (poppler) does the extraction, and each figure keeps
 * its page number as its credit; a report without the tool is skipped and said so.
 * @param {any} topic @param {string} reportUrl @param {any} o @param {any} stats
 * @param {string} work
 */
export async function harvestReport(topic, reportUrl, o, stats, work, reportTitle = "") {
  /** @type {any[]} */
  const found = [];
  try {
    await run("pdfimages", ["-v"]);
  } catch {
    stats.errors.push(`report ${reportUrl}: pdfimages (poppler-utils) is not installed`);
    return found;
  }
  try {
    const res = await http(reportUrl);
    if (!res.ok) { stats.errors.push(`report ${reportUrl}: ${res.status}`); return found; }
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > 80 * 1024 * 1024) { stats.errors.push(`report ${reportUrl}: too large`); return found; }
    const dir = join(work, "report");
    await mkdir(dir, { recursive: true });
    const pdf = join(dir, "report.pdf");
    await writeFile(pdf, bytes);
    // pdfimages -list is the only reliable page map for the files it extracts.
    const { stdout } = await run("pdfimages", ["-list", pdf]);
    /** @type {{ page: number, width: number, height: number }[]} */
    const figures = [];
    for (const line of String(stdout).trim().split("\n").slice(2)) {
      const cols = line.trim().split(/\s+/);
      const page = Number(cols[0]);
      const width = Number(cols[3]);
      const height = Number(cols[4]);
      if (!Number.isFinite(page) || !(width >= MIN_PHOTO_WIDTH && height >= 720)) continue;
      figures.push({ page, width, height });
    }
    if (!figures.length) { stats.errors.push(`report ${reportUrl}: no figure big enough`); return found; }
    await run("pdfimages", ["-j", pdf, join(dir, "fig")]);
    const files = (await readdir(dir)).filter((f) => /^fig-\d+\.(jpe?g|png)$/i.test(f)).slice(0, 80);
    /** The page text, read once per page, for the figure's own caption (BIG-10 Part 1). @type {Map<number, string>} */
    const pageTexts = new Map();
    for (const f of files) {
      const info = await stat(join(dir, f));
      if (info.size < 40_000) continue;
      const buf = await readFile(join(dir, f));
      const probe = probeImage(buf);
      if (!probe || probe.width < MIN_PHOTO_WIDTH) continue;
      const index = Number(f.replace(/^fig-/, "").replace(/\.[a-z]+$/i, "")) || 0;
      // The page map is in extraction order; keep the figure within it whatever pdfimages numbers from.
      const page = figures[Math.min(Math.max(index, 0), figures.length - 1)]?.page ?? 0;
      if (!pageTexts.has(page)) pageTexts.set(page, await pageText(pdf, page));
      const fig = figureCaption(pageTexts.get(page) ?? "");
      const report = reportTitle || `${topic.title} investigation report`;
      const caption = fig.caption || `${report}, page ${page}`;
      // A report the government wrote about this event is the event's own material: its figures name it, so the eyes
      // are not asked to re-earn the trust (#233 logic, docs/missions/round3/WORK-BOARD.md).
      const trusted = topicRelevant(topic, `${report} ${caption} ${topic.title}`);
      found.push({
        id: `report-${createHash("sha1").update(buf).digest("hex").slice(0, 16)}`, topic: topic.id, kind: "report-figure",
        title: `${topic.title}: report figure${fig.number ? ` ${fig.number}` : ""}, page ${page}`.slice(0, 300),
        caption: caption.slice(0, 400),
        credit: creditOf(report, fig.number ? `figure ${fig.number}` : "", `page ${page}`, "US government work, public domain"),
        creator: null, licence: "US-GOV-PD", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
        source: "report", sourceUrl: reportUrl, fileUrl: null, figureNumber: fig.number || null, pageNumber: page,
        bankTrusted: trusted,
        buffer: buf, width: probe.width, height: probe.height, durationSeconds: null,
        year: topic.year, place: topic.place, keywords: [topic.title, ...(topic.things ?? []), "report", "figure", fig.number].filter(Boolean), names: [],
      });
    }
  } catch (error) {
    stats.errors.push(`report ${reportUrl}: ${error.message}`);
  }
  return found;
}

/** The house cut of an archive clip: long enough for two shots, small enough for the bank's file limit. */
export const EXCERPT_SECONDS = 8;
export const EXCERPT_MAX_BYTES = 10 * 1024 * 1024;

/** Whether this machine can cut and measure a clip (the CI runner has both; a bare VM may not). */
let ffmpegFound = /** @type {boolean | null} */ (null);
async function hasFfmpeg() {
  if (ffmpegFound === null) {
    try {
      await run(process.env.FFMPEG_PATH || "ffmpeg", ["-hide_banner", "-version"], { timeout: 20_000 });
      await run(process.env.FFPROBE_PATH || "ffprobe", ["-version"], { timeout: 20_000 });
      ffmpegFound = true;
    } catch { ffmpegFound = false; }
  }
  return ffmpegFound;
}

/** Width, height and running time of a downloaded clip's first video stream. @param {string} file */
async function clipSize(file) {
  const { stdout } = await run(process.env.FFPROBE_PATH || "ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-show_entries", "format=duration", "-of", "json", file], { timeout: 60_000 });
  const data = JSON.parse(stdout);
  const stream = data?.streams?.[0] ?? {};
  return { width: Number(stream.width) || null, height: Number(stream.height) || null, duration: Number(data?.format?.duration) || 0 };
}

/** The cut of an archive clip a film can use: native 720p or better, never an upscale. */
const CLIP_RANK = (/** @type {string} */ url) => (/~medium\./.test(url) ? 0 : /~large\./.test(url) ? 1 : /~orig\./.test(url) ? 2 : /~small\./.test(url) ? 3 : /~mobile\./.test(url) ? 4 : 5);

/** The films several cuts are taken from, each being fetched or on disk. @type {Map<string, Promise<void>>} */
const SOURCES = new Map();
/** Films that failed once. @type {Set<string>} */
const FAILED_SOURCES = new Set();

/**
 * A long film several cuts are taken from: downloaded once a build, kept until the build's folder goes. A film that failed
 * is asked once more, then not again.
 * @param {string} source @param {string} dir @param {any} stats
 */
export async function fetchSource(source, dir, stats) {
  const kept = join(dir, `source-${createHash("sha1").update(source).digest("hex").slice(0, 16)}.mp4`);
  SOURCES.has(kept) || SOURCES.set(kept, (async () => {
    const r = await http(source, {}, { timeoutMs: 420_000, attempts: 2 });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (Number(r.headers.get("content-length") ?? "0") > 250 * 1024 * 1024) { stats.refusedSize += 1; throw new Error("too big"); }
    await writeFile(kept, Buffer.from(await r.arrayBuffer()));
  })());
  try { await SOURCES.get(kept); } catch (error) { if (!FAILED_SOURCES.has(kept)) { FAILED_SOURCES.add(kept); SOURCES.delete(kept); } throw error; }
  return kept;
}

/**
 * The footage step (scripts/bank-moments.mjs): for a topic with no hand clip, the archive videos found by the steps above are
 * looked at and replaced by the moments that show the event. When the eyes cannot run, a licensed video is cut as before and an
 * unlicensed one is left out.
 * @param {any} topic @param {any} o @param {any} stats @param {any[]} harvested changed in place @param {string} dir
 */
async function footageMoments(topic, o, stats, harvested, dir) {
  if (clipRows(topic).length || !o.download || !(await hasFfmpeg())) { harvested.splice(0, harvested.length, ...harvested.filter((a) => !a?.needsEyes)); return; }
  const isArchiveFilm = (/** @type {any} */ a) => a?.kind === "footage" && a.excerptSeconds && ["archive-org", "dvids", "nasa", "wikimedia"].includes(a.source);
  // From the Internet Archive only the footage search's rows, which were checked as records (no drama, model or channel copy);
  // from the public agencies, a film whose title names the event.
  const named = harvested.filter(isArchiveFilm).filter((a) => a.needsEyes || (a.source !== "archive-org" && titleNamesEvent(a.title, topic)));
  // One film uploaded twice is looked at once.
  const videos = [...new Map(named.map((a) => [String(a.title).toLowerCase().replace(/[^a-z0-9]+/g, ""), a])).values()];
  const cache = join(dir, "..", "eyes-cache");
  let seen = null;
  try {
    // The library's own call to the eyes; a film that is not in time for the build's search share is left out.
    if (videos.length) seen = await momentsFromVideos(topic, videos, dir, {
      until: o.searchDeadline,
      source: (url) => fetchSource(url, dir, stats),
      size: clipSize,
      sims: (items, texts) => eyeSims(items, texts, { cache, name: `moments-${topic.id}` }),
    });
  } catch (error) { stats.errors.push(`footage moments: ${error instanceof Error ? error.message.slice(0, 200) : error}`); }
  const rest = harvested.filter((a) => (seen ? !isArchiveFilm(a) : !a?.needsEyes));
  harvested.splice(0, harvested.length, ...rest, ...(seen ?? []));
  if (videos.length) console.log(`  footage moments: ${seen ? `${seen.length} kept from ${videos.length} videos` : "the eyes could not run"}`);
}

/**
 * A federal archive's clip is minutes long and hundreds of megabytes; a film's shot is five seconds and
 * the bank's own file limit is 12 MB. So the bank stores a short cut of it (at least 720p, silent, under
 * 10 MB) taken from the archive's own file, with the archive's page and credit line kept beside it.
 * The smallest complete file that is already 720p is tried first; a 480p cut is upscaled by nobody.
 * @param {any} asset @param {string} dir @param {any} stats
 */
export async function fetchExcerpt(asset, dir, stats) {
  const hand = isHandClip(asset.id);
  const seconds = Math.min(20, Math.max(4, Number(asset.excerptSeconds ?? EXCERPT_SECONDS)));
  const askedAt = Number(asset.excerptAt ?? 0);
  let raw = join(dir, `${asset.id}-full.mp4`);
  const out = join(dir, `${asset.id}-cut.mp4`);
  const candidates = [asset.fileUrl, ...(asset.fileCandidates ?? [])].filter(Boolean).sort((a, b) => CLIP_RANK(String(a)) - CLIP_RANK(String(b)));
  for (const source of candidates) {
    try {
      // Many hand-picked moments share one long archive film (20 of St. Francis, 21 of Teton): it is asked for once a build.
      // A hand-picked film too big to keep (1.3 GB) is cut from its address: ffmpeg seeks and reads only those seconds.
      let remote = false;
      const big = (/** @type {unknown} */ e) => { if (!/too big/.test(String(e))) throw e; remote = true; return String(source); };
      const kept = hand ? await fetchSource(String(source), dir, stats).catch(big) : "";
      if (kept) raw = kept;
      if (!kept) {
        const res = await http(String(source), {}, { timeoutMs: 180_000, attempts: 1 });
        if (!res.ok) { stats.errors.push(`clip ${source}: HTTP ${res.status}`); continue; }
        const length = Number(res.headers.get("content-length") ?? "0");
        if (length > 250 * 1024 * 1024) { stats.refusedSize += 1; continue; }
        await writeFile(raw, Buffer.from(await res.arrayBuffer()));
      }
      const size = await clipSize(raw);
      if (!size.height || size.height < (hand || asset.eventVideo ? MIN_EVENT_VIDEO_HEIGHT : MIN_VIDEO_HEIGHT)) { if (!hand) await rm(raw, { force: true }); stats.refusedSmall += 1; continue; }
      // An archive film opens on its agency's bumper (NASA Earth Science, a CSB title card): the cut starts
      // past it, in the footage itself, unless the caller asked for a time.
      const skip = size.duration > 60 ? Math.min(45, Math.round(size.duration * 0.2)) : 10;
      // BIG-10 Part 2: the excerpt starts on a scene cut, so the shot is the event's own footage and not the middle
      // of a shot or an agency's leader card. A clip ffmpeg cannot read keeps the bumper skip.
      let sceneAt = 0;
      if (!askedAt) {
        const cuts = await detectSceneCuts({ file: raw, exec: (bin, args) => run(bin, args, { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 }), span: Math.min(120, size.duration || 120) });
        sceneAt = firstSceneAfter(cuts, { after: Math.max(4, Math.round(skip / 2)), before: Math.max(60, skip * 2) });
        if (sceneAt) stats.sceneIn = (stats.sceneIn ?? 0) + 1;
      }
      const at = Math.max(askedAt || sceneAt || skip, 0);
      await run(process.env.FFMPEG_PATH || "ffmpeg", [
        "-hide_banner", "-loglevel", "error", "-y", "-ss", String(at), "-i", raw, "-t", String(seconds),
        "-vf", `${asset.excerptKeep ? `crop=iw*${asset.excerptKeep}:ih*${asset.excerptKeep},` : ""}${size.height < 720 ? "yadif=deint=interlaced,scale=trunc(iw/2)*2:trunc(ih/2)*2" : "scale=-2:720"}`, "-c:v", "libx264", "-preset", "veryfast", "-crf", remote ? "23" : size.height < 720 ? "18" : "27", "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", out,
      ], { timeout: 240_000, maxBuffer: 8 * 1024 * 1024 });
      if (!hand) await rm(raw, { force: true });
      const buf = await readFile(out);
      await rm(out, { force: true });
      if (buf.length > EXCERPT_MAX_BYTES || buf.length > MAX_UPLOAD_BYTES) { stats.refusedSize += 1; continue; }
      const sha = createHash("sha1").update(buf).digest("hex");
      const name = `${sha.slice(0, 16)}.mp4`;
      await writeFile(join(dir, name), buf);
      return { ...asset, kind: "footage", file: name, width: size.width, height: size.height, durationSeconds: seconds, excerptAt: at, sceneIn: sceneAt > 0, bytes: buf.length, sha1: sha, fileUrl: undefined, fileCandidates: undefined, excerptOf: String(source) };
    } catch (error) {
      if (!hand) await rm(raw, { force: true }).catch(() => {});
      await rm(out, { force: true }).catch(() => {});
      stats.errors.push(`excerpt ${source}: ${error instanceof Error ? error.message : error}`);
    }
  }
  return null;
}

/** A scan of print is no photograph, unless a person picked it (scripts/bank-card.mjs). @param {Buffer} buf @param {any} asset @param {any} stats */
async function isPrint(buf, asset, stats) {
  if (stats.picked?.has(asset.id) || !(await hasFfmpeg()) || !printedPage(await pageGrid(buf))) return false;
  stats.refusedNotPicture += 1;
  stats.printPages = (stats.printPages ?? 0) + 1;
  return true;
}

/**
 * One asset downloaded, verified (it is an image or a clip, it is big enough) and named by its hash.
 * @param {any} asset @param {string} dir @param {any} o @param {any} stats
 */
export async function fetchAsset(asset, dir, o, stats) {
  if (asset.buffer) {
    const buf = asset.buffer;
    const probe = asset.thumbBuffer ? null : probeImage(buf);
    if (probe && asset.library !== "owner" && (await isPrint(buf, asset, stats))) return null;
    const ext = probe?.ext ?? asset.ext ?? "jpg";
    const name = `${asset.id}.${ext}`;
    await writeFile(join(dir, name), buf);
    // A clip (the owner's library) carries its own frame: written beside it and served as its thumbnail.
    let thumb = asset.thumb ?? undefined;
    if (asset.thumbBuffer) { thumb = `${asset.id}.thumb.jpg`; await writeFile(join(dir, thumb), asset.thumbBuffer); }
    return { ...asset, file: name, ...(thumb ? { thumb } : {}), width: probe?.width ?? asset.width, height: probe?.height ?? asset.height, bytes: buf.length, buffer: undefined, thumbBuffer: undefined };
  }
  if (!asset.fileUrl) return null;
  // Real motion from a federal archive (§7): kept as a short cut, not as a 65 MB download.
  if (asset.kind === "footage" && asset.excerptSeconds && (await hasFfmpeg())) {
    const excerpt = await fetchExcerpt(asset, dir, stats);
    if (excerpt) return excerpt;
    // A hand-picked moment is those seconds or nothing: never the whole film in their place.
    if (isHandClip(asset.id)) return null;
  }
  for (const candidate of [asset.fileUrl, ...(asset.fileCandidates ?? []), ...(asset.source === "nasa" ? [asset.fileUrl.replace("~large.jpg", "~orig.jpg"), asset.fileUrl.replace("~large.jpg", "~medium.jpg")] : [])]) {
    try {
      // ScienceBase serves the USGS originals (7-9 MB) slowly: 90 s lost four of eighteen.
      const res = PDF_PAGE.test(candidate)
        ? new Response(await renderPage(candidate, dir, asset.id, stats), { headers: { "content-type": "image/jpeg" } })
        : await http(candidate, {}, { timeoutMs: asset.source === "usgs" ? 300_000 : 90_000 });
      if (!res.ok) { asset.lost = `HTTP ${res.status}`; continue; }
      const length = Number(res.headers.get("content-length") ?? "0");
      // Oversized is no longer a refusal: a picture over the file cap is shrunk below. Only a file too big to be worth fetching is skipped.
      if (length > MAX_SOURCE_BYTES) { stats.refusedSize += 1; continue; }
      let buf = Buffer.from(await res.arrayBuffer());
      const type = String(res.headers.get("content-type") ?? "");
      const isVideo = /^video\//.test(type) || /\.(mp4|webm|ogv|mov)(\?|$)/i.test(candidate);
      // A library's TIFF master (LOC's HABS/HAER sheets have no large JPEG): made a JPEG here, then handled like any picture.
      if (/\.tiff?$/i.test(candidate) && !isVideo && (await hasFfmpeg())) buf = (await cropImage(buf, "scale='min(2600,iw)':-2", { maxBytes: MAX_SOURCE_BYTES }))?.buf ?? buf;
      const turn = turnFilter(candidate);
      if (turn && !isVideo) {
        const stood = await cropImage(buf, turn, { maxBytes: MAX_SOURCE_BYTES });
        // Never kept on its side: without the turn the picture is left out of this build.
        if (!stood) { asset.lost = "could not be turned upright"; continue; }
        buf = stood.buf;
      }
      let probe = isVideo ? null : probeImage(buf);
      if (!probe && !isVideo) { stats.refusedNotPicture += 1; return null; }
      if (isVideo && buf.length > MAX_UPLOAD_BYTES) { stats.refusedSize += 1; continue; }
      // The newspaper close-up (BIG-10 Part 1): a page whose OCR gave us the headline is cut to it here, so the
      // bank holds the shot itself (masthead and date line still in frame). A page we could not read stays whole.
      if (asset.kind === "newspaper" && asset.headlineBox && probe && (await hasFfmpeg())) {
        const cut = newspaperCrop(asset.headlineBox, probe.width, probe.height);
        const cropped = cut ? await cropImage(buf, newspaperCropFilter(cut, { minWidth: MAX_PICTURE_WIDTH })) : null;
        if (cropped) { buf = cropped.buf; probe = { width: cropped.width ?? probe.width, height: cropped.height ?? probe.height, ext: "jpg" }; stats.newspaperCrops = (stats.newspaperCrops ?? 0) + 1; }
        else stats.errors.push(`newspaper crop ${asset.id}: kept the whole page (the crop could not be cut)`);
      }
      // A card's blank back is no picture; a stereo card is cut to one of its two views (scripts/bank-card.mjs).
      let oneView = false;
      if (probe && !asset.crop && asset.kind !== "newspaper" && (await hasFfmpeg())) {
        const card = cardKind(await greyGrid(buf), probe.width, probe.height);
        if (card === "blank") { stats.refusedNotPicture += 1; return null; }
        // A card too small for one view of it to be a picture: the Library of Congress keeps a large master of the same scan.
        const master = card === "stereo" && probe.width * (LEFT_VIEW[2] - LEFT_VIEW[0]) < 640 ? locMaster(candidate) : null;
        if (master) {
          const big = await http(master, {}, { timeoutMs: 120_000 }).then(async (r) => (r.ok ? Buffer.from(await r.arrayBuffer()) : null)).catch(() => null);
          const jpeg = big && big.length <= MAX_SOURCE_BYTES ? (await cropImage(big, "scale='min(2600,iw)':-2", { maxBytes: MAX_SOURCE_BYTES }))?.buf : null;
          const at = jpeg ? probeImage(jpeg) : null;
          if (at) { buf = jpeg; probe = at; }
        }
        // Two views side by side on a card are never one picture for a film.
        if (card === "stereo" && probe.width * (LEFT_VIEW[2] - LEFT_VIEW[0]) < 390) { stats.refusedSmall += 1; return null; }
        if (card === "stereo") {
          const [x0, y0, x1, y1] = LEFT_VIEW;
          const cut = await cropImage(buf, `crop=iw*${(x1 - x0).toFixed(3)}:ih*${(y1 - y0).toFixed(3)}:iw*${x0}:ih*${y0}`);
          if (cut) { buf = cut.buf; probe = { width: cut.width, height: cut.height, ext: "jpg" }; oneView = true; stats.stereoCut = (stats.stereoCut ?? 0) + 1; }
        }
        // A print on its mount (a card with the photograph in the middle) is cut to the photograph.
        const around = card === "picture" ? await pixels(buf, probe.width, probe.height, 240) : null;
        const inside = around ? mountBox(around) : null;
        if (inside && probe.width * (inside[2] - inside[0]) >= 640) {
          const [x0, y0, x1, y1] = inside;
          const cut = await cropImage(buf, `crop=iw*${(x1 - x0).toFixed(3)}:ih*${(y1 - y0).toFixed(3)}:iw*${x0.toFixed(3)}:ih*${y0.toFixed(3)}`);
          if (cut) { buf = cut.buf; probe = { width: cut.width, height: cut.height, ext: "jpg" }; oneView = true; stats.mountCut = (stats.mountCut ?? 0) + 1; }
        }
      }
      if (probe && !asset.crop && asset.kind !== "newspaper" && (await isPrint(buf, asset, stats))) return null;
      // A hand-picked figure is the photograph, not the printed page around it: no crop, no picture.
      if (asset.crop && probe) {
        const [x0, y0, x1, y1] = asset.crop;
        const cropped = (await hasFfmpeg()) ? await cropImage(buf, `crop=iw*${(x1 - x0).toFixed(3)}:ih*${(y1 - y0).toFixed(3)}:iw*${x0}:ih*${y0}`) : null;
        if (!cropped) { stats.errors.push(`crop ${asset.id}: could not be cut`); return null; }
        buf = cropped.buf; probe = { width: cropped.width, height: cropped.height, ext: "jpg" };
      }
      if (probe && (probe.width > MAX_PICTURE_WIDTH || buf.length > MAX_UPLOAD_BYTES)) {
        // Downscale locally to <= 1920 px and under the file cap (ffmpeg is on the runner).
        const fit = await fitImage(buf);
        if (fit) { buf = fit.buf; probe = { width: fit.width ?? probe.width, height: fit.height ?? probe.height, ext: "jpg" }; stats.resized = (stats.resized ?? 0) + 1; }
        else if (buf.length > MAX_UPLOAD_BYTES) { stats.refusedSize += 1; continue; }
      }
      const small = probe ? probe.width < MIN_PHOTO_WIDTH : false;
      if (probe && small && !oneView && !(asset.archiveSmall === true && probe.width >= 800) && !(asset.smallDocument === true && probe.width >= 320)) { stats.refusedSmall += 1; return null; }
      const sha = createHash("sha1").update(buf).digest("hex");
      const ext = probe?.ext ?? (type.includes("webm") ? "webm" : type.includes("mp4") ? "mp4" : "bin");
      const name = `${sha.slice(0, 16)}.${ext}`;
      await writeFile(join(dir, name), buf);
      return {
        ...asset,
        file: name,
        width: probe?.width ?? asset.width ?? null,
        height: probe?.height ?? asset.height ?? null,
        bytes: buf.length,
        sha1: sha,
        archiveSmall: small && asset.smallDocument !== true,
        ...(turn ? { turned: true } : {}),
        ...(asset.smallDocument === true && small ? { smallDocument: true } : {}),
        fileUrl: undefined,
        fileCandidates: undefined,
      };
    } catch (error) {
      stats.errors.push(`download ${candidate}: ${error.message}`);
    }
  }
  return null;
}

/** A fresh GitHub identity token, cached for one minute (the token the job fetched at its start expires mid-harvest). */
let identity = { token: "", at: 0 };
/** @param {string} fallback */
async function uploadToken(fallback) {
  const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const bearer = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!url || !bearer) return fallback;
  if (identity.token && Date.now() - identity.at < 60_000) return identity.token;
  try {
    const res = await fetch(`${url}&audience=${encodeURIComponent(process.env.BANK_AUDIENCE || "zupona-bank")}`, { headers: { authorization: `bearer ${bearer}` } });
    const value = res.ok ? String((await res.json())?.value ?? "") : "";
    if (value) identity = { token: value, at: Date.now() };
    return value || fallback;
  } catch {
    return fallback;
  }
}

/**
 * A piece of work that is given up after `ms`, so one server that goes silent or asks for an hour's pause never holds the whole bank
 * (Deepwater, run 51509051409: 90 minutes, nothing uploaded; the run before it took 62). @template T @param {Promise<T>} work @param {number} ms @param {string} what
 */
export async function within(work, ms, what) {
  /** @type {any} */
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${what}: given up after ${Math.round(ms / 1000)} s`)), Math.max(0, ms)); });
  work.catch(() => {});
  try { return await /** @type {Promise<T>} */ (Promise.race([work, late])); } finally { clearTimeout(timer); }
}
/** One asset's longest time, and how long after the deadline the last downloads and the hand-picked ones may still take. */
export const ASSET_MS = 300_000, GRACE_MS = 480_000;
/** The owner's Drive folder may take this long: in run 51523157952 it took 67 minutes, the job was stopped and no picture was downloaded. */
export const LIBRARY_MS = 15 * 60_000;
/** New downloads from the Drive folder stop here, so what was fetched is still tagged and returned inside LIBRARY_MS; the cache keeps it. */
export const LIBRARY_DOWNLOAD_MS = 9 * 60_000;
/** A run of several topics starts no new one after this, and every download ends by RUN_END_MS, inside the workflow's 80 minutes. */
export const RUN_START_MS = 45 * 60_000, RUN_END_MS = 70 * 60_000;

/** The oldest bank first (one never built before all), so a run that is cut off moves on the next night. @param {any[]} seeds @param {any[]} index */
export function oldestFirst(seeds, index) {
  const at = new Map((index ?? []).map((t) => [t.id, Date.parse(t.triedAt ?? t.updatedAt) || 0]));
  return [...seeds].sort((a, b) => (at.get(a.id) ?? 0) - (at.get(b.id) ?? 0));
}

/**
 * One upload, tried up to 4 times: a dropped connection (ECONNRESET), a busy server (429, 5xx) or a timeout is
 * retried with a growing pause, because a bank that harvested for half an hour must not be lost to one reset.
 * A refusal (401, 403, 404...) fails at once.
 * @param {string} url @param {string} token @param {string} body
 * @param {{ tries?: number, pauseMs?: number, fetchImpl?: typeof fetch }} [opts]
 */
export async function putFile(url, token, body, opts = {}) {
  const tries = opts.tries ?? 4;
  const doFetch = opts.fetchImpl ?? fetch;
  /** @type {unknown} */
  let last;
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    try {
      const res = await doFetch(url, { method: "PUT", headers: { authorization: `Bearer ${await uploadToken(token)}`, "content-type": "application/octet-stream" }, body, signal: AbortSignal.timeout(120_000) });
      if (res.ok) return;
      last = new Error(`upload ${url}: ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
      if (res.status !== 408 && res.status !== 429 && res.status < 500) throw last;
    } catch (error) {
      last = error;
      if (error instanceof Error && error.message.startsWith("upload ") && !/: (408|429|5\d\d) /.test(error.message)) throw error;
    }
    if (attempt < tries) await new Promise((r) => setTimeout(r, (opts.pauseMs ?? 3000) * attempt));
  }
  throw last instanceof Error ? last : new Error(`upload ${url}: failed`);
}

/**
 * Every source of one harvest. A short harvest (a film's own) asks them all at once: one after another, its search time was used
 * by the first few and the rest were never asked (Skyway, run 53096661503, and Buffalo Creek, 53099089402: Commons and the Library
 * of Congress only, about 20 sources "not asked"). loc.gov's two searches stay one after the other, as one host. What came back is
 * taken in the sources' own order, so the same answers always make the same bank.
 * @param {[string, () => Promise<any[]>][]} sources @param {(name: string, p: () => Promise<any[]>, most: number, into: any[]) => Promise<void>} step
 * @param {any[]} harvested @param {boolean} together
 */
export async function askSources(sources, step, harvested, together) {
  if (!together) { for (const [name, fn] of sources) await step(name, fn, Infinity, harvested); return; }
  /** @type {any[][]} */
  const found = sources.map(() => []);
  const oneHost = (/** @type {string} */ name) => (name === "chronicling-america" || name === "before-loc" ? "loc" : name === "before-commons" ? "commons" : name);
  /** @type {Map<string, number[]>} */
  const chains = new Map();
  sources.forEach(([name], i) => chains.set(oneHost(name), [...(chains.get(oneHost(name)) ?? []), i]));
  // One source that fails costs its own pictures only.
  await Promise.all([...chains.values()].map(async (chain) => {
    for (const i of chain) await step(sources[i][0], sources[i][1], Infinity, found[i]).catch((e) => console.log(`  ${sources[i][0]}: failed (${e?.message ?? e})`));
  }));
  for (const list of found) harvested.push(...list);
}

const minutesSince = (/** @type {number} */ t) => ((Date.now() - t) / 60_000).toFixed(1);

/** @param {any} o @param {any} topic @param {number} indexNo */
/** The bare seed of a subject given by its name alone; withWiki fills the rest. @param {string} subject */
export function subjectSeed(subject) {
  const title = String(subject).trim().replace(/\s+/g, " ");
  const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return { id, title, aliases: [title.toLowerCase()], mustSay: [title.toLowerCase()], year: "", place: "", things: [], commonsCategories: [], commonsQueries: [title], nasaQueries: [], locQueries: [title], footageQueries: [], subject: true };
}

async function buildOne(o, seed) {
  let topic = seed;
  // The article behind the subject: its Commons category and its own pictures. Curated seeds gain the pictures; new subjects gain both.
  const facts = o.download === false && o.source && o.source !== "wikimedia" ? null : await wikiFacts(seed.title).catch((e) => { console.log(`  wikipedia: ${e?.message ?? e}`); return null; });
  if (facts) { topic = withWiki(seed, facts); console.log(`  wikipedia: "${facts.article}", ${facts.images.length} article pictures, category ${facts.categories.join(", ") || "none"}`); }
  else {
    console.log("  wikipedia: no article of this subject found");
    // A refused or empty answer must not narrow a stored bank: what the last build knew of the subject stands (Buffalo Creek, 2 Jan:
    // no year and no other names, and the stored list shrank from 404 to 348).
    const last = await fetch(bankManifestUrl(seed.id, o.base), { signal: AbortSignal.timeout(60_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (last) topic = asLastKnown(seed, last);
  }
  const listed = await reportPicks(topic.id);
  if (listed.length) topic = { ...topic, picks: [...(topic.picks ?? []), ...listed] };
  const stats = { resized: 0, refusedLicence: 0, refusedSmall: 0, refusedDuplicate: 0, refusedLogo: 0, refusedKind: 0, refusedSize: 0, refusedNotPicture: 0, refusedUnrelated: 0, errors: [] };
  const work = join(o.out, topic.id);
  const dir = join(work, "files");
  await mkdir(dir, { recursive: true });
  /** @type {any[]} */
  const harvested = [];
  /** @param {string} name @param {Promise<any[]>} p */
  // The search has its own share of a short harvest (the in-film refresh, --minutes 4): Jeddah run 50332736850 spent its
  // whole 5 minutes asking 18 sources, found 23 candidates and was stopped before one was downloaded (0 -> 0 pictures).
  // A source is not asked past the search deadline, and a slow one is left behind at it; what came back is downloaded.
  const searchEnds = o.searchDeadline ?? Infinity;
  // A source not asked, or left behind, at the search deadline makes this a cut build too: Deepwater run 52038492097
  // (27 Dec) asked one source in its 4 minutes, kept 0, and its empty manifest replaced the stored bank of 354.
  let searchCut = false;
  /** @param {string} name @param {Promise<any[]> | (() => Promise<any[]>)} p @param {number} [most] @param {any[]} [into] */
  const step = async (name, p, most = Infinity, into = harvested) => {
    // --only <step>: ask one source alone (a check of the owner's new reels: --only owner-library --no-upload).
    if (topic.general && name !== "picks") { if (typeof p !== "function") p.catch(() => {}); return; }
    if (o.only && name !== o.only) { if (typeof p !== "function") p.catch(() => {}); return; }
    const left = Math.min(searchEnds - Date.now(), most);
    if (left <= 0) { searchCut = true; if (typeof p !== "function") p.catch(() => {}); console.log(`  ${name}: not asked (the search time is used; downloading what was found)`); return; }
    const ask = typeof p === "function" ? p() : p;
    /** @type {any} */
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(() => resolve(null), Math.min(left, 2 ** 31 - 1)); });
    const began = Date.now();
    const got = await Promise.race([ask, late]);
    clearTimeout(timer);
    if (got === null) { searchCut = true; ask.catch(() => {}); console.log(`  ${name}: left behind at ${left === most ? `its ${Math.round(most / 60_000)} minutes` : "the search deadline"} (downloading what was found)`); return; }
    const list = got;
    (stats.counts ??= {})[name] = (stats.counts[name] ?? 0) + list.length;
    into.push(...list);
    console.log(`  ${name}: ${list.length} candidates (${into === harvested ? `${harvested.length} so far, ` : ""}${minutesSince(began)} min)`);
  };
  // A story nobody prepared (a seed made from the script, or a bare name): its own federal report first, the truest pictures there are.
  const unprepared = topic.auto === true || topic.subject === true;
  /** @type {[string, () => Promise<any[]>][]} */
  const sources = [];
  const add = (/** @type {string} */ name, /** @type {() => Promise<any[]>} */ fn) => { sources.push([name, fn]); };
  if (unprepared && o.reports !== false) add("own-reports", () => harvestOwnReports(topic, o, stats, work));
  add("commons", () => harvestCommons(topic, o, stats, facts?.images ?? []));
  add("nasa", () => harvestNasa(topic, o, stats));
  add("usgs", () => harvestUsgs(topic, o, stats));
  add("loc", () => harvestLoc(topic, o, stats));
  add("chronicling-america", () => harvestNewspapers(topic, o, stats));
  add("nara", () => harvestNara(topic, o, stats));
  add("dvids", () => harvestDvids(topic, o, stats));
  add("smithsonian", () => harvestSmithsonian(topic, o, stats));
  add("europeana", () => harvestEuropeana(topic, o, stats));
  add("internet-archive", () => harvestInternetArchive(topic, o, stats));
  // The more-archives set (ZUPONA_MORE_ARCHIVES=off turns it off, as for the live search).
  if (String(process.env.ZUPONA_MORE_ARCHIVES ?? "on").toLowerCase() !== "off") {
    for (const [name, fn] of MORE_ARCHIVES) add(name, () => fn(topic, o, stats));
  }
  add("stock", () => harvestStock(topic, o, stats));
  // The phase before the event, asked by itself (scripts/bank-phase.mjs): kept apart, so the limit and the walls made for the
  // event's own pictures do not push it out. Without a year nothing can be dated before, so nothing is asked.
  const phase = topic.year && !topic.general ? phaseSearches(topic, facts?.extract ?? "") : null;
  /** @type {any[]} */
  const own = [], general = [];
  if (phase) {
    const asks = (/** @type {string[]} */ queries) => ({ ...topic, commonsCategories: [], commonsQueries: queries, locQueries: queries, title: queries[0] ?? topic.title, aliases: topic.aliases ?? [], things: [], nasaQueries: [] });
    const ownAsk = { ...asks(phase.own), title: topic.title };
    const dated = async (/** @type {Promise<any[]>} */ p, /** @type {any[]} */ into, /** @type {(a: any) => boolean} */ ok) => {
      const all = await p, kept = all.filter(ok);
      // What was found and left out, so a thin phase can be read from the log: no such pictures, or no date on them.
      const out = all.filter((a) => !ok(a)).slice(0, 5).map((a) => `${a.year || "no year"} ${String(a.title).slice(0, 40)}`);
      console.log(`  before: ${all.length} found, ${kept.length} kept${out.length ? `; left out e.g. ${out.join(" | ")}` : ""}`);
      const failed = stats.errors.filter((e) => /^(?:commons|loc) /.test(e));
      if (failed.length) console.log(`  before: ${failed.length} searches refused or failed so far, the last: ${failed.at(-1).slice(0, 120)}`);
      into.push(...kept); return [];
    };
    const ownOk = (/** @type {any} */ a) => knownBefore(a, topic.year) && assetOnTopic(a, topic) && !placeElsewhere(a, topic);
    const generalOk = (/** @type {any} */ a) => generalBefore(a, phase.kinds, topic.year) && assetOnTopic(a, { mustSay: [] });
    add("before-commons", async () => {
      await dated(harvestCommons(ownAsk, o, stats), own, ownOk);
      if (phase.general.length) await dated(harvestCommons(asks(phase.general), o, stats), general, generalOk);
      return [];
    });
    add("before-loc", async () => {
      await dated(harvestLoc(ownAsk, o, stats), own, ownOk);
      // The Library's own search wants the plain words; its records carry their dates.
      if (phase.general.length) await dated(harvestLoc({ ...asks(phase.kinds.flatMap((k) => [`${k.id.replace(/-/g, " ")} construction`, `${k.id.replace(/-/g, " ")} opening`, ...k.queries]).slice(0, 4)), title: topic.title }, o, stats), general, generalOk);
      return [];
    });
  }
  // What the seed asks for beside the event's name (`extraQueries`: hearings, the memorial) and the work of the same kind the story speaks of
  // (`generalQueries`: a drill floor, a crew). DVIDS is otherwise asked only by the event's names. A general one is marked kindOnly.
  /** @type {any[]} */
  const asked = [];
  if (!topic.general && (topic.extraQueries?.length || topic.generalQueries?.length)) {
    add("asked", async () => {
      const ask = (/** @type {string} */ q) => ({ ...topic, title: q, aliases: [], things: [], commonsCategories: [], commonsQueries: [q], locQueries: [], nasaQueries: [], mustSay: [] });
      for (const [queries, general] of /** @type {[string[], boolean][]} */ ([[topic.extraQueries ?? [], false], [topic.generalQueries ?? [], true]])) {
        for (const q of queries) {
          for (const fn of [harvestDvids, harvestCommons]) {
            const got = (await fn(ask(q), o, stats)).filter((a) => (general ? assetOnTopic(a, { mustSay: [] }) && showsScene(a) : assetOnTopic(a, topic) && !placeElsewhere(a, topic)));
            asked.push(...got.map((a) => ({ ...a, phase: "asked", ...(general && !assetOnTopic(a, topic) ? { kindOnly: true, bankTrusted: false } : {}) })));
          }
        }
      }
      console.log(`  asked by the seed: ${asked.filter((a) => a.kindOnly).length} general and ${asked.filter((a) => !a.kindOnly).length} of the event found`);
      return [];
    });
  }
  await askSources(sources, step, harvested, searchEnds !== Infinity);
  // The owner's own Drive library (engine/data/owner-library.json): a folder that is not shared logs one line and is skipped.
  // The in-film refresh skips it (--no-owner-library): downloading and scoring the Drive folder took the whole 12 min of the Jeddah refresh
  // (run 50341661189), so no picture was ever downloaded or uploaded. The nightly build keeps it.
  if (o.ownerLibrary !== false) await step("owner-library", () => harvestOwnerLibrary(topic, o, stats, { downloadUntil: Date.now() + LIBRARY_DOWNLOAD_MS }).catch((e) => { stats.errors.push(`owner library: ${e?.message ?? e}`); return []; }), LIBRARY_MS);
  else console.log("  owner-library: skipped for this build");
  // The topic's own official report (BIG-10 Part 1), resolved from the agency's landing page, plus any --report.pdf.
  const catalog = o.reports ? REPORT_CATALOG[topic.id] ?? [] : [];
  for (const entry of [...o.report.map((url) => ({ title: "", page: url })), ...catalog]) {
    const pdfUrl = await resolveReportPdf(entry.page);
    if (!pdfUrl) { stats.errors.push(`report ${entry.page}: no PDF link found on the page`); continue; }
    await step("report", harvestReport(topic, pdfUrl, o, stats, work, entry.title));
  }
  // C1: the figures inside the topic's own scanned investigation report (public domain, page by page).
  if (o.reports !== false && !unprepared) await step("report-figures", () => harvestReportArchive(topic, o, stats));

  await step("picks", async () => [...pickAssets(topic), ...clipAssets(topic), ...(await figureAssets(topic, work, stats))]);
  // Moving footage without hands: a topic with no hand clip gets moments our own eyes accepted from the videos found above.
  await footageMoments(topic, o, stats, harvested, dir);

  // A topic whose name others share (engine/src/topic-banks.mjs mustSay): only its own pictures are kept.
  const before = harvested.length;
  harvested.splice(0, harvested.length, ...harvested.filter((a) => assetOnTopic(a, topic)));
  stats.refusedUnrelated += before - harvested.length;
  if (before > harvested.length) console.log(`  not this ${topic.title}: ${before - harvested.length} refused (mustSay)`);
  const foreign = separateKind(harvested, topic);
  if (foreign.kindOnly) console.log(`  pictures of the same kind of structure, not of ${topic.title}: ${foreign.kindOnly} ${foreign.dropped ? "dropped (enough of its own)" : "kept, never trusted"}`);

  for (const a of harvested) { const where = a ? placeElsewhere(a, topic) : ""; if (where) a.elsewhere = where; }

  const crowd = capElsewhere(harvested, new Set([...(topic.picks ?? []), ...(topic.figures ?? [])].map((/** @type {any[]} */ p) => p[0])), topic);
  if (crowd) console.log(`  pictures of another structure of the story: ${crowd} left out (the subject has enough of its own)`);

  const pickIds = new Set([...(topic.picks ?? []), ...clipRows(topic), ...(topic.figures ?? [])].map((/** @type {any[]} */ p) => p[0]));
  stats.picked = pickIds;

  // A print whose hand caption says where the photograph is on its card or page (engine/src/bank-captions.mjs) is cut to it.
  for (const a of harvested) { const cut = a ? bankCaption(a)?.crop : null; if (cut && !a.crop) a.crop = cut; }

  // The same file found again by a search: the hand-picked record stays.
  const pageOf = (/** @type {any} */ x) => { try { return decodeURIComponent(String(x ?? "")).replace(/ /g, "_"); } catch { return String(x ?? ""); } };
  const samePage = (/** @type {any} */ x) => pageOf(x).replace("loc.gov/pictures/item/", "loc.gov/item/");
  const pickPages = new Set((topic.picks ?? []).map((/** @type {any[]} */ p) => samePage(p[2])));
  harvested.splice(0, harvested.length, ...harvested.filter((a) => !a || pickIds.has(a.id) || !pickPages.has(samePage(a.sourceUrl))));

  // Exact duplicates (the same bytes under two names) and near-duplicates (the same file title).
  const byHash = new Map();
  const byTitle = new Set();
  /** @type {any[]} */
  const unique = [];
  for (const a of harvested) {
    if (!a) continue;
    const titleKey = String(a.title ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (a.sha1) {
      if (byHash.has(a.sha1)) { stats.refusedDuplicate += 1; continue; }
      byHash.set(a.sha1, a);
    }
    if (titleKey && byTitle.has(titleKey) && a.library !== "owner") { stats.refusedDuplicate += 1; continue; }
    if (titleKey) byTitle.add(titleKey);
    if (o.source && a.source !== o.source) { stats.refusedKind += 1; continue; }
    unique.push(a);
  }

  // Every source gets its turn: Commons alone can answer the whole limit, and a bank of one
  // collection is not the event (NASA's satellite frames and the Library of Congress's prints
  // show what the spill looked like from above and what the coast looked like before it).
  /** @type {Map<string, any[]>} */
  const bySource = new Map();
  for (const a of unique) {
    const key = a.source ?? "other";
    if (!bySource.has(key)) bySource.set(key, []);
    bySource.get(key).push(a);
  }
  // Real motion is the rarest thing a bank holds and the first thing a film asks for (ADD-ON §7):
  // inside each source the clips come first, so a limit never quietly leaves a topic with no footage.
  // Then the hand-picked ones, then those that name the event and show it happening: 400 Deepwater files were kept on 23 Dec without
  // one of the rig on fire, since the beach clean-up came first in the category.
  const rankOf = (/** @type {any} */ a) => (a.kind === "footage" ? 0 : pickIds.has(a.id) || a.fromArticle || a.reportTitle ? 1 : showsEvent(a, topic) ? 2 : 3);
  for (const list of bySource.values()) list.sort((a, b) => rankOf(a) - rankOf(b));
  const ordered = [];
  for (let round = 0; ordered.length < unique.length; round += 1) {
    let added = 0;
    for (const list of bySource.values()) {
      if (list[round]) { ordered.push(list[round]); added += 1; }
    }
    if (!added) break;
  }
  // The owner's AI library never takes a real picture's place: it comes after all of them, and fills only what the limit
  // has left (Old River, 25 Dec: 166 of 300 were library files, and films do not use them now).
  ordered.sort((a, b) => Number(a.library === "owner") - Number(b.library === "owner"));

  const over = capCrowds(ordered, topic.crowds, pickIds);
  if (over) console.log(`  pictures of one kind past its share: ${over} left out`);

  // Grow, never start again (29 Dec): the bank kept from earlier builds stays, and this build downloads only what it does not hold.
  // Deepwater, run 52258107907: 2113 candidates, the deadline stopped the downloads after 418 (366 kept), and the next build
  // would have tried the same first 418 again. A 27-minute film has 372 shots and 290 bank pictures to give them.
  const grown = o.grow && o.download ? await storedBank(o, topic) : null;
  let limit = o.limit;
  // The phase's own candidates, each once: they go first and have their own room beside the limit.
  const seenEarly = new Set();
  // What the event's own sources found from before goes the same way: a full bank must not turn it away.
  const early = [...(phase ? ordered.filter((a) => a.library !== "owner" && !a.kindOnly && knownBefore(a, topic.year)) : []), ...own].map((a) => ({ ...a, phase: "before" })).concat(asked).concat(general.map((a) => ({ ...a, phase: "before", kindOnly: true, bankTrusted: false })))
    .filter((a) => { const key = a.sha1 ?? a.sourceUrl ?? a.id; if (seenEarly.has(key)) return false; seenEarly.add(key); return true; });
  const stored = grown?.assets ?? [];
  const room = {
    own: Math.max(0, BEFORE_MIN - stored.filter((a) => !a.kindOnly && knownBefore(a, topic.year)).length),
    general: Math.max(0, GENERAL_MIN - stored.filter((a) => a.kindOnly && knownBefore(a, topic.year)).length),
    asked: Math.max(0, ASKED_MOST - stored.filter((a) => a.phase === "asked").length),
  };
  if (phase) console.log(`  before the event (${topic.year}): ${own.length} own and ${general.length} general candidates; room for ${room.own} and ${room.general}`);
  if (grown) {
    // Held from before its note to turn: fetched again, so the bank stops serving it on its side.
    grown.assets = standUp(grown.assets, ordered);
    const before = ordered.length;
    ordered.splice(0, ordered.length, ...notStored(ordered, grown.assets));
    limit = Math.max(0, Math.min(o.limit, growMost(o, topic) - grown.assets.length));
    console.log(`  grow: the stored bank holds ${grown.assets.length}; ${before - ordered.length} candidates are already in it, ${ordered.length} are new, up to ${limit} more are kept`);
  }

  // Downloads run several at once and stop at the deadline: one at a time, 1,500 candidates ran past the
  // job's 90 minutes and the whole bank was lost (runs 47261862283, 4 Dec). What finished is kept and uploaded.
  if (early.length) {
    const fresh = grown ? notStored(early, grown.assets) : early;
    const mine = new Set(fresh.map((a) => a.sha1 ?? a.sourceUrl ?? a.id));
    ordered.splice(0, ordered.length, ...fresh, ...ordered.filter((a) => !mine.has(a.sha1 ?? a.sourceUrl ?? a.id)));
  }
  let rest = 0;
  const roomFor = (/** @type {any} */ a) => (a.phase === "asked" ? room.asked > 0 : a.phase === "before" ? room[a.kindOnly ? "general" : "own"] > 0 : rest < limit);
  /** @type {any[]} */
  const kept = [];
  const deadline = o.deadline ?? Infinity;
  let next = 0;
  let inFlight = 0;
  let tried = 0;
  let stoppedAtDeadline = false;
  // Saved as it goes (1 Jan): Skyway's first harvest was stopped at its time limit one second after its downloads ended and
  // before anything was written, so three films started with an empty bank (run 53134460150: 35 downloaded, 0 saved).
  const manifestOf = (/** @type {any[]} */ assets, /** @type {number} */ added) => ({
    version: 1,
    topic: topic.id,
    title: topic.title,
    aliases: topic.aliases ?? [],
    year: topic.year ?? "",
    place: topic.place ?? "",
    builtAt: new Date().toISOString(),
    sources: [...new Set(harvested.map((a) => a?.source).filter(Boolean))],
    counts: {
      assets: assets.length,
      photos: assets.filter((a) => a.kind !== "footage").length,
      footage: assets.filter((a) => a.kind === "footage").length,
      added,
      refused: { licence: stats.refusedLicence, small: stats.refusedSmall, duplicate: stats.refusedDuplicate, logo: stats.refusedLogo, kind: stats.refusedKind, size: stats.refusedSize, notPicture: stats.refusedNotPicture, unrelated: stats.refusedUnrelated },
    },
    errors: stats.errors.slice(0, 20),
    assets,
  });
  let saved = 0;
  let closed = false;
  let saving = Promise.resolve();
  /** @param {boolean} stopping */
  const saveSoFar = (stopping) => (saving = saving.then(async () => {
    const fresh = onceOnly(kept, pickIds);
    if (closed || !o.download || !fresh.length || (!stopping && fresh.length === saved)) return;
    const manifest = manifestOf([...(grown?.assets ?? []), ...fresh], fresh.length);
    await writeManifest(work, manifest);
    saved = fresh.length;
    console.log(`  saved so far: ${manifest.assets.length} pictures of ${topic.id}${stopping ? " (the harvest was stopped)" : ""}`);
    if (o.upload) await upload(o, [{ manifest, cut: true, topic, added: grown ? fresh : null }]);
  }).catch((e) => console.log(`  not saved yet: ${e instanceof Error ? e.message : e}`)));
  // Stopped while downloading: save, then leave. Downloads done: the build is a moment from its own end, so it is left to finish.
  o.stopNow = () => (closed ? null : saveSoFar(true));
  const ticker = setInterval(() => saveSoFar(false), o.saveEveryMs);
  const worker = async () => {
    while (next < ordered.length) {
      if (Date.now() > deadline) { stoppedAtDeadline = true; return; }
      const asset = ordered[next++];
      if (!roomFor(asset)) continue;
      // The place is taken before the download, and given back when the file does not come.
      const slot = asset.phase === "asked" ? "asked" : asset.phase === "before" ? (asset.kindOnly ? "general" : "own") : null;
      if (slot) room[slot] -= 1; else rest += 1;
      inFlight += 1;
      let row = null;
      try { row = o.download ? await within(fetchAsset(asset, dir, o, stats), Math.min(ASSET_MS, deadline + GRACE_MS / 2 - Date.now()), "download") : asset; }
      catch (e) { stats.errors.push(`download ${asset?.url ?? "?"}: ${e instanceof Error ? e.message : e}`); }
      inFlight -= 1;
      tried += 1;
      if (tried % 50 === 0) console.log(`  downloaded ${tried} of ${ordered.length} candidates, kept ${kept.length}`);
      if (!row) { if (slot) room[slot] += 1; else rest -= 1; continue; }
      if (!o.download) { row.file = null; }
      kept.push({
        ...row,
        kind: row.kind === "footage" ? "footage" : row.kind,
        addedAt: new Date().toISOString(),
      });
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, o.download ? o.concurrency : 1) }, worker));
  if (stoppedAtDeadline) {
    stats.errors.push(`deadline: stopped after ${tried} of ${ordered.length} candidates; ${kept.length} kept and uploaded`);
    console.log(`  deadline reached: ${kept.length} kept from ${tried} tried`);
  }

  // A hand-picked picture is why the seed was written: one that did not come down is asked for again, alone, and its loss is said.
  // (Deepwater, run 51426428498: all nine were lost and the log did not say so.)
  if (o.download && pickIds.size) {
    const have = () => new Set(kept.map((a) => a.id));
    const chosen = ordered.filter((a) => pickIds.has(a.id));
    for (const asset of chosen.filter((a) => !have().has(a.id))) {
      const row = await within(fetchAsset(asset, dir, o, stats), Math.min(ASSET_MS, deadline + GRACE_MS - Date.now()), "pick").catch((e) => { asset.lost = e instanceof Error ? e.message : String(e); return null; });
      if (row) kept.push({ ...row, addedAt: new Date().toISOString() });
      else { const why = `pick ${asset.id} lost: ${asset.lost ?? "not usable"}`; stats.errors.unshift(why); console.log(`  ! ${why}`); }
    }
    for (const a of kept) delete a.lost;
    console.log(`  picks kept: ${chosen.filter((a) => have().has(a.id)).length} of ${pickIds.size}`);
  }

  // The same bytes under two names (a museum files one stereograph several times) is known only after the download.
  const once = onceOnly(kept, pickIds);
  stats.refusedDuplicate += kept.length - once.length;
  kept.splice(0, kept.length, ...once);
  // One photograph scanned by two archives is two files: compared by what they show, the larger stays.
  if (o.download && (await hasFfmpeg())) {
    const distinct = await largestOfEach(kept, dir);
    if (distinct.length < kept.length) console.log(`  the same photograph twice: ${kept.length - distinct.length} smaller copies left out`);
    stats.refusedDuplicate += kept.length - distinct.length;
    kept.splice(0, kept.length, ...distinct);
  }

  // What this build adds to the stored bank: never a photograph the bank already holds from another archive's scan.
  const added = [...kept];
  if (grown) {
    const again = o.download && (await hasFfmpeg()) ? await sameAsStored(kept, grown.assets, dir, o, topic.id) : new Set();
    if (again.size) console.log(`  grow: ${again.size} new pictures are scans of pictures the bank holds, left out`);
    stats.refusedDuplicate += again.size;
    added.splice(0, added.length, ...kept.filter((a) => !again.has(a)));
    kept.splice(0, kept.length, ...grown.assets, ...added);
    console.log(`  grow: ${added.length} added to the ${grown.assets.length} stored`);
  }

  clearInterval(ticker);
  closed = true;
  await saving;
  const manifest = manifestOf(kept, added.length);
  await writeManifest(work, manifest);
  const p = phaseCounts(kept, topic.year);
  console.log(`  phases of ${topic.id} (${topic.year || "no year"}): before ${p.before}, before general ${p.beforeGeneral}, during ${p.during}, after ${p.after}, time unknown ${p.unknown}`);
  return { manifest, stats, cut: stoppedAtDeadline || searchCut, topic, added: grown ? added : null };
}

/** Written beside, then renamed: a process stopped mid-write leaves the last whole manifest. @param {string} work @param {any} manifest */
async function writeManifest(work, manifest) {
  await writeFile(join(work, "manifest.json.part"), JSON.stringify(manifest, null, 1));
  await rename(join(work, "manifest.json.part"), join(work, "manifest.json"));
}

/** The longest a stopped harvest may take to save what it has. */
export const STOP_SAVE_MS = 3 * 60_000;

/** The topics films are made of (v5 scripts and the owner's own films): their banks grow to this many assets. */
export const GROW_TOPICS = new Set(["deepwater-horizon", "teton-dam", "johnstown-flood", "st-francis-dam", "old-river-control", "oroville-dam"]);
/** 1000 assets is about 0.9 GB a bank (Deepwater: 365 assets, 317 MB on 28 Dec); the other topics keep the --limit. */
/**
 * The sources that gave nothing and said why: broken, not empty. DVIDS refused its key in five builds before anyone read that far.
 * @param {Record<string, number>} counts candidates each source gave @param {string[]} errors
 */
export function brokenSources(counts, errors) {
  return Object.keys(counts).filter((name) => {
    const words = name.replace(/-/g, " ");
    return counts[name] === 0 && errors.some((e) => e.startsWith(`${words}:`) || e.startsWith(`${words} "`) || e.startsWith(`${words} footage`) || e.startsWith(`${name}:`) || e.startsWith(`${name} "`));
  }).sort();
}

export const GROW_MOST = 1000;
/** The most a bank keeps of what its seed asks beside the event's name (`extraQueries`, `generalQueries`): its own room. */
export const ASKED_MOST = 160;
/** The most a grown bank may hold. @param {any} o @param {any} topic */
export function growMost(o, topic) {
  if (Number(o.most) > 0) return Number(o.most);
  return GROW_TOPICS.has(topic?.id) ? Math.max(GROW_MOST, o.limit) : o.limit;
}

/** The seed with the year and names the stored bank was built with. @param {any} seed @param {any} last its manifest */
export function asLastKnown(seed, last) {
  const names = (last.aliases ?? []).filter((/** @type {string} */ n) => String(n).length >= 8);
  return {
    ...seed, year: seed.year || last.year || "", place: seed.place || last.place || "",
    aliases: [...new Set([...(seed.aliases ?? []), ...(last.aliases ?? [])])],
    ...(seed.mustSay?.length ? { mustSay: [...new Set([...seed.mustSay, ...names.map((/** @type {string} */ n) => n.toLowerCase())])] } : {}),
  };
}

/** The stored bank of this topic, its assets a film may still use; null when there is none or it cannot be read. @param {any} o @param {any} topic */
async function storedBank(o, topic) {
  const there = await fetch(bankManifestUrl(topic.id, o.base), { signal: AbortSignal.timeout(60_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!Array.isArray(there?.assets) || !there.assets.length) return null;
  return { assets: storedStillUsable(there.assets, topic) };
}

/**
 * The stored assets a grown bank keeps: each once, with a file, and of this event under today's walls (the owner's library and the
 * pictures of the same kind of structure as they were). @param {any[]} assets @param {any} topic
 */
export function storedStillUsable(assets, topic) {
  const seen = new Set();
  return (assets ?? []).filter((a) => {
    if (!a || !a.file || !a.id || seen.has(a.id)) return false;
    seen.add(a.id);
    // One the before-phase search added that today's rule no longer dates as before leaves the list (its file stays).
    if (a.phase === "before" && topic.year && !knownBefore(a, topic.year)) return false;
    return a.library === "owner" || a.kindOnly || (assetOnTopic(a, topic) && !placeElsewhere(a, topic));
  });
}

/** The stored assets less those a candidate now says to turn and that were never turned. @param {any[]} stored @param {any[]} candidates */
export function standUp(stored, candidates) {
  const turn = new Set((candidates ?? []).filter((c) => turnFilter(String(c?.fileUrl ?? ""))).map((c) => String(c.id)));
  return (stored ?? []).filter((a) => a.turned || !turn.has(String(a.id)));
}

/** Candidates the stored bank does not hold already: by id, by the file's hash, by its page. @param {any[]} candidates @param {any[]} stored */
export function notStored(candidates, stored) {
  const ids = new Set(), hashes = new Set(), pages = new Set();
  for (const a of stored ?? []) {
    if (a?.id) ids.add(String(a.id));
    if (a?.sha1) hashes.add(String(a.sha1));
    const page = String(a?.sourceUrl ?? a?.page ?? "").trim();
    if (page && a?.kind !== "footage") pages.add(page);
  }
  return (candidates ?? []).filter((a) => {
    if (!a) return false;
    if (ids.has(String(a.id)) || (a.sha1 && hashes.has(String(a.sha1)))) return false;
    // Several clips may share one page (moments of a long film); a photograph's page is the photograph.
    const page = String(a.sourceUrl ?? a.page ?? "").trim();
    return !(page && a.kind !== "footage" && pages.has(page));
  });
}

/**
 * The new photographs that are another scan of a photograph the stored bank holds (scripts/same-picture.mjs), read from the
 * stored thumbs. A thumb that cannot be read leaves its picture out of the comparison. @param {any[]} fresh @param {any[]} stored
 * @param {string} dir @param {any} o @param {string} topicId @returns {Promise<Set<any>>}
 */
async function sameAsStored(fresh, stored, dir, o, topicId) {
  const photo = (/** @type {any} */ a) => a && a.kind !== "footage" && a.library !== "owner" && a.width && a.height;
  const mine = fresh.filter((a) => photo(a) && a.file);
  const theirs = stored.filter((a) => photo(a) && (a.thumb || a.file));
  if (!mine.length || !theirs.length) return new Set();
  /** @type {any[]} */
  const pictures = [];
  let i = 0;
  const reads = theirs.map(() => /** @type {any} */ (null));
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let k = i++; k < theirs.length; k = i++) {
      const a = theirs[k];
      const bytes = await fetch(bankFileUrl(topicId, a.thumb || a.file, o.base), { signal: AbortSignal.timeout(30_000) }).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
      reads[k] = bytes ? await pixels(Buffer.from(bytes), a.width, a.height, 240) : null;
    }
  }));
  pictures.push(...reads);
  for (const a of mine) pictures.push(await pixels(join(dir, a.file), a.width, a.height, 240));
  const out = new Set();
  for (const [x, y] of samePairs(pictures)) {
    const [s, f] = x < theirs.length ? [x, y] : [y, x];
    if (s < theirs.length && f >= theirs.length) out.add(mine[f - theirs.length]);
  }
  return out;
}

/**
 * A build the deadline cut, with less to use than the stored bank, never replaces it. A build that kept nothing never
 * replaces a bank that has pictures, cut or not (an empty answer is a failed harvest, not proof the pictures are gone).
 * @param {any} stored its index entry, with `usable` when its manifest was read @param {number} kept the new build's usable pictures @param {boolean} cut
 */
export function keepStored(stored, kept, cut) {
  const had = stored?.usable ?? stored?.assets ?? 0;
  return had > kept && (Boolean(cut) || kept === 0);
}

/**
 * The pictures of a bank a film may use for its own event under today's walls: not files. (25 Dec: cut builds of 248 and 46 lost to
 * stored banks of 385 and 118 files, of which only 223 and 14 passed the walls.) @param {any[]} assets @param {any} topic
 */
export function usableCount(assets, topic) {
  return (assets ?? []).filter((a) => a && !a.kindOnly && a.library !== "owner" && assetOnTopic(a, topic) && !placeElsewhere(a, topic)).length;
}

/** Fewer own pictures than this and pictures of the same kind of structure may stand in. */
const OWN_ENOUGH = 40;
/**
 * A seed made from a script also lets in pictures of the same KIND of thing ("spillway", "suspension bridge"): another dam, another
 * bridge. They are never the event's own (no bankTrusted), and they go altogether once the subject has enough of its own.
 * Changes the list in place. @param {any[]} list @param {any} topic
 */
export function separateKind(list, topic) {
  const kindWords = new Set(KINDS.flatMap((k) => k.must));
  const own = (topic.mustSay ?? []).filter((/** @type {string} */ m) => !kindWords.has(m));
  if (!own.length || own.length === (topic.mustSay ?? []).length) return { kindOnly: 0, dropped: false };
  const narrow = { ...topic, mustSay: own };
  const others = list.filter((a) => a && !assetOnTopic(a, narrow));
  const dropped = list.length - others.length >= OWN_ENOUGH;
  for (const a of others) { a.kindOnly = true; a.bankTrusted = false; }
  if (dropped) list.splice(0, list.length, ...list.filter((a) => a && !a.kindOnly));
  return { kindOnly: others.length, dropped };
}

/** Pictures kept of each other structure a story names, once the subject has enough of its own. */
const ELSEWHERE_MOST = 12;
/** Words of a thing going wrong, as against a view of the place ("floodway" and "flood control" are not a flood). */
const HAPPENING = /\b(?:flood(?:ed|ing|waters?|s)|flood (?!control)|crevasse|breach\w*|ruptur\w*|collaps\w*|wreck\w*|ruins?|submerged|explo\w*|on fire)\b/i;
/**
 * Another structure of the same story must not drown the subject: Old River, run 51725742264, kept 219 of 300 files of the
 * Morganza Spillway. Changes the list in place; hand-picked pictures always stay, and so do those of the event's own year (the
 * 1973 flood at Morgan City lost its places to restaurants, 25 Dec). The places go first to pictures that show the event
 * happening. Returns how many were left out.
 * @param {any[]} list @param {Set<string>} keep ids that stay @param {any} [topic] its seed: the event's year
 */
export function capElsewhere(list, keep = new Set(), topic = null) {
  if (list.filter((a) => a && !a.elsewhere).length < OWN_ENOUGH) return 0;
  /** @type {Map<string, number>} */
  const seen = new Map();
  const before = list.length;
  const stays = (/** @type {any} */ a) => !a?.elsewhere || keep.has(a.id) || Boolean(topic?.year && String(a.year ?? "").startsWith(String(topic.year)));
  const asks = list.filter((a) => !stays(a));
  const happening = (/** @type {any} */ a) => Number(HAPPENING.test(`${a.title ?? ""} ${a.caption ?? ""}`));
  asks.sort((a, b) => happening(b) - happening(a));
  const out = new Set(asks.filter((a) => {
    seen.set(a.elsewhere, (seen.get(a.elsewhere) ?? 0) + 1);
    return /** @type {number} */ (seen.get(a.elsewhere)) > ELSEWHERE_MOST;
  }));
  list.splice(0, list.length, ...list.filter((a) => !out.has(a)));
  return before - list.length;
}

/**
 * A seed's `crowds` ([words, most]): one kind of picture must not take the places of the rest. The first `most` in the
 * list's order stay, and hand-picked ones always. Changes the list in place; returns how many were left out.
 * @param {any[]} list @param {[string, number][] | undefined} crowds @param {Set<string>} keep ids that stay
 */
export function capCrowds(list, crowds, keep = new Set()) {
  if (!crowds?.length) return 0;
  const rules = crowds.map(([words, most]) => ({ words: new RegExp(words, "i"), most, seen: 0 }));
  const before = list.length;
  list.splice(0, list.length, ...list.filter((a) => {
    if (keep.has(a?.id)) return true;
    const rule = rules.find((r) => r.words.test(`${a?.title ?? ""} ${a?.caption ?? ""}`));
    return !rule || ++rule.seen <= rule.most;
  }));
  return before - list.length;
}

/** @param {any} o @param {any[]} built the banks to store @param {any[]} [indexed] every bank of this run stored so far, these included */
async function upload(o, built, indexed = built) {
  const token = process.env.STUDIO_TOKEN;
  if (!token) {
    console.log("No STUDIO_TOKEN: the bank is written locally only.", );
    return false;
  }
  const stored = await fetch(bankIndexUrl(o.base)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  for (const b of built) {
    const { manifest } = b;
    const topic = manifest.topic;
    const old = (stored?.topics ?? []).find((/** @type {any} */ t) => t.id === topic);
    // The stored manifest is read only when its file count alone would keep it; unread, the file count decides.
    let weighed = old;
    const seed = b.topic ?? topic;
    const fresh = usableCount(manifest.assets, seed);
    // This run's own saved-so-far bank is not a bank to protect from this run.
    const ours = o.replaced?.has(topic);
    if (!ours && keepStored(old, fresh, b.cut)) {
      const there = await fetch(bankManifestUrl(topic, o.base), { signal: AbortSignal.timeout(60_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (Array.isArray(there?.assets)) weighed = { ...old, usable: usableCount(there.assets, seed) };
    }
    if (!ours && keepStored(weighed, fresh, b.cut)) {
      // Only the time of this try is noted, so the next night starts with another topic.
      b.kept = { ...old, triedAt: manifest.builtAt };
      console.log(`  ${topic}: cut at the deadline with ${fresh} usable, the stored bank has ${weighed.usable ?? old.assets}: the stored bank stays`);
      continue;
    }
    let files = 0;
    // Six at once: one at a time, 406 files took 10 of the job's 90 minutes. The manifest goes last, when every file it names is there.
    // A grown bank sends only its new files: the stored ones are already there.
    const names = [...new Set((b.added ?? manifest.assets).filter((/** @type {any} */ a) => a.file).flatMap((/** @type {any} */ a) => [a.file, a.thumb]).filter(Boolean))].filter((name) => !o.sent?.has(`${topic}/${name}`));
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let name = names.shift(); name; name = names.shift()) { await putFile(bankFileUrl(topic, name, o.base), token, await readFile(join(o.out, topic, "files", name))); o.sent?.add(`${topic}/${name}`); files += 1; }
    }));
    await putFile(bankManifestUrl(topic, o.base), token, JSON.stringify(manifest));
    o.replaced?.add(topic);
    console.log(`  uploaded ${topic}: ${files} files + manifest`);
  }
  // The index last: a reader that asks while the upload runs sees the old, complete bank or none.
  const previous = await fetch(bankIndexUrl(o.base)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  /** @type {Map<string, any>} */
  const topics = new Map((previous?.topics ?? []).map((t) => [t.id, t]));
  for (const { manifest, kept } of indexed) {
    if (kept) { topics.set(manifest.topic, kept); continue; }
    const seed = BANK_TOPICS.find((t) => t.id === manifest.topic) ?? { id: manifest.topic, title: manifest.title, aliases: manifest.aliases, year: manifest.year, place: manifest.place };
    topics.set(manifest.topic, bankIndexEntry(seed, manifest.assets, manifest.builtAt));
  }
  await putFile(bankIndexUrl(o.base), token, JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), topics: [...topics.values()] }));
  return true;
}

async function main() {
  const o = args(process.argv.slice(2));
  if (o.match && !o.topic) {
    const found = topicForQuery(BANK_TOPICS, o.match);
    if (!found) { console.log(`No bank for "${o.match}": the film uses the free sources as before.`); return; }
    o.topic = found.id;
  }
  // The film stops its harvest at a time limit (scripts/bank-for-film.mjs): what is downloaded is saved first.
  process.once("SIGTERM", async () => {
    setTimeout(() => process.exit(0), STOP_SAVE_MS).unref();
    const saving = o.stopNow ? o.stopNow() : undefined;
    if (saving === null) return;
    await saving;
    process.exit(0);
  });
  if (o.help || !o.topic) {
    console.log(HELP);
    if (!o.topic) process.exitCode = 1;
    return;
  }
  // C1: a topic pack is the unit the owner writes, so a pack can be harvested directly. A pack the seed list
  // does not know yet becomes a seed from its own fields, so a new subject needs no code before its bank exists.
  const seeds = [...BANK_TOPICS, GENERAL_SEED];
  if (o.pack) {
    try {
      const pack = JSON.parse(await readFile(join("engine", "data", "topic-packs", `${String(o.pack).replace(/\.json$/, "")}.json`), "utf8"));
      o.topic = String(pack.slug ?? pack.topic ?? o.pack);
      const seed = seeds.find((t) => t.id === o.topic) ?? bankSeedFromPack(pack);
      if (!seeds.some((t) => t.id === seed.id)) seeds.push(seed);
    } catch (error) {
      console.error(`No topic pack "${o.pack}": ${error instanceof Error ? error.message : error}`);
      process.exitCode = 1;
      return;
    }
  }
  // D1: "all" also covers every topic pack (a pack the seed list does not know yet becomes a seed from its own fields).
  if (o.topic === "all") {
    try {
      for (const f of (await readdir(join("engine", "data", "topic-packs"))).filter((n) => n.endsWith(".json") && n !== "index.json")) {
        const seed = bankSeedFromPack(JSON.parse(await readFile(join("engine", "data", "topic-packs", f), "utf8")));
        if (seed.id && !seeds.some((t) => t.id === seed.id || t.aliases?.includes(seed.id))) seeds.push(seed);
      }
    } catch { /* the built-in seeds still run */ }
  }
  // D1: a seed file (made from a film's own script, engine/src/bank-seed-auto.mjs) is a topic the list does not know yet.
  if (o.seedFile) {
    try {
      const seed = JSON.parse(await readFile(o.seedFile, "utf8"));
      if (!seeds.some((t) => t.id === seed.id)) seeds.push(seed);
      o.topic = o.topic || seed.id;
    } catch (error) { console.error(`No seed file "${o.seedFile}": ${error instanceof Error ? error.message : error}`); process.exitCode = 1; return; }
  }
  const wanted = o.topic.split(",").map((/** @type {string} */ s) => s.trim());
  let list = o.topic === "all" ? seeds : seeds.filter((t) => wanted.includes(t.id));
  // A subject nobody prepared ("Vajont Dam disaster"): its seed is made from its name and its encyclopedia article.
  if (!list.length && /\s/.test(o.topic.trim())) list = [subjectSeed(o.topic)];
  if (!list.length) { console.error(`No topic "${o.topic}".\n${HELP}`); process.exitCode = 1; return; }
  await mkdir(o.out, { recursive: true });
  /** @type {any[]} */
  const built = [];
  const several = list.length > 1;
  if (several) list = oldestFirst(list, (await fetch(bankIndexUrl(o.base), { signal: AbortSignal.timeout(30_000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null))?.topics);
  if (several) console.log(`Oldest bank first: ${list.map((t) => t.id).join(", ")}`);
  const start = Date.now();
  for (const [n, topic] of list.entries()) {
    if (several && Date.now() - start > RUN_START_MS) { console.log(`\nStopped after ${minutesSince(start)} min; left for the next run: ${list.slice(n).map((t) => t.id).join(", ")}`); break; }
    console.log(`\n${topic.title} (${topic.id})`);
    const began = Date.now();
    // Each topic has its own download time: one shared deadline left later topics with nothing, to be stored over a good bank.
    if (several && o.minutes > 0) o.deadline = Math.min(began + o.minutes * 60_000, start + RUN_END_MS);
    let result;
    try { result = await buildOne(o, topic); }
    catch (error) {
      if (!several) throw error;
      console.error(`  ${topic.id} failed: ${error instanceof Error ? error.message : error}`); process.exitCode = 1; continue;
    }
    const { manifest, stats, cut } = result;
    const item = { manifest, cut, topic: result.topic, added: result.added };
    built.push(item);
    console.log(`  kept ${manifest.counts.assets} (${manifest.counts.photos} photos, ${manifest.counts.footage} footage) from ${manifest.sources.join(", ") || "no source answered"}`);
    console.log(`  resized ${stats.resized} oversized pictures to <= ${MAX_PICTURE_WIDTH} px`);
  if (stats.stereoCut) console.log(`  stereo cards cut to one view: ${stats.stereoCut}`);
    console.log(`  kept by source: ${Object.entries(manifest.assets.reduce((m, a) => ({ ...m, [a.source]: (m[a.source] ?? 0) + 1 }), {})).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}`);
    console.log(`  refused: ${stats.refusedLicence} licence, ${stats.refusedSmall} small, ${stats.refusedDuplicate} duplicate, ${stats.refusedLogo} logo, ${stats.refusedSize} oversized, ${stats.refusedNotPicture} not a picture, ${stats.refusedUnrelated} unrelated`);
    for (const x of (stats.samples ?? []).filter((/** @type {any} */ y) => y.kind !== "unrelated").slice(0, 25)) console.log(`    refused ${x.kind}: ${x.title} (${x.detail})`);
    for (const e of manifest.errors) console.log(`  ! ${e}`);
    const broken = brokenSources(stats.counts ?? {}, stats.errors);
    if (broken.length) console.log(`  SOURCES BROKEN: ${broken.join(", ")}`);
    console.log(`  ${topic.id}: built in ${minutesSince(began)} min`);
    // Stored at once: a run that is stopped later keeps every finished topic. The index takes all of this run's banks each time.
    if (o.upload) {
      const sent = Date.now();
      try { await upload(o, [item], built); console.log(`  ${topic.id}: stored in ${minutesSince(sent)} min`); }
      catch (error) {
        if (!several) throw error;
        built.pop(); console.error(`  ${topic.id} not stored: ${error instanceof Error ? error.message : error}`); process.exitCode = 1;
      }
    }
  }
  console.log("\nTopic | assets | photos | footage | bytes");
  let total = 0;
  for (const { manifest } of built) {
    const bytes = manifest.assets.reduce((n, a) => n + (Number(a.bytes) || 0), 0);
    total += bytes;
    console.log(`${manifest.topic} | ${manifest.counts.assets} | ${manifest.counts.photos} | ${manifest.counts.footage} | ${(bytes / 1e6).toFixed(1)} MB`);
  }
  console.log(`all | ${built.reduce((n, b) => n + b.manifest.counts.assets, 0)} | | | ${(total / 1e6).toFixed(1)} MB`);
  if (!o.upload || !process.env.STUDIO_TOKEN) console.log(`\nRead them from ${o.out}/ (not in git).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // A source left behind at the search deadline may still hold a socket open: the harvest ends when its work is done.
  main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => process.exit());
}
