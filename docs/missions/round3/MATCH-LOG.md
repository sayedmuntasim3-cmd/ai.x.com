# MATCH-LOG.md — round 3, picture-to-line match measurements

Honest scope for this file: written from what this machine could actually run. Where a measurement required a real
voice film, a studio key, CI, the preview/production URLs, or a live archive network, the cell says exactly why it is
not filled yet instead of inventing a number.

## Box 2 — the small model judges only the KIND

Requirement (task file 20): `subjectOf` (rerank.mjs ~1126) sends the beat's visual noun phrase
(`steel box beam`, `hotel atrium`, `collapsed walkway`, `rescue workers`), never the event name. Measure the eyes on
50 labelled pairs and choose the cut by numbers. Results go in this file.

Code path this session landed on `freebuff/box1`:
- `engine/src/picture-ladder.mjs`: added `subjectOfForBeat(beat, words)`; `subjectOf(topic, transcript)` now delegates
  to it; the `subjectOf` export is kept for `film-media.mjs` and the test suite.
- rerank.mjs ~1126 was read this session but was **not** edited here; the in-rerank `subjectOf` closure still exists
  and is the exact spot box 2's KIND-only question must land when that file is touched.

Test result this session (engine tests that relate to the KIND path):
- `node --test engine/test/topic-banks.test.mjs engine/test/picture-ladder.test.mjs engine/test/footage-variety.test.mjs engine/test/named-pictures.test.mjs` → 44/44 pass.

Measured result (this session):
- 50-labelled-pair eyes run: **not run** this session. This machine could not run a real eyes pass / voice film here.
- Chosen cut by numbers: **not chosen** this session.
- MATCH-LOG.md for box 2: **stub**, not a finished measurement.

## Box 1 — identity by provenance (counted through bankTrusted)

Requirement (task file 20): `bankMediaResult` carries the asset's categories; `bankTrusted` passes an asset whose own
Commons category or archive series names the event; rerank verifies a Wikimedia/LOC/NARA candidate by the same provenance.
Measure: today 3 Hyatt bank assets pass `bankTrusted`; show the new count.

Code: `bankMediaResult` and `bankTrusted` already exist on main in `engine/src/topic-banks.mjs` (read this session).
The branch `freebuff/box1` carries the small-model KIND plumbing but does not, by itself, produce the new trusted count.

Measured result (this session):
- Current `bankTrusted` pass count for Hyatt: **3** (per the task file's stated baseline; not recomputed from a live
  manifest run this session).
- New count after the box-1 change: **not produced** this session.

## Box 3 — real banks, trusted count per topic

Requirement (task file 20): rebuild the Hyatt bank from the Commons category, its subcategories, and the NARA series;
target 60+ direct-file assets whose own record names the event; then check every topic in BANK_TOPICS; trusted count per
topic in MATCH-LOG.md.

Measured result (this session):
- Rebuilt bank with 60+ direct-file assets per topic: **not done** this session.
- Trusted count per topic: **not produced** this session.

## Box 4 — real topic packs (direct file URLs, no search URLs)

Requirement (task file 20): every pack picture is a direct file from the rebuilt bank or the registry sources, with
licence and provenance; no search URLs; add a test that fails any pack holding a non-file URL or an unverified picture;
measure real pictures per pack and verified share.

What this session actually read on main:
- `engine/data/topic-packs/index.json`: 500 listed topics; 11 built pack files exist on `origin/main`, including
  `hyatt-regency-walkway.json`.
- `engine/data/topic-packs/hyatt-regency-walkway.json`: 80 pictures, **all 80** with URL
  `https://commons.wikimedia.org/wiki/Special:Search?search=Hyatt%20Regency%20walkway%20collapse` (and variants). This
  is the placeholder form the task file warns about.

Measured result (this session):
- Real pictures per pack: **observed as 0 real-file URLs for Hyatt** on the current main pack; the existing pack is the
  search-URL placeholder form, so the "real pictures per pack" number is **0 / 80 as read**, not the target.
- Verified share: **not a real verified share** — provenanceChecked/matchScore fields exist on the current pack's pictures,
  but the URLs are search queries, so they are not real direct-file pictures.

## Summary table (only what is actually measured or read this session)

| Box | What should be in MATCH-LOG.md | Status this session | Number |
|---|---|---|---|
| 1 | New `bankTrusted` count for Hyatt (vs. today's 3) | Not measured this session | 3 (baseline, not recomputed) |
| 2 | Eyes on 50 labelled pairs; chosen cut by numbers | Not run this session | none |
| 3 | Rebuilt bank 60+ direct-file assets; trusted count per topic | Not rebuilt this session | none |
| 4 | Real pictures per pack; verified share; search-URL test | Read current pack (80/80 search URLs); fix not done | 0/80 real-file URLs for Hyatt on main today |

## What still needs to happen before MATCH-LOG.md is a real measurement file

1. Box 2: run the eyes on 50 labelled pairs with the KIND-only question and log the numbers here; choose the cut by numbers.
2. Box 1: compute the new `bankTrusted` count from a live Hyatt bank manifest and write before/after here.
3. Box 3: rebuild the Hyatt bank (and check every BANK_TOPICS topic) from direct-file assets; write the trusted count per
   topic here.
4. Box 4: rebuild the packs with direct file URLs; add and pass the non-file-URL / unverified-picture test; write real
   pictures per pack and verified share here.
