/**
 * Autonomous media fetching for one shot: cached provider searches, a
 * per-provider rate limiter, single-flight for identical searches, a
 * fail-closed licence filter and the layer fallbacks (graphics, variants,
 * labelled AI reconstruction) that keep a run from ever stopping for a
 * shortage. Pure ES module with injected dependencies, so it runs in the
 * Worker and in Node regression tests alike.
 */

/**
 * @typedef {"image" | "video"} MediaKind
 * @typedef {1 | 2 | 3 | 4 | 5} MediaLayer
 * @typedef {{ id: string, source: string, mediaType: MediaKind, title: string, previewUrl: string | null, mediaUrl: string | null, sourcePageUrl: string, creator: string | null, license: string | null, licenseUrl: string | null, durationSeconds: number | null, width: number | null, height: number | null, attributionRequired: boolean, restrictions?: string | null }} MediaResult
 * @typedef {"CC0-1.0" | "PDM-1.0" | "PUBLIC-DOMAIN" | "CC-BY" | "CC-BY-SA" | "FREE-WITH-CREDIT" | "US-GOV-PD" | "PEXELS" | "PIXABAY" | "OWNER-LIBRARY" | "MUSEUM-OPEN-ACCESS" | "ZUPONA-PROCEDURAL" | "ZUPONA-GENERATED" | "QUOTED" | "UNKNOWN"} LicenseId
 * @typedef {{ licenseId: LicenseId, allowed: boolean, needsPageCheck: boolean, reason: string }} LicenseDecision
 * @typedef {MediaResult & { layer: MediaLayer, rights: LicenseDecision }} MediaCandidate
 */

/**
 * Map a provider result to a licence decision from its search metadata.
 * Non-commercial, no-derivatives and anything unrecognised are blocked. Share-alike is allowed with credit since the
 * owner's 28 Dec decision (audit: Commons' commonest free licence was refused, 49 Deepwater pictures in one bank build);
 * ZUPONA_SHARE_ALIKE=off refuses it again. Licences that are reusable but whose item page can still carry
 * restrictions (third-party credits, trademarks, personality rights) are
 * allowed with needsPageCheck: true; fetchShotMedia drops those unless an
 * item-level verifier clears them.
 * @param {Pick<MediaResult, "source" | "license" | "licenseUrl">} result
 * @returns {LicenseDecision}
 */
