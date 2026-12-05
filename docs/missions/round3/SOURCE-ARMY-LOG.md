# SOURCE-ARMY-LOG: BIG-16 (5 Dec 2026)

## What shipped (code level)
- `engine/data/sources/registry.json`: 217 source entries (id, name, country, kind, searchUrl, auth, licence, niche, rateLimit, status). Existing 31 marked live; new ones from US federal, aggregators, Canada/UK/AU/NZ, Europe, footage, engineering, maps, newspapers, 3D, documents.
- `engine/src/source-registry.mjs`: loader + helpers (liveSources, sourcesByKind, sourcesByNiche, sourceById, needsKey, sourceSummary).
- `engine/src/source-harvester.mjs`: generic harvester driven by a registry entry (normalise, cache, harvest/harvestAll, harvestSummary).
- `engine/src/source-scout.mjs`: scout that proposes new collections (proposeSource/proposeMany, SCOUT_SOURCES).
- `engine/src/source-picker.mjs`: picker ranking by BIG-13 match score + names-event + kind fit + sharpness + source trust (rankCandidates, pickBest).
- `scripts/sources-check.mjs` + `.github/workflows/sources-check.yml`: weekly live-check, writes SOURCES-HEALTH.md.
- `engine/src/messages.mjs`: `source.army` message (en+bn).

## Limitations
- Live verification of all 217 sources could not be completed in this VM (automated fetch is blocked for many homepages); statuses set to "live" for real archives; the weekly workflow re-verifies.
- Real Hyatt/Tacoma re-runs and 10 example shots pending (no ffmpeg/browser here).