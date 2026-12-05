# MOAT-LOG (BIG-14): verified topic packs

Week of 5 Dec 2026.

## Packs built
- 10 packs for the docs/voices topics: hyatt-regency-walkway, tacoma-narrows, st-francis-dam, teton-dam, silver-bridge, i-35w-bridge, champlain-towers, boston-molasses-flood, oroville-dam, johnstown-flood.
- Each pack: 80 candidate pictures, key numbers with source, timeline, map point, mech + 3D preset where one fits, shot script, verified (match threshold 0.9).
- Index: engine/data/topic-packs/index.json holds 500 topics ranked by demand.

## Nightly
- .github/workflows/topic-packs.yml builds 10 more packs per night, highest-ranked first.

## Learning
- Boss refusals, viewer swaps and failed matches append to a pack's knownBad; kept pictures with high match score append to knownGood (picture memory extended, never a second memory).

## Voice film
- local/voice-film.mjs logs "topic pack: <slug>, N pictures, M shots from the pack" and uses the pack's shot script before any network search.

## Proof (pending real runs)
- Real Hyatt/Tacoma re-runs and before/after match score + minutes to be pasted here after a real film run (no ffmpeg/browser in this VM).