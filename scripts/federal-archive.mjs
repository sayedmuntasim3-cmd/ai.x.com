#!/usr/bin/env node
/**
 * ADD-ON §7 and GAPS §5.2, done with the YouTube Data API.
 *
 *   node scripts/federal-archive.mjs --check    is the YOUTUBE_API_KEY secret a working key? (status only)
 *   node scripts/federal-archive.mjs            find the federal archives' own motion about Deepwater and
 *                                              the offshore documentaries the bar should be measured against
 *
 * The key is read from the environment and never printed, echoed or written: every message this script
 * prints is a status, a title or a count. It runs in .github/workflows/federal-archive.yml, where the
 * secret lives; a film never calls YouTube, because a YouTube id cannot be downloaded into a film
 * (the archives' own files can, and scripts/build-bank.mjs cuts those into the topic bank).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { FEDERAL_CHANNELS, FEDERAL_QUERIES, PINNED_REFERENCES, federalMotion, watchRows, parseIsoDuration } from "../engine/src/federal-archive.mjs";

const API = "https://www.googleapis.com/youtube/v3";
const PROOF = "docs/missions/proof/p1/federal-motion.json";
const WATCH = "docs/research/data/watcher-deepwater.json";
const key = String(process.env.YOUTUBE_API_KEY ?? "").trim();
/** One known public video and one known federal channel: enough to prove the key works, nothing else. */
const PROBE_VIDEO = "ABIkWS_YavM";
const PROBE_CHANNEL = "@USCSB";

/** @param {string} path @param {Record<string, string>} params */
async function call(path, params) {
  const url = `${API}/${path}?${new URLSearchParams({ ...params, key })}`;
  const res = await fetch(url, { headers: { "user-agent": "ZuponaFederalArchive/1.0" } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    // YouTube's own error reason ("quotaExceeded", "keyInvalid", ...) is the useful part; the URL is not printed.
    const reason = body?.error?.errors?.[0]?.reason ?? body?.error?.status ?? `HTTP ${res.status}`;
    throw new Error(`${path}: ${reason}`);
  }
  return body;
}

/** Is the secret a working key? Prints the API's answer, never the key. */
async function check() {
  if (!key) {
    console.log("YOUTUBE_API_KEY: missing (the secret is empty in this environment)");
    return false;
  }
  let ok = true;
  try {
    const videos = await call("videos", { part: "snippet,contentDetails,status,statistics", id: PROBE_VIDEO });
    const item = videos?.items?.[0];
    if (!item) {
      console.log(`videos.list: answered 200 but returned no item for ${PROBE_VIDEO}`);
      ok = false;
    } else {
      console.log(`videos.list: OK — "${item.snippet.title}" (${Math.round(parseIsoDuration(item.contentDetails.duration) / 6) / 10} min, embeddable ${item.status.embeddable !== false})`);
    }
  } catch (error) {
    console.log(`videos.list: FAILED — ${error instanceof Error ? error.message : error}`);
    ok = false;
  }
  try {
    const channels = await call("channels", { part: "snippet", forHandle: PROBE_CHANNEL });
    const item = channels?.items?.[0];
    console.log(item ? `channels.list: OK — ${PROBE_CHANNEL} is "${item.snippet.title}"` : `channels.list: answered 200 but resolved no channel for ${PROBE_CHANNEL}`);
    if (!item) ok = false;
  } catch (error) {
    console.log(`channels.list: FAILED — ${error instanceof Error ? error.message : error}`);
    ok = false;
  }
  console.log(ok ? "YOUTUBE_API_KEY: working" : "YOUTUBE_API_KEY: present but not usable");
  return ok;
}

/** @param {string[]} ids */
async function details(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    if (!chunk.length) continue;
    const res = await call("videos", { part: "snippet,contentDetails,status,statistics", id: chunk.join(","), maxResults: "50" });
    out.push(...(res.items ?? []));
  }
  return out;
}

/** The one word that must be in a channel's own title before we accept it as that archive. */
const TITLE_TOKEN = Object.freeze({ CSB: /chemical safety/i, USCG: /coast guard/i, NOAA: /noaa/i, BOEM: /ocean energy|ocean energy management/i, DVIDS: /dvids/i, NASA: /\bnasa\b/i });

/**
 * The archives' own handles to channel ids. `channels.list forHandle` costs one unit and finds almost all of
 * them; the one whose handle has changed (DVIDS) is found by a channel search and accepted only when its own
 * title names the archive, so a reupload or a fan channel can never pass for the archive itself.
 * @returns {Promise<{ id: string, archive: string, name: string }[]>}
 */
async function resolveChannels() {
  /** @type {{ id: string, archive: string, name: string }[]} */
  const found = [];
  for (const channel of FEDERAL_CHANNELS) {
    try {
      const res = await call("channels", { part: "snippet", forHandle: channel.handle });
      const item = res?.items?.[0];
      if (item?.id) { found.push({ id: String(item.id), archive: channel.archive, name: channel.name }); continue; }
      const search = await call("search", { part: "snippet", type: "channel", q: channel.name, maxResults: "5" });
      const hit = (search?.items ?? []).find((/** @type {any} */ i) => TITLE_TOKEN[channel.archive]?.test(String(i?.snippet?.channelTitle ?? i?.snippet?.title ?? "")));
      if (hit?.id?.channelId) {
        found.push({ id: String(hit.id.channelId), archive: channel.archive, name: channel.name });
        console.log(`  ${channel.archive}: found by name (handle ${channel.handle} is gone)`);
      } else console.log(`  ! ${channel.handle}: no channel with that handle or name`);
    } catch (error) {
      console.log(`  ! ${channel.handle}: ${error instanceof Error ? error.message : error}`);
    }
  }
  return found;
}

