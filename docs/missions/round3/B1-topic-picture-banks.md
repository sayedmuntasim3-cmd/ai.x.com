# B1 — Topic picture banks: the right real picture for every sentence

Round 3, task B1. Rules for every round-3 task are in the pack the owner sends with each task;
the merge rules are the standing ones in `CLAUDE.md` (PR only, CI green, preview checked, production verified).

## 0. No shot may EVER render black or empty (owner's rule, 29 Nov 2026)

A frame is empty when it is dark and plain, or flat at any brightness: no picture and no words.
That is never allowed, at any point of any film, in either product (Voiceover and Idea).

When a sentence finds no good picture, the ladder goes down in this order and stops at the first rung that fits:

1. **The topic bank** (`banks/<topic>/`, built by this task).
2. **Every free source we can search**, each with the licence it states:
   Openverse, Europeana, Smithsonian Open Access, The Met, Rijksmuseum, Flickr Commons, NYPL,
   Unsplash, Pexels, Pixabay, Wikimedia Commons, Library of Congress, NASA, Internet Archive,
   DigitalNZ, SMK, Mia, Wellcome, Cleveland, ARTIC, ESA/Hubble, ESA/Webb, ESO, NOIRLab,
   NASA SVS, iNaturalist, WordPress photos, Wikipedia lead images, DVIDS (free key), NARA (free key).
   `engine/src/open-archives-lib.mjs` holds the source table; `open-archives.mjs` and
   `film-media.mjs` search it. Add a source there, never a second ladder.
3. **A designed moment** drawn from the film's own material: a map, a route, a number counting up,
   a timeline, a chart, a quote card (`engine/src/shot-plan.mjs` R1 types; `render/graphics/`).
4. **A labelled illustration (task D3)**: a drawn figure with its caption, never silent black.
5. **A different crop or move of a related picture already in the film's world** (the hold of the
   nearest strong picture of the same chapter, `engine/src/film-media.mjs` `holdPicks`).

The paper stand-in card (`render/fallback-card.mjs`, the shot's brief on the house paper) stays as the
last resort for a download that fails at render time: it is picture-bearing and readable, not black.

The test that holds the rule: the master is sampled twice a second for luma entropy and brightness
(`render/visual-audit.mjs`), every dark-and-plain or flat stretch is a critic block
(`critic.empty`), and the release gate will not pass a film that has one
(`render/render-film.mjs` `measureMaster`, `render/critic.mjs`). It catches a black flash shorter than
`blackdetect`'s 1.5 s floor. `node --test render/critic.test.mjs render/visual-audit.test.mjs`.

## 1. Why

- The owner's biggest complaint: pictures do not match the words, look cheap, and come from random free sites.
- Searching the open web per sentence while a film renders gives weak, random results. The Apollo proof
  films scored 38–56% relevance against a gate floor of 80%.

## 2. Build

1. **A bank builder.** For each topic, harvest BEFORE any film runs, from public-domain and openly
   licensed sources only:
   - US government (public domain): NASA Image and Video Library (no key), Library of Congress JSON API,
     National Archives catalog (free key `NARA_API_KEY`; skip and note it when absent), DVIDS
     (`DVIDS_API_KEY`), NOAA, USGS, FEMA, US Coast Guard, CSB safety videos (csb.gov and archive.org copies).
   - Investigation reports (NTSB, CSB, BSEE/BOEMRE, the National Commission): extract the photos and
     figures from the report PDFs (`pdfimages`), keeping caption and page number.
   - Wikimedia Commons, by category and by search: PD, CC0, CC-BY and CC-BY-SA only, with the exact credit line.
   - Internet Archive: public-domain films and the `nasa` collection.
   - Modern b-roll (ocean, rigs, ships, bridges, cities, drone shots): Pixabay (`PIXABAY_API_KEY`) and
     Pexels (`PEXELS_API_KEY`) videos, plus the free photograph sources listed in §0.2.
   Record per asset: file URL, source page, licence, credit line, year, place, named people/things,
   caption, size, kind (photo / footage / document / diagram).
2. **Quality filter:** drop photos under 1280 px wide and video under 720p, except a unique historical
   photo, which is marked `archive, small` and gets parallax or a museum frame, never small-in-black.
   Drop logos, watermarks and broadcaster bugs (the existing logo checks); drop duplicates
   (perceptual hash), keeping the best of near-duplicates.
3. **Index:** OpenCLIP embeddings (`render/asset-rank`) plus text keywords; files and `manifest.json`
   in R2 under `banks/<topic>/`.
4. **Use:** the picture ladder (`engine/src/picture-ladder.mjs`, `engine/src/film-media.mjs`) asks the
   topic bank FIRST, matching each sentence by names, year, place and CLIP similarity; live web search
   stays the fallback; credits flow into the rights report and the YouTube description.
5. **Banks to build:** Deepwater Horizon first and deepest (400+ assets, 40+ footage clips); then
   Francis Scott Key Bridge, Challenger, Tacoma Narrows Bridge, I-35W bridge, Hyatt Regency walkway,
   Apollo 11, SL-1, Big Dig ceiling, Champlain Towers (Surfside). A workflow builds a bank on demand
   (topic id input); Idea and daily films call it automatically for a new topic.

## 3. Done when

- The table of bank sizes is in `LOG.md`.
- A contact sheet of the top 60 picks for Deepwater Horizon is in `docs/missions/proof/banks/`, and it
  was looked at: no junk.
- A Deepwater Horizon test film takes 90% or more of its shots from the bank and passes the gate's
  relevance floor (80%).
- Every frame of that film is picture-bearing: `render/visual-audit.mjs` reports no empty stretch and the
  critic's `critic.empty` finding is absent (the §0 test).

## 4. Status today (29 Nov 2026)

- Sources: all of §0.2's providers exist in `engine/src/open-archives-lib.mjs` / `film-media.mjs`;
  the three free keys (`NARA_API_KEY`, `DVIDS_API_KEY`, `PEXELS_API_KEY`, `EUROPEANA_API_KEY`,
  `NYPL_API_KEY`, `FLICKR_API_KEY`, `UNSPLASH_ACCESS_KEY`) go in Cloudflare Worker `ai-x-com` →
  Settings → Variables and Secrets, never in the repo.
- Empty-frame guard: wired (see §0) — the master's own frames are sampled and a single empty stretch
  blocks the release; `render/critic.test.mjs` and `render/visual-audit.test.mjs` hold it.
- Topic banks (§2) are NOT built yet: this document is the spec, not a claim of work.
