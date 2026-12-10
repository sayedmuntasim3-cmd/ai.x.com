#!/usr/bin/env node
// Builds engine/data/niche-market.json (the niche market ledger and the 40 ranked next topics).
// Usage: node local/niche-market.mjs [--print]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { buildMarket, topTen } from "../engine/src/niche-market.mjs";

const root = new URL("../", import.meta.url);
const read = (/** @type {string} */ p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
const market = buildMarket({ rows: read("docs/research/data/engineering-reference-videos.json"), seeds: read("engine/data/niche-topic-seeds.json"), thumbTags: read("docs/research/data/top200-thumbnail-tags.json") });
if (process.argv.includes("--print")) console.log(JSON.stringify(topTen(market), null, 1));
else {
  writeFileSync(new URL("engine/data/niche-market.json", root), JSON.stringify(market, null, 1) + "\n");
  // the studio page shows the top 10 (static file; the studio cannot read engine/data)
  mkdirSync(new URL("public/studio/data/", root), { recursive: true });
  writeFileSync(new URL("public/studio/data/niche-market-top.json", root), JSON.stringify({ nicheFilms: market.nicheFilms, topics: topTen(market) }) + "\n"); console.log(`niche-market.json: ${market.topics.length} topics, ${market.nicheFilms} films`); }