export function classifyLicense(result) {
  const raw = (result.license ?? "").trim();
  const text = (raw + " " + (result.licenseUrl ?? "")).toLowerCase();
  /**
   * @param {LicenseId} licenseId
   * @param {boolean} allowed
   * @param {boolean} needsPageCheck
   * @param {string} reason
   * @returns {LicenseDecision}
   */
  const decide = (licenseId, allowed, needsPageCheck, reason) => ({ licenseId, allowed, needsPageCheck, reason });

  // The owner's own library (engine/src/owner-library.mjs): his files, his decision.
  if (result.source === "topic-bank" && /^owner's own library$/i.test(raw)) return decide("OWNER-LIBRARY", true, false, "The owner's own picture library");
  // A borrowed news photo (film-media.mjs newsPhotoProvider): no licence, used under the owner's 21 Dec decision.
  if (result.source === "news-photo") return decide("QUOTED", true, false, "Borrowed news photo, used for commentary (no licence)");
  if (result.source === "topic-bank" && /^borrowed footage$/i.test(raw)) return decide("QUOTED", true, false, "Borrowed footage, used for commentary (no licence)");
  if (result.source === "pexels") return decide("PEXELS", true, false, "Pexels License");
  if (result.source === "pixabay") return decide("PIXABAY", true, false, "Pixabay Content License");
  if (/-nc\b|noncommercial|non-commercial/.test(text)) return decide("UNKNOWN", false, false, "Non-commercial licences do not allow a monetised film.");
  if (/-nd\b|noderiv|no-deriv/.test(text)) return decide("UNKNOWN", false, false, "No-derivatives licences do not allow grading, cropping or editing.");
  if (/-sa\b|by-sa|sharealike|share-alike/.test(text)) {
    return /** @type {any} */ (globalThis).process?.env?.ZUPONA_SHARE_ALIKE !== "off" ? decide("CC-BY-SA", true, true, "Share-alike licence: credit the author and name the licence (owner's 28 Dec decision).")
      : decide("UNKNOWN", false, false, "Share-alike licences would put conditions on the whole film.");
  }
  if (result.source === "nasa") {
    if (/©|\(c\)|copyright|courtesy|\besa\b|jaxa|roscosmos|spacex|getty|reuters|\bap\b|associated press/.test(text)) {
      return decide("UNKNOWN", false, false, "NASA item credits a third party; NASA's own rule does not cover it.");
    }
    return decide("US-GOV-PD", true, true, "NASA media: the item page must confirm a NASA credit and no logos.");
  }
  if (/\bcc0\b|publicdomain\/zero/.test(text)) return decide("CC0-1.0", true, result.source !== "smithsonian", "CC0");
  if (/public domain mark|publicdomain\/mark|\bpdm\b/.test(text)) return decide("PDM-1.0", true, true, "Public Domain Mark");
  if (/publicdomain\/1\.0|creativecommons\.org\/licenses\/publicdomain/.test(text)) return decide("PUBLIC-DOMAIN", true, true, "Creative Commons public domain dedication");
  if (/\bcc[ -]by\b|licenses\/by\/|^by \d|\bby \d\.\d|creative commons attribution(?! -?share| -?non| -?no)/.test(text)) return decide("CC-BY", true, true, "Attribution licence: credit required.");
  if (result.source === "wikimedia" && /^public domain$/i.test(raw)) return decide("PUBLIC-DOMAIN", true, true, "Commons public-domain file: the file page must show no restrictions.");
  if (result.source === "wikimedia" && /^(no restrictions|copyrighted free use|attribution)$/i.test(raw)) return decide("FREE-WITH-CREDIT", true, true, "Commons free-use file: credit the author; the file page must show no restrictions.");
  // Internet Archive: only items the archive itself calls public domain (a public-domain collection, or a
  // public-domain licence URL). Everything else there is unknown and refused.
  if (result.source === "internet-archive" && /public domain/.test(text.toLowerCase())) return decide("PUBLIC-DOMAIN", true, true, "Internet Archive public-domain film: the item page must confirm it.");
  // Open archives (open-archives.mjs): the archive's own public-domain or "no known restrictions" statement,
  // already checked record by record before it reaches the studio.
  if (result.source === "open-archives" && /^(public domain|no known (copyright )?restrictions)/.test(raw.toLowerCase())) return decide("PUBLIC-DOMAIN", true, true, `Open archive: ${raw}`);
  if (result.source === "met" && /public domain|open access/.test(text)) return decide("MUSEUM-OPEN-ACCESS", true, true, "Met Open Access (public domain object)");
  if (result.source === "artic" && /public domain/.test(text)) return decide("PUBLIC-DOMAIN", true, true, "Art Institute public-domain artwork");
  if (result.source === "loc" && /no known restrictions on publication/.test(text) && !/copyright|permission|restricted/.test(text.replace(/understanding-copyright/g, ""))) return decide("PUBLIC-DOMAIN", true, true, "Library of Congress: no known restrictions on publication");
  return decide("UNKNOWN", false, true, "Rights could not be confirmed from the search result.");
}

/** @param {string} text */
export function normalizeShotQuery(text) {
  return String(text ?? "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 160);
}

/**
 * @param {string} providerId
 * @param {MediaKind} kind
 * @param {string} normalizedQuery
 * @returns {Promise<string>}
 */
export async function mediaCacheKey(providerId, kind, normalizedQuery) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([providerId, kind, normalizedQuery])));
  return "media:v2:" + providerId + ":" + [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export class ProviderError extends Error {
  /**
   * @param {"rate_limited" | "auth_error" | "timeout" | "unavailable"} status
   * @param {number} [retryAfterMs]
   */
  constructor(status, retryAfterMs = 0) {
    super(status);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

/** M2: a source that times out this many times in a row is closed for BREAKER_CLOSED_MS (a closed source answers at once as "skipped"). */
export const BREAKER_MISSES = 3;
export const BREAKER_CLOSED_MS = 10 * 60_000;

/**
 * Rate limiter per provider using the generic cell rate algorithm: `capacity`
 * requests per `windowSeconds`, bursting up to `capacity`. A request that
 * would wait longer than the caller allows is refused WITHOUT using a slot,
 * so skipped shots never build up debt. After a 429 the provider is closed
 * for everyone until Retry-After passes, then reopens one request per slot
 * (no thundering herd). One instance is shared by every shot of a run; a
 * Durable Object can replace it for a platform-wide limit.
 * @param {{ now?: () => number }} [options]
 */
export function createRateLimiter(options = {}) {
  const now = options.now ?? (() => Date.now());
  /** @type {Map<string, { tat: number, blockedUntil: number }>} */
  const state = new Map();
  /** M2: consecutive timeouts per source; three in a row close it for a while (run 47730197818: LoC timed out 416 times). */
  /** @type {Map<string, number>} */
  const misses = new Map();
  /** @param {string} id */
  const get = (id) => {
    const existing = state.get(id);
    if (existing) return existing;
    const created = { tat: 0, blockedUntil: 0 };
    state.set(id, created);
    return created;
  };
  return {
    /**
     * Reserve a request slot.
     * @param {string} providerId
     * @param {number} capacity requests per window
     * @param {number} windowSeconds
     * @param {number} [maxWaitMs] longest wait the caller accepts
     * @returns {{ granted: boolean, waitMs: number }} granted=false means no slot was used
     */
    acquire(providerId, capacity, windowSeconds, maxWaitMs = Number.POSITIVE_INFINITY) {
      if (!(capacity > 0 && windowSeconds > 0)) return { granted: true, waitMs: 0 };
      const t = now();
      const s = get(providerId);
      const interval = (windowSeconds * 1000) / capacity;
      const tolerance = (capacity - 1) * interval;
      const allowAt = Math.max(s.tat - tolerance, t, s.blockedUntil);
      const waitMs = Math.max(0, Math.ceil(allowAt - t));
      if (waitMs > maxWaitMs) return { granted: false, waitMs };
      s.tat = Math.max(s.tat, allowAt) + interval;
      return { granted: true, waitMs };
    },
    /**
     * Milliseconds the provider stays closed after a 429 (0 when open).
     * @param {string} providerId
     */
    blockedFor(providerId) {
      return Math.max(0, (state.get(providerId)?.blockedUntil ?? 0) - now());
    },
    /**
     * M2 breaker: report one answer; BREAKER_MISSES timeouts in a row close the source.
     * @param {string} providerId
     * @param {boolean} ok
     * @param {number} [capacity]
     * @param {number} [windowSeconds]
     * @returns {boolean} true when this call closed the source
     */
    note(providerId, ok, capacity = 1, windowSeconds = 60) {
      if (ok) { misses.set(providerId, 0); return false; }
      const n = (misses.get(providerId) ?? 0) + 1;
      misses.set(providerId, n);
      if (n < BREAKER_MISSES) return false;
      misses.set(providerId, 0);
      this.penalize(providerId, BREAKER_CLOSED_MS, capacity, windowSeconds);
      return true;
    },
    /**
     * Close the provider for everyone until Retry-After passes; afterwards it
     * restarts with no burst, one request per interval.
     * @param {string} providerId
     * @param {number} retryAfterMs
     * @param {number} [capacity]
     * @param {number} [windowSeconds]
     */
    penalize(providerId, retryAfterMs, capacity = 1, windowSeconds = 60) {
      const s = get(providerId);
      const until = now() + Math.max(0, retryAfterMs);
      s.blockedUntil = Math.max(s.blockedUntil, until);
      // Restart with an empty burst: the first slot opens at blockedUntil, the next one interval later.
      const tolerance = capacity > 0 && windowSeconds > 0 ? ((capacity - 1) * windowSeconds * 1000) / capacity : 0;
      s.tat = Math.max(s.tat, s.blockedUntil + tolerance);
    },
  };
}

/**
 * @typedef {{ id: string, layer: 1 | 2, kinds: MediaKind[], cacheTtlSeconds: number, rate: { capacity: number, windowSeconds: number }, search(query: string, kind: MediaKind, signal: AbortSignal): Promise<MediaResult[]> }} MediaProvider
 * @typedef {{ get(key: string, type: "text"): Promise<string | null>, put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void> }} TextCache
 * @typedef {ReturnType<typeof createRateLimiter>} Limiter
 * @typedef {{ shotId: string, query: string, kind: MediaKind, minWidth?: number }} ShotRequest
 * @typedef {{ layer: 3 | 4 | 5, run(shot: ShotRequest): Promise<MediaCandidate[]> }} LayerFallback
 * @typedef {(candidate: MediaCandidate) => Promise<boolean>} ItemVerifier
 * @typedef {{ providers: MediaProvider[], cache?: TextCache | null, limiter: Limiter, used?: { has(candidateId: string): boolean }, fallbacks?: LayerFallback[], verifyItem?: ItemVerifier, minCandidates?: number, maxWaitMs?: number, cacheOnly?: boolean, timeoutMs?: number, deadlineMs?: number, sleep?: (ms: number) => Promise<void> }} FetchShotDeps
 * @typedef {"ok" | "cached" | "empty" | "skipped_busy" | "rate_limited" | "auth_error" | "timeout" | "unavailable"} ProviderOutcome
 * @typedef {{ shotId: string, candidates: MediaCandidate[], layerUsed: MediaLayer | null, trace: { provider: string, outcome: ProviderOutcome, returned: number, allowed: number }[] }} FetchShotResult
 */

/** Longest one provider search may take, queue time included (the per-request 9 s signal only covers the HTTP call). */
export const DEFAULT_DEADLINE_MS = 120_000;

/** @type {Map<string, Promise<{ outcome: ProviderOutcome, results: MediaResult[] }>>} */
const inFlight = new Map();

/**
 * One provider search for one query, deduplicated: identical searches that
 * overlap in this isolate share a single cache read and upstream call.
 * @param {MediaProvider} provider
 * @param {string} query
 * @param {MediaKind} kind
 * @param {FetchShotDeps} deps
 * @returns {Promise<{ outcome: ProviderOutcome, results: MediaResult[] }>}
 */
async function searchProvider(provider, query, kind, deps) {
  const key = await mediaCacheKey(provider.id, kind, query);
  const pending = inFlight.get(key);
  if (pending) {
    const shared = await pending;
    return { outcome: shared.outcome === "ok" ? "cached" : shared.outcome, results: shared.results };
  }
  const run = loadProvider(provider, query, kind, key, deps);
  inFlight.set(key, run);
  try {
    return await run;
  } finally {
    inFlight.delete(key);
  }
}

/**
 * @param {MediaProvider} provider
 * @param {string} query
 * @param {MediaKind} kind
 * @param {string} key
 * @param {FetchShotDeps} deps
 * @returns {Promise<{ outcome: ProviderOutcome, results: MediaResult[] }>}
 */
async function loadProvider(provider, query, kind, key, deps) {
  if (deps.cache) {
    try {
      const hit = await deps.cache.get(key, "text");
      const parsed = hit ? JSON.parse(hit) : null;
      if (Array.isArray(parsed)) return { outcome: "cached", results: parsed };
    } catch {
      // A cache error must not stop the search; the provider is asked instead.
    }
  }
  // M2: the picture budget is spent: only what is already in memory answers; no live search, never a serial crawl.
  if (deps.cacheOnly) return { outcome: "skipped_busy", results: [] };
  const maxWaitMs = deps.maxWaitMs ?? 15_000;
  const slot = deps.limiter.acquire(provider.id, provider.rate.capacity, provider.rate.windowSeconds, maxWaitMs);
  if (!slot.granted) return { outcome: "skipped_busy", results: [] };
  if (slot.waitMs > 0) await (deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms))))(slot.waitMs);
  // A 429 seen by another search while this one waited closes the provider for it too.
  if (deps.limiter.blockedFor(provider.id) > 0) return { outcome: "rate_limited", results: [] };
  try {
    // A hard deadline that does not depend on the provider honouring the abort signal: a provider that queues
    // (LoC's gate) or ignores the signal must not keep the shot, and every worker behind it, waiting forever.
    const deadline = deps.deadlineMs ?? DEFAULT_DEADLINE_MS;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;
    const found = await Promise.race([
      provider.search(query, kind, AbortSignal.timeout(deps.timeoutMs ?? 9_000)),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error(`${provider.id} did not answer in ${Math.round(deadline / 1000)} s`), { name: "TimeoutError" })), deadline); }),
    ]).finally(() => clearTimeout(timer));
    const results = Array.isArray(found) ? found : [];
    // A source whose terms forbid storing its results (noStore) keeps the whole answer out of the cache.
    if (deps.cache && !results.some((r) => /** @type {any} */ (r).noStore)) {
      try {
        await deps.cache.put(key, JSON.stringify(results), { expirationTtl: provider.cacheTtlSeconds });
      } catch {
        // Results are still returned; only the next search pays for the miss.
      }
    }
    deps.limiter.note?.(provider.id, true, provider.rate.capacity, provider.rate.windowSeconds);
    return { outcome: results.length > 0 ? "ok" : "empty", results };
  } catch (error) {
    if (error instanceof ProviderError) {
      if (error.status === "rate_limited") deps.limiter.penalize(provider.id, error.retryAfterMs || 60_000, provider.rate.capacity, provider.rate.windowSeconds);
      return { outcome: error.status, results: [] };
    }
    if (error instanceof Error && error.name === "TimeoutError") { deps.limiter.note?.(provider.id, false, provider.rate.capacity, provider.rate.windowSeconds); return { outcome: "timeout", results: [] }; }
    return { outcome: "unavailable", results: [] };
  }
}

