# JOB 5 state — 2 Jan 2027 (Bangladesh)
**This job is now done by a Claude session (branch `claude/job5-footage`); ChatGPT's limit ran out.**
- General footage is in: `engine/src/general-clips.mjs`, 69 pieces (DVIDS + National Archives, federal/public domain; 36 at 720 lines, the rest 480). Bank `general-footage`, built by bank-build like a topic.
  The renderer puts one only on a bare word card whose line speaks of that kind of thing (`generalOnCards`); never on a line about the event, never a whole bridge/dam in a bridge/dam story, years kept.
- All 69 looked at as cut by the real build (first, middle, last frame): docs/research/general-job5-bank-1..3.jpg. Faults found and fixed before this (wrong seconds, a listing platform, two portrait clips).
- Replay (saved films' captions): Deepwater 10 of 48 sentences offered, Oroville shot script 8 of 65; none names the event. Not proven in a rendered film yet.
- The 13 NOAA pieces of the earlier list are NOT in: their files are reachable only through the player's access key, which a safety check refused. Do not go around it.
- Not found free and clean: a modern rig's drilling floor, pipe handling, blowout preventer. Thunder Horse frames of the listing platform stay out.
- Merged (PR #927). Bank built on main (run 53214022179) and checked live: https://ai-x-com.sayedmuntasim3.workers.dev/api/banks/general-footage/manifest.json holds 69 clips.
- NEXT (handover): 1) See in the next rendered film that the log says "General footage: N bare card(s)". 2) Optional: up to ~30 more clips (rivers in flood, steel/cranes, modern inspectors). DVIDS search is behind a bot challenge: find pages by web search, open them one by one. Sample frames accurately (no -skip_frame), check every cut.
## Earlier (ChatGPT)
- Started after reviewing JOB 2's state; its picture work has gaps. Only verified motion is allowed here; no changes to planners, judges, voice, hooks or grade.
- Oroville: 11 new windows, one 1080p source, all 11 cut locally at 720p; see docs/research/FOOTAGE-OROVILLE-JOB5.md. Branch, not merged. Bank/render/CI still required.
- Key Bridge: DVIDS 925903 and 919217 verified at 1080p, seven response/steel-removal windows cut and inspected. 920133 rejected for portrait orientation and visible USCG marks. PR #916 opened with seven new bank rows.
- Deepwater: already has hand picks. DVIDS 315684 downloaded 720x480 (title card, dark cockpit, hazy site), rejected as weaker and not original event. 315070 already in bank data; no duplicate.
- Katrina: DVIDS 357945 1280x720 original; relief barge and shelter, not levee breach; 312918 original downloaded (720x480); inspected all 38 samples, first 30 s are flood overflight, later rescue is discoloured/close people. No bank rows yet.
- I-35W: DVIDS 27199 agency aerial aftermath, page states PD but MP4 not listed; HLS largest 640x360, MP4 HTTP 404; refuse under 480-line event minimum. NTSB animation on YouTube not taken.
- Challenger: NASA NTRS 19940029282 has no direct download; Commons file sourced from YouTube refused; IA NASA-labelled copies not accepted without original provenance.
- Buffalo Creek: WVU reel archive 233861; independent 1975 film, rights not proven. IA title search returns documentary/other Buffalo Creek sites; out.
- Surfside: CNN/TV and private security footage not taken; DVIDS search returned ERDC audio, not moving event footage. Continue seeking official NIST/FEMA source.
- Hyatt: IA title results mostly other hotels, YouTube documentary/educational copies not taken.
- Big Dig: IA town TV 2001 tour and TV reports not taken (no rights); NTSB video source not verified.
- Sunshine Skyway: WTVT 1980 TV footage refused; IA 2007 stock of replacement bridge cannot stand for 1980 event.
- Willow Island: private YouTube documentary refused; no IA exact-title movie results.
- SL-1: IA gov.ntis.A13886VNB1 and Prelinger briefing film government-labelled, original film rights/credits and frames still need checking. YouTube copy out.
- TMI: IA CSPAN/TV/YouTube copies refused; official NRC video on YouTube only, continue NARA/NRC original source search.
- General: DVIDS 969001, 4K Cleveland pier repairs, frame-reviewed; useful 2025 construction imagery only, not yet cut or in generic bank. 16/150 general research cuts verified (NOAA marine and USCG/NOAA air-sea batches); 0 integrated. See docs/research/FOOTAGE-GENERAL-JOB5.md.
- 14/14 initial source searches, not 14 full case audits; 18 new bank rows across #914 and #916; not enough to pass 8 stories × 5 or 150 general pieces.
- Next (owner order): finish 150 general cuts first, then authenticated pre-explosion Deepwater and same-type rigs, then other stories. #914/#916 owner-managed. Existing bank path and comparative film required; recheck 30 random cuts.

- CI first #914 failed only studio engine copy mismatch (2065 passed / 1 failed platform test); synced engine copy, new CI pending. #916 also synced. Voice-film run 53177869534 active; do not start a concurrent film.
