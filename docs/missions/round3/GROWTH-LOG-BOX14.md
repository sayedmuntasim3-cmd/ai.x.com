# GROWTH-LOG, Box 14 (BIG-12 Parts 1-5), 5 Dec 2026

A new file: `GROWTH-LOG.md` is left as written.

## Part 1. Topic radar (studio tab "Topic radar", /studio/#radar; the landing page is unchanged)
- `engine/src/topic-radar.mjs`: `FAMOUS_DISASTERS` (18 events with their dates, 11 of them already have a shot script and bank), `anniversariesAhead`, `radarSuggestions`. Outlier videos come from the existing `GET /api/ideas` (`radarSearch`, needs the studio token and `YOUTUBE_API_KEY`; the tab says so when it is missing); the anniversaries need neither.
- **Measured: 4 topics ranked** from 5 Dec 2026 for the next 60 days: Silver Bridge (15 Dec, 59th anniversary, ours), Boston Molasses Flood (15 Jan, 108th, ours), Challenger (28 Jan, 41st), Columbia (1 Feb, 24th). Each line carries its numbers (years, days left, whether we have its script); an outlier line carries views, its channel's usual views, views a day, length, age.
- Not done: the "gap" list (demand but few good films) and the "news echo" proxy need live YouTube data; they are not built, not guessed.

## Part 2. Packaging
`engine/src/upload-kit.mjs`, `packaging.mjs` already do the ten ranked titles with their checks, paired thumbnails, description hook, chapters, tags, pinned comment. Added: the kit now says how to run YouTube's Test & Compare with the three thumbnails (en + bn). No title or thumbnail rule was loosened; `thumbnail-style.json` untouched.

## Part 3. Upload
`engine/src/upload-plan.mjs` (pure): `uploadPlan` builds the `videos.insert` body as PRIVATE, or private with `publishAt` for a schedule, never public; without the `youtube.upload` scope it says "needs-oauth" and prepares nothing. `shortsSchedule` puts Shorts 1-2 days ahead, each linking to the film; `publishingRhythm` needs 3 uploads. **Not done:** the resumable upload call and the one-click button on the film page; the OAuth today holds only the analytics scope (`worker/youtube-analytics.mjs`), so nothing can be sent yet.

## Part 4. Learning
`uploadLesson` (48 h and 7 days): title formula and thumbnail with the measured CTR, the share of the film watched, retention at 0:30, where viewers left; a missing number is null, never a guess. `ownChannelWeight`: 2 only after 3 films. **Not done:** writing the lessons into the craft ledger and showing them on the film page (the pull of CTR needs the same missing OAuth).

## Part 5. Proof
Tests: `engine/test/topic-radar-box14.test.mjs` (2), `engine/test/upload-plan.test.mjs` (2). No real dry run on a finished film: YouTube is not connected here, so it stops at "needs-oauth".
