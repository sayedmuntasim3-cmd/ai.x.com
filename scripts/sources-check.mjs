import { readFileSync, writeFileSync } from "node:fs";

const reg = JSON.parse(readFileSync("engine/data/sources/registry.json", "utf8"));
const sources = reg.sources ?? [];

/**
 * Probe only the declared endpoint's HTTP response. This is deliberately NOT named "live":
 * a 2xx from a homepage or an API root does not prove that a query works, credentials are
 * accepted, a full-size file can be downloaded, or an item's licence permits use.
 *
 * @param {string} url
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [deps]
 * @returns {Promise<string>}
 */
export async function probeEndpoint(url, deps = {}) {
  const get = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 8000;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await get(url, { method: "GET", signal: ctrl.signal, redirect: "follow" });
    return `HTTP ${res.status}`;
  } catch {
    return ctrl.signal.aborted ? "timeout" : "network-error";
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Render a report that describes exactly what was measured.
 * @param {{ id: string, name: string, url: string, response: string }[]} results
 * @param {string} [checkedAt]
 */
export function formatHealthReport(results, checkedAt = new Date().toISOString()) {
  const answered = results.filter((r) => /^HTTP \d{3}$/.test(r.response)).length;
  const ok = results.filter((r) => /^HTTP 2\d\d$/.test(r.response)).length;
  const lines = [
    "# SOURCES-HEALTH (weekly HTTP endpoint probe)",
    "",
    `Checked ${results.length} declared source URLs at ${checkedAt}.`,
    "",
    "**Important:** this is an HTTP reachability probe only. It does not run a source-specific search query, validate API credentials, inspect returned media URLs, verify full-resolution downloads, or check item-level licences. An HTTP 2xx response is **not** proof that the archive is integrated or usable by Zupona.",
    "",
    `HTTP responses received: ${answered}/${results.length}; HTTP 2xx: ${ok}/${results.length}.`,
    "",
    "| id | name | declared URL response |",
    "|---|---|---|",
    ...results.map((r) => `| ${r.id} | ${r.name} | ${r.response} |`),
    "",
  ];
  return lines.join("\n");
}

async function main() {
  /** @type {{ id: string, name: string, url: string, response: string }[]} */
  const results = [];
  // Keep the weekly probe polite while avoiding a long serial wait on 217 endpoints.
  const batchSize = 5;
  for (let i = 0; i < sources.length; i += batchSize) {
    const batch = sources.slice(i, i + batchSize);
    const checked = await Promise.all(batch.map(async (s) => ({
      id: s.id,
      name: s.name,
      url: s.searchUrl,
      response: await probeEndpoint(s.searchUrl),
    })));
    results.push(...checked);
  }

  // Only the report changes. The runtime registry is curated source metadata, not an HTTP
  // status cache; a 403, 400, login page or homepage response must never disable/enable a provider.
  writeFileSync("docs/missions/round3/SOURCES-HEALTH.md", formatHealthReport(results));
  const ok = results.filter((r) => /^HTTP 2\d\d$/.test(r.response)).length;
  console.log(`probed ${results.length} URLs; HTTP 2xx: ${ok}; no runtime source status changed`);
}

if (process.argv[1] && process.argv[1].endsWith("sources-check.mjs")) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.stack : error);
    process.exitCode = 1;
  });
}