/**
 * @param {MediaCandidate} candidate
 * @param {FetchShotDeps} deps
 */
async function passesItemCheck(candidate, deps) {
  if (!candidate.rights.needsPageCheck) return true;
  if (!deps.verifyItem) return false;
  try {
    return (await deps.verifyItem(candidate)) === true;
  } catch {
    return false;
  }
}

/** A still fills the 16:9 frame by a cover crop and a slow move, so it must be sharp at full width (owner, 21 Nov 2026). */
export const MIN_STILL_WIDTH = 1600;
/**
 * The film's own bank: a still from this width. Its pictures were checked one by one and are of the very event, so a small
 * true one stands (2 Jan 2027: 1600, then 1440, dropped the 1927 flood photographs at 1024 px and the Old River diagram at
 * 959 px, up to a fifth of a bank). 960 is twice enlarged at most on a 1920 screen.
 */
export const MIN_BANK_STILL_WIDTH = 960;
/** Footage is native 1080p or better (mission M3: every shot native ≥1080p). */
export const MIN_VIDEO_WIDTH = 1920;
/**
 * Pictures stage 4 (20 Dec 2026): the real archives' own film (public-domain newsreels, the government's films, NASA's
 * 720p library) is almost never 1080p: the clip probe on the Teton script (scripts/clip-probe.mjs, run 50581) found 309 of
 * 347 Internet Archive clips and every film of the event itself ("One Saturday Morning", the 1976 Teton Dam film,
 * 640x480) dropped here without a log line. Top disaster films show exactly that footage (VISUAL-MIX.md: real footage
 * 26% of screen time). A real archive's clip needs 640 px; stock keeps 1080p.
 */
