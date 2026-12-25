/**
 * Helpers for scripts/build-bank.mjs, kept apart so they can be tested with a mocked network:
 *  - a polite HTTP client (descriptive User-Agent, per-host throttle with jitter, Retry-After, backoff);
 *  - image sizing and the local downscale (ffmpeg) that replaces the old "oversized" refusal;
 *  - Commons thumb URLs and LoC IIIF URLs;
 *  - the parsers of the free archives (LoC JSON, NARA, DVIDS, Smithsonian, Europeana, Internet Archive, and the
 *    "more archives" set: NYPL, Digital Commonwealth, Flickr Commons, NASA SVS, Cleveland, Rijksmuseum, Wellcome, DigitalNZ).
 * Every parser returns bank candidates with rights recorded; anything whose own record does not say
 * public domain / CC0 / CC BY is dropped and counted in `stats.refusedLicence`.
 */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { OFFICIAL_MAKER, TALK_FILM, archiveDrama, orderArchiveFilms } from "../engine/src/film-media.mjs";

/** A descriptive, generic User-Agent (Wikimedia asks for one that names the tool and says how it behaves). */
export const UA = "ZuponaBankBuilder/1.1 (open-licence documentary picture bank; throttled, honours Retry-After)";
export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // the Worker's bank file limit
export const MAX_PICTURE_WIDTH = 1920;
/** Above this a picture is not worth downloading even to shrink it. */
export const MAX_SOURCE_BYTES = 150 * 1024 * 1024;

/** Replaceable in tests: the network, the clock and the process runner. */
export const net = {
  fetch: (/** @type {any[]} */ ...a) => /** @type {any} */ (globalThis.fetch)(...a),
  sleep: (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms)),
  run: promisify(execFile),
  now: () => Date.now(),
};

/** Least gap between two requests to one host, in ms (jitter is added on top). */
const HOST_GAP = [
  [/(^|\.)wikimedia\.org$/, 1000],
  // loc.gov's own published limits (loc.gov/apis/json-and-yaml/working-within-limits): the JSON API 20 a minute, images and media
  // 150 a minute; going over blocks the address for an hour, which is why the runners got 0 from it (900 ms was 66 a minute).
  [/^(tile|cdn)\.loc\.gov$/, 450],
  [/(^|\.)loc\.gov$/, 3200],
  [/(^|\.)archive\.org$/, 500],
  [/(^|\.)archives\.gov$/, 500],
  [/(^|\.)nypl\.org$/, 500],
  [/(^|\.)digitalcommonwealth\.org$/, 600],
  [/(^|\.)flickr\.com$/, 400],
  [/(^|\.)svs\.gsfc\.nasa\.gov$/, 700],
  [/(^|\.)clevelandart\.org$/, 300],
  [/(^|\.)rijksmuseum\.nl$/, 500],
  [/(^|\.)wellcomecollection\.org$/, 300],
  [/(^|\.)digitalnz\.org$/, 500],
];
/** @type {Map<string, number>} */
const lastCall = new Map();

/** @param {string} url */
async function throttle(url) {
  let host = "";
  try { host = new URL(url).hostname; } catch { return; }
  const gap = HOST_GAP.find(([re]) => /** @type {RegExp} */ (re).test(host))?.[1];
  if (!gap) return;
  const key = host.replace(/^(upload|commons)\./, "");
  const wait = (lastCall.get(key) ?? 0) + Number(gap) + Math.floor(Math.random() * 250) - net.now();
  if (wait > 0) await net.sleep(wait);
  lastCall.set(key, net.now());
}

/** Seconds a Retry-After header asks for (a number or an HTTP date), capped at one minute. @param {any} res */
export function retryAfterMs(res) {
  const raw = res?.headers?.get?.("retry-after");
  if (!raw) return 0;
  const secs = Number(raw);
  if (Number.isFinite(secs)) return Math.min(60_000, Math.max(0, secs * 1000));
  const at = Date.parse(raw);
  return Number.isFinite(at) ? Math.min(60_000, Math.max(0, at - net.now())) : 0;
}

/**
 * One polite HTTP call: User-Agent, per-host throttle, timeout, and retries with backoff on 429/5xx
 * and on network errors, waiting as long as Retry-After says. A source that stays away fails after
 * `attempts` and never stops the rest of the harvest.
 * @param {string} url @param {RequestInit} [init] @param {{ timeoutMs?: number, attempts?: number }} [o]
 */
export async function http(url, init = {}, o = {}) {
  let last = null;
  const attempts = o.attempts ?? 4;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt) {
      const backoff = 1500 * 2 ** (attempt - 1) + Math.floor(Math.random() * 500);
      await net.sleep(Math.max(backoff, retryAfterMs(last)));
    }
    await throttle(url);
    try {
      const res = await net.fetch(url, { ...init, headers: { "user-agent": UA, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(o.timeoutMs ?? 45_000) });
      if (res.status === 429 || res.status >= 500) { last = res; continue; }
      return res;
    } catch (error) {
      last = error;
    }
  }
  if (last instanceof Error) throw last;
  return last;
}

/** Image width and height out of the file's own header (JPEG, PNG, WebP, GIF). @param {Buffer} buf */
export function probeImage(buf) {
  try {
    if (buf.length > 24 && buf.toString("ascii", 1, 4) === "PNG") return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), ext: "png" };
    if (buf.toString("ascii", 0, 3) === "GIF") return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8), ext: "gif" };
    if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
      const kind = buf.toString("ascii", 12, 16);
      if (kind === "VP8X") return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3), ext: "webp" };
      if (kind === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff, ext: "webp" };
      if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1, ext: "webp" }; }
    }
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let i = 2;
      while (i < buf.length - 9) {
        if (buf[i] !== 0xff) { i += 1; continue; }
        const marker = buf[i + 1];
        const len = buf.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7), ext: "jpg" };
        }
        i += 2 + len;
      }
    }
  } catch {
    // A truncated or odd header is not an image we can size.
  }
  return null;
}

/**
 * Shrink a picture to at most `maxWidth` px wide and `maxBytes` with ffmpeg (JPEG out), trying lower
 * qualities until it fits. Null when ffmpeg is not there or nothing fits: the caller then refuses it
 * as oversized, which is now the rare case instead of the rule.
 * @param {Buffer} buf @param {{ maxWidth?: number, maxBytes?: number }} [o]
 */
