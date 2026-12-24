# Shorts Phase 5 — delivery and upload kit (partial)
Scope: narration Shorts only. Stable short-1..3 identities survive render or upload
failure; the actual current download is separate from readiness. Existing
long-film/Quran packaging and auth remain unchanged. The runner sends the cleaned
delivery JSON last, the Worker validates the stored file names and strips raw
diagnostics, and the existing upload pack presents each slot, score (or unmeasured),
calibration, reason, review groups, and title/description/hashtags. Copy is
draft-only; source words and complete sentences, never a made-up title. No measured
ASR or valid title means no ready kit. Existing film-wide upload-kit.json is not
replaced.

Readiness requires all eleven supplied dimension scores >=7, overall >=8,
explicit passed calibration, no failed/unknown check, explicit ready from judge,
an actual delivered file, and nonempty upload kit. There is no calibrated evidence
yet. This PR does not alter the renderer or wire the independent Phase 2/3/4
drafts together (#677, #678, #680); current output stays NOT READY when lacking
evidence. Benchmark #679 uses public listing metadata, not full videos or
retention; it is not a causal validation. No claim of production readiness,
release score, audience response, live deployment or new rendered Shorts.

Verified focused test suite: 43 passed, including stable slot failure/refusal,
source span metadata, private-field stripping, actual file presence, and the
existing owner-only extras path. Independent root CI and integrated render
acceptance remain necessary.