async function collect() {
  if (!key) {
    console.error("YOUTUBE_API_KEY is empty: nothing can be asked. Set the secret in the workflow, never in a file.");
    process.exit(2);
  }
  console.log("Resolving the federal channels…");
  const resolved = await resolveChannels();
  const channels = new Map(resolved.map((c) => [c.id, { archive: c.archive, name: c.name }]));
  for (const c of resolved) console.log(`  ${c.archive}: ${c.id}`);

  /** @type {Map<string, any>} */
  const seen = new Map();
  const runs = [];
  for (const query of FEDERAL_QUERIES) {
    for (const [channelId, channel] of channels) {
      try {
        // search.list is the expensive call (100 units): one per channel per query, 15 results each.
        const found = await call("search", { part: "id", type: "video", q: query.q, channelId, maxResults: "15", order: "relevance" });
        const ids = (found?.items ?? []).map((/** @type {any} */ i) => i?.id?.videoId).filter(Boolean);
        for (const item of await details(ids)) if (item?.id) seen.set(String(item.id), item);
        const motion = federalMotion(await details(ids), channels).filter((r) => r.archive === channel.archive);
        runs.push({ query: query.id, archive: channel.archive, found: ids.length, motion: motion.length });
        console.log(`  ${query.id} · ${channel.archive}: ${ids.length} results, ${motion.length} usable clips`);
      } catch (error) {
        runs.push({ query: query.id, archive: channel.archive, error: error instanceof Error ? error.message : String(error) });
        console.log(`  ! ${query.id} · ${channel.archive}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }

  // The watcher's own question: the same-topic documentaries (GAPS §5.2). One search, no channel filter.
  /** @type {any[]} */
  const watchItems = [];
  for (const q of ["Deepwater Horizon documentary", "offshore oil rig documentary"]) {
    try {
      const found = await call("search", { part: "id", type: "video", q, maxResults: "25", order: "viewCount", relevanceLanguage: "en" });
      const ids = (found?.items ?? []).map((/** @type {any} */ i) => i?.id?.videoId).filter(Boolean);
      watchItems.push(...(await details(ids)));
      console.log(`  watch "${q}": ${ids.length} results`);
    } catch (error) {
      console.log(`  ! watch "${q}": ${error instanceof Error ? error.message : error}`);
    }
  }

  // The comparators GAPS §5.2 names are asked for by id, so a search's ranking cannot drop one.
  const pinned = (await details(PINNED_REFERENCES.map((p) => p.id))).filter(Boolean);
  const motion = federalMotion([...seen.values()], channels);
  const rows = watchRows([...watchItems, ...pinned], channels);

  const byArchive = {};
  for (const row of motion) byArchive[row.archive] = (byArchive[row.archive] ?? 0) + 1;
  const proof = {
    measuredAt: new Date().toISOString(),
    what: "The US federal archives' own motion and the same-topic documentaries, from the YouTube Data API. Metadata only: no file is downloaded here (scripts/build-bank.mjs cuts the archives' downloadable files into the topic bank).",
    api: "YouTube Data API v3 (videos.list, channels.list, search.list)",
    queries: FEDERAL_QUERIES,
    pinned: PINNED_REFERENCES,
    channels: [...channels].map(([id, c]) => ({ id, ...c })),
    runs,
    motion: { count: motion.length, byArchive, seconds: motion.reduce((n, r) => n + r.seconds, 0), videos: motion },
    watch: { count: rows.length, rows },
  };
  writeFileSync(PROOF, JSON.stringify(proof, null, 1));
  writeFileSync(WATCH, JSON.stringify(rows, null, 1));
  console.log(`\n${motion.length} federal archive clips (${Object.entries(byArchive).map(([a, n]) => `${a} ${n}`).join(", ") || "none"})`);
  console.log(`${rows.length} documentary rows for the watcher`);
  console.log(`wrote ${PROOF} and ${WATCH}`);
  console.log("\n| archive | title | minutes | id |\n|---|---|---|---|");
  for (const row of motion.slice(0, 20)) console.log(`| ${row.archive} | ${row.title.replace(/\|/g, "/").slice(0, 60)} | ${(row.seconds / 60).toFixed(1)} | ${row.id} |`);
}

const checkOnly = process.argv.includes("--check") && !process.argv.includes("--all");
if (checkOnly) {
  const ok = await check();
  process.exit(ok ? 0 : 1);
}
console.log("== the key ==");
const ok = await check();
if (!ok) process.exit(1);
console.log("\n== the archives ==");
await collect();
// Prove the existing watch data still parses with the new file beside it.
try {
  const rows = JSON.parse(readFileSync(WATCH, "utf8"));
  console.log(`\nwl check: ${Array.isArray(rows) ? rows.length : "not an array"} rows in ${WATCH}`);
} catch {
  console.log(`\n! ${WATCH} could not be read back`);
}
