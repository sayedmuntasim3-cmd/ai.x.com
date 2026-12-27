# YouTube work: handoff (25 Dec 2026)

For the next session that talks with the owner about YouTube, thumbnails, titles or hooks. Read this, then the part you need of
`docs/research/YOUTUBE-RULES.md`. Nothing from his chat of 25 Dec is only in the chat.

## What he asked, in order
1. A prompt for the AI inside YouTube Studio ("Ask Studio"), then the best of its answers built into the platform for every session.
2. Follow **no single adviser** (Studio, Claude, ChatGPT, himself). Compare all, keep what is best, and give him an honest no when it is no.
3. Drop nothing of what he pasted: every rule stands in `YOUTUBE-RULES.md` with a verdict.
4. Rebuild the thumbnails; better titles; better hooks; no trouble with YouTube's rules.
5. He likes the **system** of the "1 FATAL FLAW" thumbnail (true photograph, huge words, the broken part in a round window), not that exact picture.
   Use it if it is good, use something better if there is one.
6. Tell every session how to work (section 13 of the rules), animation and pictures above all.
7. He is not sure his two reference thumbnails are world-class; he wants whichever is really best. Verdict given: their **system** is right (few huge
   words, one failure, dark and cool world); their **pictures** are not usable (a dam that never existed). Ours keeps the system on true photographs.
8. His weekly limit is nearly used: write everything down, no waste.

## Done
- PR #720 (merged): new thumbnail look, light, fault words, fault titles, wrong pictures refused, the rules file.
- 26 Dec: thumbnails again (whole subject, cleaner old photographs, the wreck first, a drawn part for the dam films): `THUMBNAIL-STYLE.md` section 13, last part.
- The drawn-part window: `render/cause-details.mjs`, `render/three-d/cause_details.py`, six drawings in `render/assets/causes/`.
- Told: Picture Boss 3, the lead session, the animation session; comments on PRs #697 (hook), #674 and #611 (animation).
  25 Dec, evening: Picture Boss 4, Boss 2, the cinematic film session, the animation session again, and #697 again.

## The first upload
A 3.5-minute Deepwater video **made with ChatGPT, not here**. What it did wrong: `YOUTUBE-RULES.md` section 4. He may take it down; "private" does the
same as deleting and can be undone.

## Open, in order
1. **The hook in the finished film.** DONE in the critic (26 Dec, branch `freebuff/169bb44342d6d0b078bf4f8d`): `openingReport` in `render/critic.mjs` measures on a finished film's own captions seconds to the first question (rule: by 20 s), the first named person (by 60 s) and the longest lecture with no person, danger or clock in the first two minutes (rule: 15 s or less); notes only, never a block. One rule set now lives in `engine/src/opening-hook.mjs`, shared with `local/script-check.mjs`. **Still open:** no finished film has shown the three notes yet.
2. **The next film with a NEW opening** is still to be made and looked at. Film 751 (run 51835145964, old opening) was looked at on 26 Dec: one
   thumbnail stood on a clean-up ship, fixed in `inThePicture()` of `render/thumb-pop.mjs`; the release gate refused the film for its pictures (5.8/10).
3. **More drawn parts** when a film needs one: a dam's foundation sliding (St. Francis), a tank wall (Boston molasses), a deck twisting (Tacoma).
4. Studio's rulebook, sections 7-12, was never pasted. He types "continue" there; put each line in the rules with a verdict.
5. After 5-10 uploads with 500 impressions or more each: our own numbers replace the guesses.

## Questions worth asking Studio (when he offers)
- After an upload: "At which second do most viewers leave, and what is on screen and said in the 10 seconds before?"
- After an A/B/C test: "Which thumbnail won by watch time share, and by how much?"
- "Which search words and which suggested videos brought viewers to this video?"
Its answers about our own numbers are data; its general advice is opinion.