export const MIN_ARCHIVE_VIDEO_WIDTH = 640;
/** The sources whose clips are the real record, not stock. @param {{ source?: string }} item */
export const archiveFootage = (item) => ["internet-archive", "nasa", "wikimedia", "dvids", "topic-bank"].includes(String(item?.source ?? ""));
/** The narrowest clip or still a source may give. @param {{ source?: string, mediaType?: string }} item @param {"video" | "image"} kind */
export const minWidthFor = (item, kind) => (kind === "image" ? (item?.source === "topic-bank" ? MIN_BANK_STILL_WIDTH : MIN_STILL_WIDTH) : archiveFootage(item) ? MIN_ARCHIVE_VIDEO_WIDTH : MIN_VIDEO_WIDTH);

/**
 * Find media for one shot. Layer 1 archives, then Layer 2 stock, stopping at
 * the first layer that yields enough licence-cleared, unused candidates;
 * then the fallbacks in order. A busy provider is skipped, not waited for,
 * so the run keeps its time budget. Candidates whose licence needs an
 * item-page check are dropped unless deps.verifyItem clears them.
 * Too-small items are skipped (shot.minWidth, else MIN_STILL_WIDTH for a
 * still and MIN_VIDEO_WIDTH for footage); items with no width reported are kept.
 * @param {ShotRequest} shot
 * @param {FetchShotDeps} deps
 * @returns {Promise<FetchShotResult>}
 */
