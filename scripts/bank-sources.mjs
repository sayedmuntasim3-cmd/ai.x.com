/**
 * Helpers for scripts/build-bank.mjs, kept apart so they can be tested with a mocked network:
 *  - a polite HTTP client (descriptive User-Agent, per-host throttle with jitter, Retry-After, backoff);
 *  - image sizing and the local downscale (ffmpeg) that replaces the old "oversized" refusal;
 *  - Commons thumb URLs and LoC IIIF URLs;
 *  - the parsers of the free archives (LoC JSON, NARA, DVIDS, Smithsonian, Europeana, Internet Archive).
 * Every parser returns bank candidates with rights recorded; anything whose own record does not say
 * public domain / CC0 / CC BY is dropped and counted in `stats.refusedLicence`.
 */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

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
  [/(^|\.)loc\.gov$/, 900],
  [/(^|\.)archive\.org$/, 500],
  [/(^|\.)archives\.gov$/, 500],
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
  const st = /^https?:\/\/tile\.loc\.gov\/storage-services\/service\/((?:[\w-]+\/)+)(\d+)[a-z]?(?:_\d+px)?\.jpg$/i.exec(String(url));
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