export async function fitImage(buf, o = {}) {
  const maxWidth = o.maxWidth ?? MAX_PICTURE_WIDTH;
  const maxBytes = o.maxBytes ?? MAX_UPLOAD_BYTES;
  const dir = await mkdtemp(join(tmpdir(), "bank-fit-"));
  try {
    const input = join(dir, "in.bin");
    const output = join(dir, "out.jpg");
    await writeFile(input, buf);
    for (const q of [3, 5, 8, 12, 18]) {
      await net.run(process.env.FFMPEG_PATH || "ffmpeg", [
        "-hide_banner", "-loglevel", "error", "-y", "-i", input, "-frames:v", "1",
        "-vf", `scale='min(${maxWidth},iw)':-2`, "-q:v", String(q), output,
      ], { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 });
      const out = await readFile(output);
      if (out.length <= maxBytes) {
        const probe = probeImage(out);
        return { buf: out, width: probe?.width ?? null, height: probe?.height ?? null, ext: "jpg" };
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Cut a picture with an ffmpeg filter and keep the result under the file cap (the newspaper close-up,
 * BIG-10 Part 1: the crop is the asset, so the film's ordinary slow push lands on the headline).
 * Null when ffmpeg is not there or nothing fits, which leaves the caller its whole page.
 * @param {Buffer} buf @param {string} filter @param {{ maxBytes?: number }} [o]
 */
export async function cropImage(buf, filter, o = {}) {
  const maxBytes = o.maxBytes ?? MAX_UPLOAD_BYTES;
  const dir = await mkdtemp(join(tmpdir(), "bank-crop-"));
  try {
    const input = join(dir, "in.bin");
    const output = join(dir, "out.jpg");
    await writeFile(input, buf);
    for (const q of [3, 5, 8, 12]) {
      await net.run(process.env.FFMPEG_PATH || "ffmpeg", [
        "-hide_banner", "-loglevel", "error", "-y", "-i", input, "-frames:v", "1", "-vf", filter, "-q:v", String(q), output,
      ], { timeout: 180_000, maxBuffer: 8 * 1024 * 1024 });
      const out = await readFile(output);
      if (out.length <= maxBytes) {
        const probe = probeImage(out);
        return { buf: out, width: probe?.width ?? null, height: probe?.height ?? null, ext: "jpg" };
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * The Commons thumbnail URL of an original (`.../commons/a/ab/X.jpg` to `.../commons/thumb/a/ab/X.jpg/1920px-X.jpg`).
 * A format that a thumb renders as another type (tif, svg) gets the thumb suffix Commons uses.
 * @param {string} url @param {number} [width]
 */
export function commonsThumbUrl(url, width = MAX_PICTURE_WIDTH) {
  const m = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/((?:archive\/)?[0-9a-f]\/[0-9a-f]{2}\/)([^/?]+)$/i.exec(String(url).split("?")[0]);
  if (!m) return null;
  return `${m[1]}/thumb/${m[2]}${m[3]}/${width}px-${m[3]}`;
}

/** The LoC IIIF rendition of a tile.loc.gov / loc.gov image URL, at most `size` px on the long side. @param {string} url */
export function locIiifUrl(url, size = MAX_PICTURE_WIDTH) {
  const m = /^(https?:\/\/(?:tile\.loc\.gov\/image-services\/iiif\/[^/]+))(?:\/|$)/.exec(String(url));
  if (m) return `${m[1].replace(/^http:/, "https:")}/full/!${size},${size}/0/default.jpg`;
  // .../storage-services/service/pnp/hec/31400/31445v.jpg  ->  iiif/service:pnp:hec:31400:31445
  // (Chronicling America's newspaper pages come the same way, as .jp2: the IIIF service serves them as jpg.)
  const st = /^https?:\/\/tile\.loc\.gov\/storage-services\/service\/((?:[\w-]+\/)+)(\d+)[a-z]?(?:_\d+px)?\.(?:jpe?g|jp2|tiff?)$/i.exec(String(url));
  return st ? `https://tile.loc.gov/image-services/iiif/service:${st[1].replace(/\/$/, "").replace(/\//g, ":")}:${st[2]}/full/!${size},${size}/0/default.jpg` : null;
}

export const stripTags = (/** @type {any} */ s) => String(s ?? "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const first = (/** @type {any} */ v) => (Array.isArray(v) ? v[0] : v);
const yearOf = (/** @type {any} */ s) => (/\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(String(s ?? "")) ?? [])[1] ?? "";
const words = (/** @type {string} */ s) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
/** A photo older than 1990 may be kept at 800 px: there is no larger picture of it (qualityOk reads the flag). @param {string} year @param {number|null} width */
export const archiveSmallFor = (year, width) => Number(year) > 0 && Number(year) < 1990 && (width == null || width >= 800);

/** The search queries of a topic seed: its own names, places, years and things, never a free guess. @param {any} topic @param {number} [max] */
export function topicQueries(topic, max = 8) {
  const t = topic ?? {};
  const out = [t.title, ...(t.aliases ?? []), ...(t.commonsQueries ?? []), ...(t.locQueries ?? []), ...(t.nasaQueries ?? []),
    ...(t.things ?? []).slice(0, 3).map((x) => `${t.title} ${x}`), t.place && t.year ? `${t.place} ${t.year}` : ""];
  return [...new Set(out.map((q) => String(q ?? "").trim()).filter((q) => q.length >= 4))].slice(0, max);
}

/**
 * @param {any} topic @param {any} f the fields every candidate shares
 */
function candidate(topic, f) {
  const title = f.title || topic.title;
  return {
    topic: topic.id, kind: "photo", creator: null, caption: "", durationSeconds: null,
    year: "", place: "", names: (topic.aliases ?? []).filter((/** @type {string} */ a) => title.toLowerCase().includes(a)),
    keywords: [...new Set([topic.title, ...(topic.things ?? []), ...words(title)])].slice(0, 30),
    archiveSmall: archiveSmallFor(f.year ?? "", f.width ?? null) && (f.kind ?? "photo") === "photo",
    ...f, title,
  };
}

const PD_URL = "https://creativecommons.org/publicdomain/mark/1.0/";

/**
 * LoC JSON (`/photos/`, `/collections/<slug>/`, `/search/`): only items whose own rights say public domain.
 * Candidate files: the item's image_url list from the largest down, each also as an IIIF 1920 rendition.
 * @param {any} data @param {any} topic @param {any} stats @param {(t: any) => boolean} [isLogo]
 */
export function parseLocResults(data, topic, stats, isLogo = () => false) {
  /** @type {any[]} */
  const found = [];
  for (const item of data?.results ?? []) {
    // The search listing carries no rights text: harvestLoc reads each item's own record and fills rights_advisory.
    const rights = stripTags([].concat(item.rights_advisory ?? [], item.rights_information ?? []).join(" ")) || stripTags([].concat(item.rights ?? []).join(" "));
    if (item.access_restricted === true || !/public domain|no known restrictions|unrestricted/i.test(rights) || /copyright(ed)? by|all rights reserved/i.test(rights)) { stats.refusedLicence += 1; continue; }
    // image_url entries carry their size in the fragment (`#h=741&w=1024`); the biggest jpeg/png goes first.
    const urls = [].concat(item.image_url ?? []).map(String).filter((u) => /\.(jpe?g|png)(#|$)/i.test(u));
    if (!urls.length) continue;
    const widthOf = (/** @type {string} */ u) => Number(/[#&]w=(\d+)/.exec(u)?.[1] ?? 0);
    const title = stripTags(first(item.title));
    if (isLogo({ title, id: item.id, url: item.id })) { stats.refusedLogo += 1; continue; }
    const ordered = [...urls].sort((a, b) => widthOf(b) - widthOf(a)).map((u) => u.split("#")[0].replace(/^http:/, "https:"));
    const iiif = ordered.map((u) => locIiifUrl(u)).find(Boolean);
    const files = [...(iiif ? [iiif] : []), ...ordered];
    const year = yearOf(item.date);
    found.push(candidate(topic, {
      id: `loc-${String(item.id ?? urls[0]).replace(/[^a-z0-9]/gi, "").slice(-20)}`,
      title, caption: stripTags(first(item.description)).slice(0, 400),
      credit: creditOf(item.contributor ? stripTags(first(item.contributor)) : "", "Library of Congress", rights),
      creator: item.contributor ? stripTags(first(item.contributor)) : null,
      licence: "PUBLIC-DOMAIN", licenceUrl: PD_URL, source: "loc", sourceUrl: String(item.id ?? ""),
      fileUrl: files[0], fileCandidates: files.slice(1), width: null, height: null, year,
      place: stripTags(first(item.location)).slice(0, 80),
      categories: [].concat(item.subject ?? []).map((x) => stripTags(x)).filter(Boolean).slice(0, 12),
    }));
  }
  return found;
}

/** @param {...any} parts */
export function creditOf(...parts) {
  const seen = new Set();
  const out = [];
  for (const p of parts) {
    const s = stripTags(p);
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
  }
  return out.join(" — ").slice(0, 300);
}

/**
 * NARA catalog v2 (`/api/v2/records/search`, key in the x-api-key header). Only records whose use
 * restriction is Unrestricted; the digital object's own URL is the file. Shape read from NARA's v2
 * documentation: unverified against a live key (the sandbox had none).
 * @param {any} data @param {any} topic @param {any} stats
 */
export function parseNara(data, topic, stats) {
  /** @type {any[]} */
  const found = [];
  const hits = data?.body?.hits?.hits ?? data?.hits?.hits ?? [];
  for (const hit of hits) {
    const rec = hit?._source?.record ?? hit?._source ?? hit;
    const objects = [].concat(rec?.digitalObjects ?? []);
    const pic = objects.find((d) => /image|jpe?g|png|tif/i.test(`${d?.objectType ?? ""} ${d?.objectUrl ?? ""}`) && d?.objectUrl);
    if (!pic) continue;
    const use = rec?.useRestriction?.status?.termName ?? rec?.useRestriction?.status ?? rec?.useRestriction ?? "";
    if (!/^unrestricted/i.test(stripTags(typeof use === "string" ? use : JSON.stringify(use)))) { stats.refusedLicence += 1; continue; }
    const naId = String(rec?.naId ?? hit?._id ?? "");
    const title = stripTags(rec?.title);
    const year = yearOf(rec?.productionDates?.[0]?.logicalDate ?? rec?.productionDates?.[0]?.year ?? rec?.coverageStartDate?.logicalDate);
    found.push(candidate(topic, {
      id: `nara-${naId}-${String(pic.objectId ?? "")}`.replace(/-$/, ""), title, caption: stripTags(rec?.scopeAndContentNote).slice(0, 400),
      credit: creditOf("National Archives", stripTags(first(rec?.creators)?.heading ?? ""), "public domain"),
      licence: "US-GOV-PD", licenceUrl: PD_URL, source: "nara", sourceUrl: `https://catalog.archives.gov/id/${naId}`,
      fileUrl: String(pic.objectUrl).replace(/^http:/, "https:"), width: null, height: null, year,
    }));
  }
  return found;
}

/**
 * DVIDS search (`https://api.dvidshub.net/search?api_key=...&type[]=image`): US military public domain
 * (Coast Guard included). Items that carry a copyright mark are refused.
 * @param {any} data @param {any} topic @param {any} stats
 */
export function parseDvids(data, topic, stats) {
  /** @type {any[]} */
  const found = [];
  for (const r of data?.results ?? []) {
    const type = String(r?.type ?? String(r?.id ?? "").split(":")[0]);
    const text = `${r?.title ?? ""} ${r?.description ?? ""} ${r?.credit ?? ""}`;
    if (/©|\(c\)|copyright|getty|reuters|associated press/i.test(text)) { stats.refusedLicence += 1; continue; }
    const isVideo = type === "video";
    const image = typeof r?.image === "string" ? r.image : r?.image?.url ?? r?.thumbnail;
    if (!isVideo && !image) continue;
    const id = String(r?.id ?? r?.unit_id ?? "").replace(/[^a-z0-9]+/gi, "-");
    found.push(candidate(topic, {
      id: `dvids-${id}`, kind: isVideo ? "footage" : "photo", title: stripTags(r?.title), caption: stripTags(r?.description).slice(0, 400),
      credit: creditOf(r?.credit ? stripTags(r.credit) : "", r?.unit_name ? stripTags(r.unit_name) : "", "DVIDS", "US government work, public domain"),
      licence: "US-GOV-PD", licenceUrl: PD_URL, source: "dvids", sourceUrl: String(r?.url ?? ""),
      fileUrl: isVideo ? null : String(image), dvidsAssetId: isVideo ? String(r.id) : undefined,
      width: null, height: null, year: yearOf(r?.date ?? r?.date_published), place: stripTags(r?.location ?? ""),
    }));
  }
  return found;
}

/** The mp4 files of a DVIDS asset record, largest 720p+ first is decided by the caller's rank. @param {any} data */
export function parseDvidsAsset(data) {
  const files = [].concat(data?.results?.files ?? data?.results?.video?.files ?? data?.files ?? []);
  return files.filter((f) => /\.mp4/i.test(String(f?.src ?? f?.url ?? ""))).map((f) => String(f.src ?? f.url).replace(/^http:/, "https:"));
}

/**
 * Smithsonian Open Access (`/openaccess/api/v1.0/search`, api.data.gov key): CC0 media only.
 * @param {any} data @param {any} topic @param {any} stats
 */
export function parseSmithsonian(data, topic, stats) {
  /** @type {any[]} */
  const found = [];
  for (const row of data?.response?.rows ?? []) {
    const dnr = row?.content?.descriptiveNonRepeating ?? {};
    // Natural history (pressed plants, shells, animals) is never the event: a place word matched 89 of them into the St. Francis bank.
    if (/^NMNH/i.test(String(row?.unitCode ?? dnr?.unit_code ?? ""))) { stats.refusedUnrelated = (stats.refusedUnrelated ?? 0) + 1; continue; }
    const media = [].concat(dnr?.online_media?.media ?? []);
    const pic = media.find((m) => /image/i.test(String(m?.type)) && String(m?.usage?.access ?? "").toUpperCase() === "CC0" && m?.content);
    if (!pic) { if (media.length) stats.refusedLicence += 1; continue; }
    let url = String(pic.content).replace(/^http:/, "https:");
    if (/ids\.si\.edu/.test(url) && !/[?&]max=/.test(url)) url += `${url.includes("?") ? "&" : "?"}max=${MAX_PICTURE_WIDTH}`;
    const title = stripTags(row?.title ?? row?.content?.freetext?.title?.[0]?.content ?? dnr?.title?.content);
    const year = yearOf((row?.content?.indexedStructured?.date ?? []).join(" ") || (row?.content?.freetext?.date ?? []).map((d) => d?.content).join(" "));
    found.push(candidate(topic, {
      id: `si-${String(row?.id ?? row?.content?.descriptiveNonRepeating?.record_ID ?? "").replace(/[^a-z0-9]+/gi, "-")}`,
      title, caption: stripTags(first(row?.content?.freetext?.notes)?.content ?? "").slice(0, 400),
      credit: creditOf(dnr?.data_source ?? row?.unitCode ?? "Smithsonian Institution", "Smithsonian Open Access", "CC0"),
      licence: "CC0-1.0", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/", source: "smithsonian",
      sourceUrl: String(dnr?.record_link ?? dnr?.guid ?? ""), fileUrl: url, width: null, height: null, year,
    }));
  }
  return found;
}

/** The bank licence of a Europeana rights URL, or null when a film may not use it (SA, NC, ND, in copyright). @param {string} rights */
export function europeanaLicence(rights) {
  const r = String(rights ?? "").toLowerCase();
  if (/publicdomain\/zero/.test(r)) return { licence: "CC0-1.0" };
  if (/publicdomain\/mark/.test(r)) return { licence: "PUBLIC-DOMAIN" };
  const by = /creativecommons\.org\/licenses\/by\/(\d(?:\.\d)?)/.exec(r);
  if (by) return { licence: "CC-BY", licenceVersion: by[1] };
  return null;
}

/**
 * Europeana search (`/record/v2/search.json?wskey=...`): kept only where the rights URL is a public-domain
 * mark, CC0 or plain CC BY.
 * @param {any} data @param {any} topic @param {any} stats
 */
export function parseEuropeana(data, topic, stats) {
  /** @type {any[]} */
  const found = [];
  for (const it of data?.items ?? []) {
    const lic = europeanaLicence(first(it?.rights));
    if (!lic) { stats.refusedLicence += 1; continue; }
    const url = first(it?.edmIsShownBy);
    if (!url || String(it?.type ?? "IMAGE") !== "IMAGE") continue;
    const title = stripTags(first(it?.dcTitleLangAware?.en) ?? first(it?.title) ?? first(Object.values(it?.dcTitleLangAware ?? {}))?.[0]);
    const provider = stripTags(first(it?.dataProvider));
    found.push(candidate(topic, {
      id: `europeana-${String(it?.id ?? "").replace(/[^a-z0-9]+/gi, "-").replace(/^-/, "")}`, title,
      credit: creditOf(provider, "Europeana", lic.licence === "CC-BY" ? `CC BY ${lic.licenceVersion}` : ""),
      licence: lic.licence, licenceVersion: lic.licenceVersion,
      licenceUrl: lic.licence === "CC-BY" ? `https://creativecommons.org/licenses/by/${lic.licenceVersion}/` : lic.licence === "CC0-1.0" ? "https://creativecommons.org/publicdomain/zero/1.0/" : PD_URL,
      source: "europeana", sourceUrl: String(it?.guid ?? ""), fileUrl: String(url).replace(/^http:/, "https:"),
      width: null, height: null, year: yearOf(first(it?.year)),
    }));
  }
  return found;
}

/**
 * Internet Archive advancedsearch rows (public-domain-marked items only: the item's own licenseurl
 * says publicdomain/mark or zero). The files come from /metadata/<id> (`parseIaFiles`).
 * @param {any} data @param {any} topic @param {any} stats
 */
export function parseIaSearch(data, topic, stats) {
  /** @type {any[]} */
  const found = [];
  for (const d of data?.response?.docs ?? []) {
    const lic = String(first(d?.licenseurl) ?? "");
    if (!/creativecommons\.org\/publicdomain\/(mark|zero)/i.test(lic)) { stats.refusedLicence += 1; continue; }
    const isVideo = String(d?.mediatype) === "movies";
    found.push(candidate(topic, {
      id: `ia-${String(d?.identifier).replace(/[^a-z0-9]+/gi, "-")}`, kind: isVideo ? "footage" : "photo",
      title: stripTags(first(d?.title)), caption: stripTags(first(d?.description)).slice(0, 400),
      credit: creditOf(first(d?.creator) ? stripTags(first(d.creator)) : "", "Internet Archive", /zero/i.test(lic) ? "CC0" : "public domain"),
      licence: /zero/i.test(lic) ? "CC0-1.0" : "PUBLIC-DOMAIN", licenceUrl: lic, source: "archive-org",
      sourceUrl: `https://archive.org/details/${d?.identifier}`, fileUrl: null, iaIdentifier: String(d?.identifier),
      width: null, height: null, year: yearOf(first(d?.year) ?? first(d?.date)),
    }));
  }
  return found;
}

// Footage for a topic with no hand clips (scripts/bank-moments.mjs): which of the archive's videos may be opened at all.
/** Somebody's channel copied to the archive, or television: never a source. */
const REUPLOAD = /\b(mirrortube|altcensored|fringe|deemphasize|social-media-video|tvarchive|tvnews|television(?:_inbox)?|movie_trailers|youtube-|periscope|ytdown)/i;
const TV_OR_COMPANY = /\b(KSL|KUTV|KID|KARE|WCCO|KSTP|ABC|NBC|CBS|CNN|FOX|BBC|PBS|news|television|TV|media|productions?|pictures|films? (?:co|company)|company|inc\.?|llc|studios?)\b/i;
const EVENT_WORD = /\b(flood|collapse|collapsed|disaster|failure|failed|explosion|blowout|fire|crash|sinking|spill|breach|wreck|tragedy|accident)\b/i;
const plain = (/** @type {any} */ t) => String(t ?? "").toLowerCase().replace(/<[^>]*>/g, " ").replace(/[^a-z0-9]+/g, " ").trim();

/** Does the video's own title name this event (not only its town or river)? @param {any} title @param {any} topic */
export function titleNamesEvent(title, topic) {
  const own = ` ${plain(title)} `;
  if (own.includes(` ${plain(topic?.title)} `)) return true;
  return EVENT_WORD.test(own) && (topic?.aliases ?? []).map(plain).some((/** @type {string} */ a) => a.length >= 4 && own.includes(` ${a} `));
}

/** An archive.org search row that may be footage of the event. Before cinema (1895) only a public body's film is. @param {any} d @param {any} topic */
export function footageDocOk(d, topic) {
  const shelves = [d?.collection, d?.identifier].flat().join(" ");
  const about = [d?.title, d?.creator].flat().join(" ");
  if (REUPLOAD.test(shelves) || TALK_FILM.test(about) || archiveDrama(d) || /by-n[cd]/i.test(String(first(d?.licenseurl) ?? ""))) return false;
  if (/\b(animation|simulation|game|minecraft|slideshow|anniversary|remember\w*|memorial service|update|model|wind tunnel|tests?|experiment|reconstruction)\b/i.test(about)) return false;
  if (Number(topic?.year) < 1895 && !officialMaker(d)) return false;
  return titleNamesEvent(first(d?.title), topic) && !(topic?.refuse ?? []).some((/** @type {string} */ r) => plain(about).includes(plain(r)));
}

const officialMaker = (/** @type {any} */ d) => OFFICIAL_MAKER.test([d?.creator].flat().join(" ")) || [d?.collection].flat().some((c) => /^(usnationalarchives|usarmycorpsofengineers|fedflix|usgovfilms|nasa)$/i.test(String(c ?? "")));

/**
 * Free only when the record shows it: a public body's film, or a public-domain mark on a film older than 1930. A film a
 * television station or company is credited in, and everything unclear, is borrowed (QUOTED, at most BORROWED.max a film).
 * @param {any} d
 */
export function footageLicence(d) {
  const who = [d?.title, d?.creator].flat().join(" ");
  if (TV_OR_COMPANY.test(who)) return "QUOTED";
  if (officialMaker(d)) return "PUBLIC-DOMAIN";
  const old = Number(yearOf(first(d?.year) ?? first(d?.date))) || 9999;
  return old < 1930 && /publicdomain\/(mark|zero)/i.test(String(first(d?.licenseurl) ?? "")) ? "PUBLIC-DOMAIN" : "QUOTED";
}

/** The rows to open, best first. @param {any[]} docs @param {any} topic */
export const footageDocs = (docs, topic) => orderArchiveFilms(docs.filter((d) => footageDocOk(d, topic)), String(topic?.title ?? ""));

/** The candidate of one such row. @param {any} topic @param {any} d */
export function footageCandidate(topic, d) {
  const licence = footageLicence(d), who = first(d?.creator) ? stripTags(first(d.creator)) : "";
  return candidate(topic, {
    id: `ia-${String(d?.identifier).replace(/[^a-z0-9]+/gi, "-")}`, kind: "footage", title: stripTags(first(d?.title)), caption: stripTags(first(d?.description) ?? first(d?.title)).slice(0, 400),
    credit: creditOf(who, "Internet Archive", licence === "QUOTED" ? "borrowed, no free licence shown" : "public domain"),
    licence, licenceUrl: `https://archive.org/details/${d?.identifier}`, source: "archive-org", sourceUrl: `https://archive.org/details/${d?.identifier}`,
    fileUrl: null, iaIdentifier: String(d?.identifier), width: null, height: null, year: yearOf(first(d?.year) ?? first(d?.date)), needsEyes: true,
  });
}

/** The item's mp4 files a clip can be cut from: 480 lines where the archive says, under 250 MB, smallest first. @param {any} meta */
export function footageFiles(meta) {
  const sized = (meta?.files ?? []).filter((/** @type {any} */ f) => !(Number(f?.height) > 0 && Number(f.height) < 480) && Number(f?.size) < 250 * 1024 * 1024);
  return parseIaFiles({ ...meta, files: sized }, true);
}

/** Download URLs of one Internet Archive item, best first: mp4 derivatives for a film, a JPEG for a picture. @param {any} meta @param {boolean} isVideo */
export function parseIaFiles(meta, isVideo) {
  const id = String(meta?.metadata?.identifier ?? "");
  const files = /** @type {any[]} */ (meta?.files ?? []);
  const url = (/** @type {any} */ f) => `https://archive.org/download/${id}/${String(f.name).split("/").map(encodeURIComponent).join("/")}`;
  if (isVideo) {
    return files.filter((f) => /\.mp4$/i.test(String(f?.name)) && Number(f?.size) > 0)
      .sort((a, b) => Number(/h\.?264|mpeg4/i.test(b?.format)) - Number(/h\.?264|mpeg4/i.test(a?.format)) || Number(a.size) - Number(b.size)).map(url);
  }
  return files.filter((f) => /\.(jpe?g|png)$/i.test(String(f?.name)) && !/_thumb|__ia_thumb/i.test(String(f?.name)) && Number(f?.size) > 60_000)
    .sort((a, b) => Number(b.size) - Number(a.size)).map(url);
}

// ---------------------------------------------------------------------------------------------------
// More archives (ported from PR #4's src/media providers, rewritten for the bank). Every parser reads
// the ITEM's own rights and fails closed: no rights statement, or one that is not public domain / CC0 /
// plain CC BY, means the item is refused and counted in stats.refusedLicence. Share-alike, non-commercial,
// no-derivatives and "contact the host" never pass.
//
// Flickr Commons rule (adds nothing to LICENCE_OK): Flickr licence id 7, "No known copyright restrictions",
// is the statement Flickr Commons institutions give to photographs they hold with no known restriction. It
// is accepted only for a photo returned by a search limited to Flickr Commons (is_commons=true), and is stored
// as PUBLIC-DOMAIN with the statement kept in `rightsStatement`, the same way the Library of Congress
// "no known restrictions" statement is stored. Ids 9 (CC0) and 10 (Public Domain Mark) are accepted anywhere;
// id 8 (US government work) as US-GOV-PD. Every other Flickr id (all CC BY-*, NC, ND, SA, all rights
// reserved) is refused.
// ---------------------------------------------------------------------------------------------------

/** Bump a refusal counter even when the caller's stats object does not carry it. @param {any} stats @param {string} key */
const bump = (stats, key) => { stats[key] = (stats[key] ?? 0) + 1; };

/** Words that name a kind of event, not the event: "great flood" must not match "Great Boston Molasses Flood". */
const GENERIC_WORDS = new Set(["great", "collapse", "collapsed", "disaster", "failure", "accident", "tragedy", "history", "historic", "north", "south", "eastern", "western"]);

/**
 * Whether an item's own text is about the topic: the full title or an alias (8+ letters) is in it, or at least
 * `min` distinct significant (non-generic) whole words of the topic's title, aliases, place and things, one of them from its name or place. A museum search
 * for "bridge" returns spectacles; this keeps those out of a bank. @param {any} topic @param {string} text @param {number} [min]
 */
export function topicRelevant(topic, text, min = 2) {
  const squash = (/** @type {any} */ x) => ` ${String(x ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  const hay = squash(text);
  const names = [topic?.title, ...(topic?.aliases ?? [])].map(squash).filter((n) => n.trim().length >= 8);
  if (names.some((n) => hay.includes(n))) return true;
  const wordsOf = (/** @type {any[]} */ list) => list.flatMap((x) => squash(x).trim().split(" ")).filter((w) => w.length >= 5 && !GENERIC_WORDS.has(w));
  const nameWords = new Set(wordsOf([topic?.title, ...(topic?.aliases ?? []), topic?.place]));
  const thingWords = new Set(wordsOf(topic?.things ?? []));
  const hit = (/** @type {string} */ w) => hay.includes(` ${w} `);
  const named = [...nameWords].filter(hit).length;
  const things = [...thingWords].filter((w) => !nameWords.has(w) && hit(w)).length;
  // At least one word of the event's own name or place, and `min` words in all.
  return named >= 1 && named + things >= min;
}

/**
 * Box 3: do an item's own categories (Commons categories, a National Archives series) name the event? A full name or a
 * long alias, or a `mustSay` phrase of the topic, in one category is provenance the eyes cannot see.
 * @param {any} topic @param {string[]} categories
 */
export function categoriesNameEvent(topic, categories) {
  const squash = (/** @type {any} */ x) => ` ${String(x ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  const hay = squash((categories ?? []).join(" | "));
  // A namesake-prone topic (mustSay) trusts its full title and mustSay phrases only; its short aliases name 200 hotels.
  const names = [topic?.title, ...(topic?.mustSay?.length ? topic.mustSay : (topic?.aliases ?? []).filter((a) => String(a).length >= 8))].map(squash).filter((n) => n.trim().length >= 8);
  return names.some((n) => hay.includes(n));
}

/** A third-party or in-copyright mark anywhere in an item's own text. @param {string} text */
const copyrightMark = (text) => /©|\(c\)|copyright\s*(?:\(c\)|by|©)|all rights reserved|getty|reuters|associated press|shutterstock/i.test(text);

/** An IIIF Image API rendition at most `size` px, from a base (no /full/ part). @param {string} base @param {number} [size] */
export const iiifFull = (base, size = MAX_PICTURE_WIDTH) => `${String(base).replace(/\/$/, "")}/full/!${size},${size}/0/default.jpg`;

/**
 * NYPL Digital Collections (`api.repo.nypl.org/api/v2/items/search?publicDomainOnly=true`, token in the
 * `Authorization: Token token="..."` header; free, from api.repo.nypl.org/sign_up). The search itself is limited to
 * items NYPL cleared as public domain; an item whose record carries a rights statement that is not public domain is
 * refused anyway. Shape read from NYPL's v2 documentation and PR #4: unverified against a live token (none in the sandbox).
 * @param {any} data @param {any} topic @param {any} stats
 */
export function parseNypl(data, topic, stats) {
  /** @type {any[]} */
  const found = [];
  const rows = [].concat(data?.nyplAPI?.response?.result ?? []);
  for (const item of rows) {
    if (!item?.imageID || !item?.uuid) continue;
    const statement = stripTags(item?.rightsStatement ?? item?.rights ?? "");
    if (statement && !/public domain|no known|no restrictions|unrestricted/i.test(statement)) { bump(stats, "refusedLicence"); continue; }
    if (item?.publicDomain === false || item?.publicDomain === "false") { bump(stats, "refusedLicence"); continue; }
    const title = stripTags(item?.title);
    if (!topicRelevant(topic, `${title} ${stripTags(item?.description)}`)) { bump(stats, "refusedUnrelated"); continue; }
    const base = `https://iiif.nypl.org/iiif/2/${encodeURIComponent(item.imageID)}`;
    found.push(candidate(topic, {
      id: `nypl-${String(item.uuid).replace(/[^a-z0-9]+/gi, "-")}`, title, caption: stripTags(item?.description).slice(0, 400),
      credit: creditOf("New York Public Library", "public domain"),
      licence: "PUBLIC-DOMAIN", licenceUrl: PD_URL, rightsStatement: statement || "NYPL: public domain (publicDomainOnly search)", source: "nypl",
      sourceUrl: String(item?.itemLink ?? `https://digitalcollections.nypl.org/items/${item.uuid}`),
      fileUrl: iiifFull(base), fileCandidates: [`https://images.nypl.org/index.php?id=${encodeURIComponent(item.imageID)}&t=g`],
      width: null, height: null, year: yearOf(item?.date ?? title),
    }));
  }
  return found;
}

/**
 * Digital Commonwealth (Massachusetts libraries and archives; `/search.json`, no key). An item passes only when it
 * is open on its own record: reuse_allowed_ssi "no restrictions" with a public-domain / no-known-restrictions
 * statement, or "creative commons" with a CC0, public domain mark or plain CC BY licence URI. "contact host",
 * "all rights reserved" and anything unevaluated is refused.
 * @param {any} data @param {any} topic @param {any} stats
 */
export function parseDigitalCommonwealth(data, topic, stats) {
  /** @type {any[]} */
  const found = [];
  for (const r of data?.data ?? []) {
    const a = r?.attributes ?? {};
    const image = a.exemplary_image_ssi;
    if (!image) continue;
    const reuse = String(a.reuse_allowed_ssi ?? "").toLowerCase();
    const text = `${a.license_ss ?? ""} ${a.rights_ss ?? ""}`;
    /** @type {{ licence: string, licenceVersion?: string } | null} */
    let lic = null;
    if (reuse === "no restrictions" && /public domain|no known (copyright )?restrictions/i.test(text) && !copyrightMark(text)) {
      lic = europeanaLicence(a.license_uri_ss) ?? { licence: "PUBLIC-DOMAIN" };
    } else if (reuse === "creative commons") lic = europeanaLicence(a.license_uri_ss);
    if (!lic) { bump(stats, "refusedLicence"); continue; }
    const type = [].concat(a.type_of_resource_ssim ?? []).join(" ");
    if (type && !/still image/i.test(type)) continue;
    const title = stripTags(a.title_info_primary_tsi);
    const abstract = stripTags(a.abstract_tsi);
    const about = `${title} ${abstract} ${[].concat(a.subject_topic_tsim ?? []).join(" ")} ${[].concat(a.subject_geographic_sim ?? []).join(" ")}`;
    if (!topicRelevant(topic, about)) { bump(stats, "refusedUnrelated"); continue; }
    const base = `https://iiif.digitalcommonwealth.org/iiif/2/${encodeURIComponent(image)}`;
    found.push(candidate(topic, {
      id: `dcommonwealth-${String(r?.id ?? image).replace(/[^a-z0-9]+/gi, "-")}`, title, caption: abstract.slice(0, 400),
      credit: creditOf(stripTags(a.institution_name_ssi), "Digital Commonwealth", lic.licence === "CC-BY" ? `CC BY ${lic.licenceVersion}` : ""),
      creator: stripTags(first(a.name_tsim)) || null,
      licence: lic.licence, licenceVersion: lic.licenceVersion, rightsStatement: stripTags(a.license_ss).slice(0, 200),
      licenceUrl: lic.licence === "CC-BY" ? `https://creativecommons.org/licenses/by/${lic.licenceVersion}/` : lic.licence === "CC0-1.0" ? "https://creativecommons.org/publicdomain/zero/1.0/" : PD_URL,
      source: "digital-commonwealth", sourceUrl: String(a.identifier_uri_ss ?? `https://www.digitalcommonwealth.org/search/${r?.id}`),
      fileUrl: iiifFull(base), fileCandidates: [iiifFull(base, 1280)], width: null, height: null, year: yearOf(first(a.date_tsim)),
      place: stripTags(first(a.subject_geo_other_ssm) ?? first(a.subject_geographic_sim)).slice(0, 80),
    }));
  }
  return found;
}

/**
 * The papers of the day (BIG-10 Part 1): a front page out of the Library of Congress's Chronicling America
 * collection, found by the event's own words and its year. Every page it serves up to 1963 is public domain
 * (the collection's own statement, "no known restrictions on publication"); a later page, a restricted page or
 * one whose record claims a copyright is refused, because a licensed scan is not something this bank may hold.
 * The OCR URL is kept beside the page so the builder can read the headline and its box (`engine/src/newspaper-shot.mjs`).
 * @param {any} data the loc.gov collection JSON (`/collections/chronicling-america/?fo=json&at=results`)
 * @param {any} topic @param {any} stats @param {{ maxYear?: number }} [o]
 */
export function parseChroniclingAmerica(data, topic, stats, o = {}) {
  /** @type {any[]} */
  const found = [];
  const maxYear = Number(o.maxYear ?? NEWSPAPER_PUBLIC_DOMAIN_UNTIL);
  for (const item of data?.results ?? []) {
    const date = stripTags(first(item.date) ?? item.date ?? String(item.id ?? ""));
    const year = yearOf(date);
    // A page after 1963 is only kept when its own record says public domain; the collection scan of a later page is not a licence.
    if (!year || Number(year) > maxYear) { bump(stats, "refusedLicence"); continue; }
    const rights = stripTags([].concat(item.rights_advisory ?? [], item.rights_information ?? []).join(" "));
    if (item.access_restricted === true || (/copyright(ed)?\b|all rights reserved/i.test(rights) && !/no known restrictions|public domain|unrestricted/i.test(rights))) {
      bump(stats, "refusedLicence");
      continue;
    }
    const urls = [].concat(item.image_url ?? []).map(String).filter((u) => /\/(resource|storage-services)\/|\.(jpe?g|png|jp2|tif)(#|$)/i.test(u));
    if (!urls.length) continue;
    const widthOf = (/** @type {string} */ u) => Number(/[#&]w=(\d+)/.exec(u)?.[1] ?? 0);
    const ordered = [...urls].sort((a, b) => widthOf(b) - widthOf(a)).map((u) => u.split("#")[0].replace(/^http:/, "https:"));
    const iiif = ordered.map((u) => locIiifUrl(u)).find(Boolean);
    const files = [...(iiif ? [iiif] : []), ...ordered];
    const pageUrl = String(item.id ?? "").replace(/^http:/, "https:");
    const title = stripTags(first(item.title)) || `${topic.title}, ${date}`;
    const seq = Number(/[?&]sp=(\d+)/.exec(pageUrl)?.[1] ?? 0) || Number(/page[_ -]?(\d+)/i.exec(title)?.[1] ?? 0) || 1;
    found.push(candidate(topic, {
      id: `loc-news-${String(item.id ?? date).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(-44)}`,
      kind: "newspaper", title, caption: stripTags(first(item.description)).slice(0, 400),
      credit: creditOf(newspaperNameOf(title), indexDateOf(date, title), "Library of Congress, Chronicling America", "public domain"),
      licence: "PUBLIC-DOMAIN", licenceUrl: PD_URL, rightsStatement: rights || "Chronicling America: public domain page (to 1963)",
      source: "chronicling-america", sourceUrl: pageUrl,
      fileUrl: files[0], fileCandidates: files.slice(1, 3), width: null, height: null, year,
      place: stripTags(first(item.location)).slice(0, 80),
      newspaperName: newspaperNameOf(title), newspaperDate: indexDateOf(date, title), pageNumber: seq,
      ocrUrl: chroniclingOcrUrl(pageUrl),
      // The page was found by the event's own words: the builder confirms it against the headline before trusting it.
      bankTrusted: false,
    }));
  }
  return found;
}

/** The last year whose Chronicling America pages are public domain (the collection stops there). */
export const NEWSPAPER_PUBLIC_DOMAIN_UNTIL = 1963;

/**
 * The paper's name out of a page title ("The sun. [volume] (New York [N.Y.]) 1833-1916, April 16, 1912, Page 1").
 * @param {string} title
 */
export function newspaperNameOf(title) {
  const s = stripTags(title);
  const m = /,?\s*(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s*\d{4}/i.exec(s);
  const name = (m ? s.slice(0, m.index) : s).replace(/,?\s*page\s+\d+\s*$/i, "").replace(/\s*[.,]+$/, "").trim();
  return name || s.slice(0, 120);
}

/**
 * The date line of a page: the loc.gov `date` field, or the date written into its title.
 * @param {string} date @param {string} title
 */
export function indexDateOf(date, title) {
  const own = stripTags(date);
  if (/(January|February|March|April|May|June|July|August|September|October|November|December)/i.test(own)) return own.slice(0, 60);
  const m = /,?\s*((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s*\d{4})/i.exec(String(title ?? ""));
  if (m) return m[1];
  const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(`${own} ${title}`)?.[1];
  return iso || own.slice(0, 40);
}

/**
 * The ALTO OCR file the Library of Congress publishes beside one newspaper page, from the page's own URL
 * (`/resource/sn83030214/1912-04-16/ed-1/?sp=1`). Null when the URL is not a page.
 * @param {string} pageUrl
 */
export function chroniclingOcrUrl(pageUrl) {
  const m = /\/resource\/([^/?#]+)\/(\d{4}-\d{2}-\d{2})\/ed-(\d+)/i.exec(String(pageUrl));
  if (!m) return null;
  const seq = Number(/[?&]sp=(\d+)/.exec(String(pageUrl))?.[1] ?? 1) || 1;
  return `https://chroniclingamerica.loc.gov/lccn/${m[1]}/${m[2]}/ed-${m[3]}/seq-${seq}/ocr.xml`;
}

/** The bank licence of a Flickr licence id (see the Flickr Commons rule above), or null. @param {any} id @param {boolean} commons */
export function flickrLicence(id, commons) {
  switch (String(id)) {
    case "7": return commons ? { licence: "PUBLIC-DOMAIN", licenceUrl: "https://www.flickr.com/commons/usage/", statement: "No known copyright restrictions" } : null;
    case "8": return { licence: "US-GOV-PD", licenceUrl: "http://www.usa.gov/copyright.shtml", statement: "United States Government Work" };
    case "9": return { licence: "CC0-1.0", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/", statement: "CC0" };
    case "10": return { licence: "PDM-1.0", licenceUrl: PD_URL, statement: "Public Domain Mark 1.0" };
    default: return null;
  }
}

/**
 * Flickr `flickr.photos.search` (FLICKR_API_KEY, free): licence ids 7 (Commons institutions only), 8, 9, 10; asks for
 * url_o/k/h/l and takes the largest at most 6000 px.
 * @param {any} data @param {any} topic @param {any} stats @param {{ commons?: boolean }} [o] commons: the search was limited to Flickr Commons
 */
export function parseFlickr(data, topic, stats, o = {}) {
  /** @type {any[]} */
  const found = [];
  for (const p of data?.photos?.photo ?? []) {
    const lic = flickrLicence(p?.license, o.commons === true);
    if (!lic) { bump(stats, "refusedLicence"); continue; }
    const sizes = ["o", "k", "h", "l"].map((s) => ({ url: p?.[`url_${s}`], width: Number(p?.[`width_${s}`]) || 0, height: Number(p?.[`height_${s}`]) || 0 })).filter((s) => s.url);
    const pick = sizes.find((s) => Math.max(s.width, s.height) <= 6000) ?? sizes[0];
    if (!pick) continue;
    const title = stripTags(p?.title);
    const description = stripTags(p?.description?._content ?? p?.description);
    if (copyrightMark(`${title} ${description}`)) { bump(stats, "refusedLicence"); continue; }
    if (!topicRelevant(topic, `${title} ${description} ${p?.tags ?? ""}`)) { bump(stats, "refusedUnrelated"); continue; }
    found.push(candidate(topic, {
      id: `flickr-${String(p?.id).replace(/[^a-z0-9]+/gi, "-")}`, title, caption: description.slice(0, 400),
      credit: creditOf(stripTags(p?.ownername), "Flickr", o.commons ? "Flickr Commons" : "", lic.statement),
      creator: stripTags(p?.ownername) || null,
      licence: lic.licence, licenceUrl: lic.licenceUrl, rightsStatement: lic.statement, source: "flickr",
      sourceUrl: `https://www.flickr.com/photos/${p?.owner}/${p?.id}`, fileUrl: String(pick.url).replace(/^http:/, "https:"),
      fileCandidates: sizes.filter((s) => s !== pick).map((s) => String(s.url).replace(/^http:/, "https:")).slice(0, 2),
      width: pick.width || null, height: pick.height || null, year: yearOf(p?.datetaken),
    }));
  }
  return found;
}

/**
 * NASA Scientific Visualization Studio: a search result (`/api/search/`) is only a pointer; each page (`/api/<id>/`)
 * lists the images. NASA media is public domain unless the page credits a third party. The live API answered 503 from
 * the build sandbox, so this parser is checked with mocked data only.
 * @param {any} page one SVS page record @param {any} topic @param {any} stats
 */
export function parseNasaSvs(page, topic, stats) {
  /** @type {any[]} */
  const found = [];
  if (!page?.id) return found;
  const text = `${page?.title ?? ""} ${page?.description ?? ""} ${page?.credit ?? ""}`;
  if (copyrightMark(text) || /courtesy|\besa\b|jaxa|used with permission|permission of/i.test(stripTags(page?.credit ?? ""))) { bump(stats, "refusedLicence"); return found; }
  const images = [page.main_image, ...(page.media_groups ?? []).flatMap((/** @type {any} */ g) => (g.items ?? []).map((/** @type {any} */ i) => i.instance))]
    .filter((i) => i && i.media_type === "Image" && /\.(jpe?g|png)$/i.test(String(i.url)));
  if (!images.length) return found;
  if (!topicRelevant(topic, stripTags(text))) { bump(stats, "refusedUnrelated"); return found; }
  const ranked = images.filter((i) => Number(i.width ?? 0) <= 8192).sort((a, b) => Number(b.pixels ?? 0) - Number(a.pixels ?? 0));
  const best = ranked[0] ?? images[0];
  found.push(candidate(topic, {
    id: `svs-${page.id}`, title: stripTags(page.title), caption: stripTags(page.description).slice(0, 400),
    credit: creditOf("NASA's Scientific Visualization Studio", "public domain"),
    licence: "US-GOV-PD", licenceUrl: "https://www.nasa.gov/nasa-brand-center/images-and-media/", source: "nasa-svs",
    sourceUrl: String(page.url ?? `https://svs.gsfc.nasa.gov/${page.id}/`).replace(/^http:/, "https:"),
    fileUrl: String(best.url).replace(/^http:/, "https:"), fileCandidates: ranked.slice(1, 3).map((i) => String(i.url).replace(/^http:/, "https:")),
    width: Number(best.width) || null, height: Number(best.height) || null, year: yearOf(page.release_date),
  }));
  return found;
}

/**
 * Cleveland Museum of Art Open Access (`openaccess-api.clevelandart.org`, no key): CC0 artworks only
 * (`share_license_status` "CC0" on the record), the 'print' rendition (about 2000 px) first.
 * @param {any} data @param {any} topic @param {any} stats
 */
export function parseCleveland(data, topic, stats) {
  /** @type {any[]} */
  const found = [];
  for (const a of data?.data ?? []) {
    if (String(a?.share_license_status ?? "").toUpperCase() !== "CC0") { bump(stats, "refusedLicence"); continue; }
    const print = a?.images?.print ?? a?.images?.web;
    if (!print?.url || !/\.(jpe?g|png)$/i.test(String(print.url))) continue;
    const title = stripTags(a?.title);
    const text = `${title} ${stripTags(a?.digital_description ?? a?.wall_description)} ${a?.technique ?? ""}`;
    if (!topicRelevant(topic, text)) { bump(stats, "refusedUnrelated"); continue; }
    found.push(candidate(topic, {
      id: `cleveland-${String(a?.id ?? a?.accession_number).replace(/[^a-z0-9]+/gi, "-")}`, title,
      caption: stripTags(a?.digital_description ?? a?.wall_description).slice(0, 400),
      credit: creditOf(stripTags(a?.creators?.[0]?.description), "Cleveland Museum of Art", "Open Access", "CC0"),
      creator: stripTags(a?.creators?.[0]?.description) || null,
      licence: "CC0-1.0", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/", source: "cleveland",
      sourceUrl: String(a?.url ?? `https://www.clevelandart.org/art/${a?.id}`), fileUrl: String(print.url).replace(/^http:/, "https:"),
      fileCandidates: a?.images?.web?.url && a.images.web.url !== print.url ? [String(a.images.web.url).replace(/^http:/, "https:")] : [],
      width: Number(print.width) || null, height: Number(print.height) || null, year: yearOf(a?.creation_date),
    }));
  }
  return found;
}

/**
 * One Rijksmuseum Linked Art object record (`data.rijksmuseum.nl`, fetched from a `/search/collection` hit; no key).
 * The picture's own `referred_to_by` rights statement must be a public-domain mark or CC0 URL; "In Copyright", a missing
 * statement or anything else is refused (PR #4 assumed a public-domain mark when none was written: not here).
 * @param {any} record @param {any} topic @param {any} stats
 */
export function parseRijksRecord(record, topic, stats) {
  /** @type {any[]} */
  const found = [];
  const arr = (/** @type {any} */ v) => (Array.isArray(v) ? v : v && typeof v === "object" ? [v] : []);
  let iiif = "";
  let rights = "";
  for (const subject of arr(record?.subject_of)) {
    for (const carrier of arr(subject?.digitally_carried_by)) {
      const point = arr(carrier?.access_point).map((p) => p?.id).find((id) => typeof id === "string" && /iiif/.test(id));
      if (point && !iiif) {
        iiif = point;
        rights = arr(carrier?.referred_to_by).map((r) => r?.content).find((c) => typeof c === "string" && /creativecommons|rightsstatements/.test(c)) ?? "";
      }
    }
  }
  if (!iiif) return found;
  const lic = europeanaLicence(rights);
  if (!lic || lic.licence === "CC-BY") { bump(stats, "refusedLicence"); return found; }
  const names = arr(record?.identified_by);
  const titles = names.filter((n) => n?.type === "Name" && typeof n?.content === "string");
  const title = stripTags((titles.find((n) => arr(n.language).some((l) => l?.id === "http://vocab.getty.edu/aat/300388277")) ?? titles[0])?.content);
  const objectNumber = names.find((n) => n?.type === "Identifier" && typeof n?.content === "string")?.content;
  const description = arr(record?.referred_to_by).map((r) => r?.content).filter((c) => typeof c === "string").join(" ");
  if (!topicRelevant(topic, `${title} ${stripTags(description)}`)) { bump(stats, "refusedUnrelated"); return found; }
  const base = iiif.replace(/\/full\/.*$/, "");
  found.push(candidate(topic, {
    id: `rijks-${String(record?.id ?? objectNumber).replace(/[^a-z0-9]+/gi, "-").replace(/^-/, "")}`, title,
    credit: creditOf("Rijksmuseum", lic.licence === "CC0-1.0" ? "CC0" : "public domain"),
    licence: lic.licence, licenceUrl: lic.licence === "CC0-1.0" ? "https://creativecommons.org/publicdomain/zero/1.0/" : PD_URL, source: "rijksmuseum",
    sourceUrl: objectNumber ? `https://www.rijksmuseum.nl/en/collection/${encodeURIComponent(objectNumber)}` : String(record?.id ?? ""),
    fileUrl: iiifFull(base), fileCandidates: [iiif], width: null, height: null, year: "",
  }));
  return found;
}

/** The Wellcome licence ids a film may use, in the bank's vocabulary. */
const WELLCOME_OK = /** @type {Record<string, { licence: string, licenceUrl: string }>} */ ({
  "cc-0": { licence: "CC0-1.0", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/" },
  pdm: { licence: "PDM-1.0", licenceUrl: PD_URL },
  "cc-by": { licence: "CC-BY", licenceUrl: "https://creativecommons.org/licenses/by/4.0/" },
});

/**
 * Wellcome Collection images (`api.wellcomecollection.org/catalogue/v2/images`, no key): public domain mark, CC0 and
 * plain CC BY only, read from each image's own `locations[].license.id` (the search asks for them too, but the item decides).
 * @param {any} data @param {any} topic @param {any} stats
 */
export function parseWellcome(data, topic, stats) {
  /** @type {any[]} */
  const found = [];
  for (const img of data?.results ?? []) {
    const loc = (img?.locations ?? []).find((/** @type {any} */ l) => l?.url && WELLCOME_OK[String(l?.license?.id)]);
    if (!loc) { bump(stats, "refusedLicence"); continue; }
    const lic = WELLCOME_OK[String(loc.license.id)];
    const title = stripTags(img?.source?.title);
    if (!topicRelevant(topic, title)) { bump(stats, "refusedUnrelated"); continue; }
    const base = String(loc.url).replace(/\/info\.json$/, "");
    found.push(candidate(topic, {
      id: `wellcome-${String(img?.id).replace(/[^a-z0-9]+/gi, "-")}`, title,
      credit: creditOf(stripTags(img?.source?.contributors?.[0]?.agent?.label ?? ""), stripTags(loc?.credit ?? "Wellcome Collection"), "Wellcome Collection", lic.licence === "CC-BY" ? "CC BY 4.0" : ""),
      licence: lic.licence, licenceVersion: lic.licence === "CC-BY" ? "4.0" : undefined, licenceUrl: lic.licenceUrl, source: "wellcome",
      sourceUrl: img?.source?.id ? `https://wellcomecollection.org/works/${img.source.id}/images?id=${img.id}` : "https://wellcomecollection.org/images",
      fileUrl: iiifFull(base), fileCandidates: [iiifFull(base, 1280)], width: null, height: null, year: "",
    }));
  }
  return found;
}

/**
 * DigitalNZ records (`api.digitalnz.org/records.json`, key optional): New Zealand libraries and museums. The record's own
 * rights text must say public domain / CC0 / no known copyright restrictions, or a plain CC BY licence URL; its `usage`
 * must include "Use commercially" and "Modify". "By Attribution Alone" without a CC BY URL is refused (not a licence we can name).
 * @param {any} data @param {any} topic @param {any} stats
 */
export function parseDigitalNz(data, topic, stats) {
  /** @type {any[]} */
  const found = [];
  for (const r of data?.search?.results ?? []) {
    const rights = stripTags(r?.rights);
    const usage = [].concat(r?.usage ?? []).map(String);
    const urls = [].concat(r?.rights_url ?? [], r?.license ?? []).map(String).join(" ");
    /** @type {{ licence: string, licenceVersion?: string } | null} */
    let lic = null;
    if (/^(public domain mark|public domain|cc0|no known copyright restrictions)\b/i.test(rights)) lic = /^cc0/i.test(rights) ? { licence: "CC0-1.0" } : { licence: "PUBLIC-DOMAIN" };
    else lic = europeanaLicence(urls);
    if (!lic || !usage.includes("Use commercially") || !usage.includes("Modify") || copyrightMark([].concat(r?.copyright ?? []).join(" "))) { bump(stats, "refusedLicence"); continue; }
    const file = [r?.object_url, r?.large_thumbnail_url].map(String).find((u) => /^https?:/.test(u) && /\.(jpe?g|png)(\?|$)|iiif|cloudfront|s3\.amazonaws/i.test(u));
    if (!file || !r?.landing_url) continue;
    const title = stripTags(r?.title);
    const description = stripTags(r?.description);
    if (!topicRelevant(topic, `${title} ${description} ${[].concat(r?.subject ?? []).join(" ")}`)) { bump(stats, "refusedUnrelated"); continue; }
    found.push(candidate(topic, {
      id: `digitalnz-${r.id}`, title, caption: description.slice(0, 400),
      credit: creditOf(stripTags(first(r?.creator) ?? ""), stripTags(r?.display_content_partner), "DigitalNZ", lic.licence === "CC-BY" ? `CC BY ${lic.licenceVersion}` : ""),
      creator: stripTags(first(r?.creator) ?? "") || null,
      licence: lic.licence, licenceVersion: lic.licenceVersion, rightsStatement: rights.slice(0, 200),
      licenceUrl: lic.licence === "CC-BY" ? `https://creativecommons.org/licenses/by/${lic.licenceVersion}/` : lic.licence === "CC0-1.0" ? "https://creativecommons.org/publicdomain/zero/1.0/" : PD_URL,
      source: "digitalnz", sourceUrl: String(r.landing_url).replace(/^http:/, "https:"), fileUrl: file.replace(/^http:/, "https:"),
      width: null, height: null, year: yearOf(r?.display_date ?? first(r?.date)),
    }));
  }
  return found;
}