export async function fetchShotMedia(shot, deps) {
  const query = normalizeShotQuery(shot.query);
  /** @type {FetchShotResult} */
  const result = { shotId: shot.shotId, candidates: [], layerUsed: null, trace: [] };
  const minCandidates = deps.minCandidates ?? 3;
  const minWidthOf = (/** @type {any} */ item) => shot.minWidth ?? minWidthFor(item, shot.kind);
  const seen = new Set();

  if (query.length >= 2) {
    for (const layer of /** @type {const} */ ([1, 2])) {
      const providers = deps.providers.filter((p) => p.layer === layer && p.kinds.includes(shot.kind));
      const settled = await Promise.all(providers.map((p) => searchProvider(p, query, shot.kind, deps)));
      for (let index = 0; index < settled.length; index += 1) {
        const { outcome, results } = settled[index];
        let allowed = 0;
        for (const item of results) {
          const rights = classifyLicense(item);
          const usable =
            rights.allowed &&
            item.mediaType === shot.kind &&
            Boolean(item.mediaUrl) &&
            (item.width === null || item.width >= minWidthOf(item)) &&
            !seen.has(item.id) &&
            !(deps.used?.has(item.id) ?? false);
          if (!usable) continue;
          /** @type {MediaCandidate} */
          const candidate = { ...item, layer, rights };
          if (!(await passesItemCheck(candidate, deps))) continue;
          seen.add(item.id);
          result.candidates.push(candidate);
          allowed += 1;
        }
        result.trace.push({ provider: providers[index].id, outcome, returned: results.length, allowed });
      }
      if (result.candidates.length >= minCandidates) {
        result.layerUsed = layer;
        return result;
      }
    }
    if (result.candidates.length > 0) {
      result.layerUsed = result.candidates[0].layer;
      return result;
    }
  }

  for (const fallback of deps.fallbacks ?? []) {
    let produced;
    try {
      produced = (await fallback.run(shot)).filter((c) => c.rights.allowed);
    } catch {
      result.trace.push({ provider: "layer-" + fallback.layer, outcome: "unavailable", returned: 0, allowed: 0 });
      continue;
    }
    result.trace.push({ provider: "layer-" + fallback.layer, outcome: produced.length > 0 ? "ok" : "empty", returned: produced.length, allowed: produced.length });
    if (produced.length > 0) {
      result.candidates = produced;
      result.layerUsed = fallback.layer;
      return result;
    }
  }
  return result;
}
