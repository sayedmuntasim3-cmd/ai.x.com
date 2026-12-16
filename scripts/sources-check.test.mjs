import assert from "node:assert/strict";
import test from "node:test";
import { formatHealthReport, probeEndpoint } from "./sources-check.mjs";

test("endpoint probe reports HTTP response codes; a 2xx is not called live", async () => {
  const seen = [];
  const response = await probeEndpoint("https://archive.test/api/search", {
    fetchImpl: async (url, options) => {
      seen.push({ url: String(url), method: options.method, redirect: options.redirect });
      return new Response("{}", { status: 200 });
    },
  });
  assert.equal(response, "HTTP 200");
  assert.deepEqual(seen, [{ url: "https://archive.test/api/search", method: "GET", redirect: "follow" }]);
});

test("auth, query and anti-bot response codes remain distinct instead of becoming generic live/broken", async () => {
  for (const status of [400, 401, 403, 404, 429]) {
    assert.equal(await probeEndpoint("https://archive.test/api", {
      fetchImpl: async () => new Response("unavailable", { status }),
    }), `HTTP ${status}`);
  }
});

test("network failure and timeout are reported separately", async () => {
  assert.equal(await probeEndpoint("https://archive.test", {
    fetchImpl: async () => { throw new Error("DNS unavailable"); },
  }), "network-error");

  const timeout = await probeEndpoint("https://archive.test", {
    timeoutMs: 5,
    fetchImpl: async (_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }),
  });
  assert.equal(timeout, "timeout");
});

test("health report states that HTTP reachability does not prove search, credentials, media or licence", () => {
  const report = formatHealthReport([
    { id: "nasa", name: "NASA", url: "https://images.nasa.gov/search", response: "HTTP 200" },
    { id: "nypl", name: "NYPL", url: "https://api.nypl.org/", response: "HTTP 401" },
  ], "2026-12-12T00:00:00.000Z");
  assert.match(report, /HTTP endpoint probe/);
  assert.match(report, /does not run a source-specific search query/);
  assert.match(report, /validate API credentials/);
  assert.match(report, /full-resolution downloads/);
  assert.match(report, /item-level licences/);
  assert.match(report, /HTTP 200/);
  assert.match(report, /HTTP 401/);
  assert.doesNotMatch(report, /\| NASA \| live \|/);
});
