# The owner's orders and where each one stands

Nothing he asks may get lost. Kept by the Master Boss; every new order gets a line the same day. An order is closed only
when it is merged and measured. Delete no line: mark it done, with the proof. Started 1 Jan 2027, 11:50 UTC.

| # | Order (1 Jan 2027, in short) | Owner of the work | State |
|---|---|---|---|
| 1 | All 13 dimensions at 8 or more by hard measurement, compared with the niche's best films | lead | open: average of 6 films, pictures 2.7 and animation 6.0 lowest |
| 2 | Pictures first: the right picture under every line, sharp, not repeated | Picture Boss 5, 6, 7 | open. #846, #858, #861, `claude/picture-boss7-line-judge`, `claude/lane-u-unseen`. The ranking crashed silently on #846's branch; fix first, earlier picture scores of that branch are not valid |
| 3 | Animation: ChatGPT alone; do not do it twice; review its work and merge it | ChatGPT, lead reviews | open: #857, job `animation10/JOB-2027-01-01.md` |
| 4 | Thumbnails: what works on YouTube, not anyone's taste. Study all of ours, the best and the breakout channels; try new kinds; the best goes in by itself | Thumbnail Boss | open: `claude/lane-t-world-class` |
| 5 | Colour and grade | Colour Boss | waits for #846: #854 |
| 6 | Retention and hook (5.8 to 7.2 on some stories) | Colour Boss, from 1 Jan | open |
| 7 | Why people watch this niche: hits against misses, when to publish, how YouTube spreads a film; then build every film by it. Other niches later | Research Boss | open: `DEEPWATER-LAUNCH.md` due 2 Jan, `WHY-PEOPLE-WATCH.md` after it |
| 8 | First upload: Deepwater Horizon, aimed at 4 January, only if it is good; he watches it first | Picture Boss 5 | open: full film to be made again with the fixed ranking |
| 9 | Two things at once, always: the platform and the videos | Master Boss | standing |
| 10 | No finished work left unmerged, whoever made it; merge when it is good, without asking him | lead, Master Boss | standing; checked 1 Jan, see below |
| 11 | Sessions that only cost tokens are paused; nobody sits idle behind a merge | Master Boss | standing; Picture Boss 4 stopped, its work merged (#838, #843, #859) |
| 12 | Fixing one thing must not break another: no dimension may fall by more than 0.3; a step that fails must say so loudly | lead | open: loud failure and an end-to-end ranking test |
| 13 | Use the systems that exist; build no second one | all | standing |
| 14 | Seven large jobs for ChatGPT, pictures and animation, one after the other, each in a new chat; it merges its own work | ChatGPT | open: `chatgpt/JOB-1` to `JOB-7`. Claude sessions do not do these: report figures (2), the exam of pairs (4), footage (5), all drawing (1, 3, 6) |
| 15 | Work more, write less; no messages that only inform | all | standing |
| 16 | Only the Master Boss on Opus, every other session on sonnet; fewer tokens for the same or better work (rule in `CLAUDE.md`, 1 Jan) | Master Boss | standing; all working sessions are on sonnet |
| 17 | ChatGPT's seven jobs and its PRs are ChatGPT's alone; he hands it the files one by one; no Claude session edits, joins or merges them | ChatGPT | standing; we only check production and the next film's numbers after its merge |
| 18 | A chat that eats many tokens (about 200k) is replaced by a small one that goes on from the same place. Nothing may be lost, left unmerged, half done or begun anew: (1) everything pushed and a handover file, (2) the new chat starts from it, (3) only then is the old one archived, and he is told | Master Boss | standing |
| 19 | Work is pushed after every step and has a PR early; a green, reviewed PR is merged in the same turn. He found one worker's test only in its container and a green group left waiting (1 Jan) | all | standing |
| 20 | Thumbnails 10 of 10: three different proven kinds per film, no repeated "BUILT TO ...", the real failure in the picture, the YouTube Studio advice stands (a measurement against it goes to him, nobody changes it), blind pairs against the niche's hits decide, winners recorded from Test & Compare | Thumbnail Boss 2 | open: `claude/lane-t-kinds` |
| 21 | Thumbnails and research never stop | Thumbnail Boss 2, Research Boss 2 | standing |

## Check for lost work, 1 Jan 2027
Every branch changed since 24 Dec was compared with main and the open branches by its code lines. Reworked lines read as absent, so
this finds candidates and proves nothing alone. Almost all is in main or in an open PR. What still holds code that main does not have:
- `codex/anim-drawing-delivery` (#782) and `codex/animation-cinema-phase-guard` (#723): animation, ChatGPT judges them.
- `codex/longform-hook-evidence-continuation-24dec` (#697): hook, about 1,280 lines; order 6 reads it and takes only what still helps.
- `codex/hyatt-773-automatic-review`, `codex/film27-hyatt-automatic-751`: about 170 lines each beyond the common rest; order 6 reads them.
- `own-brain-drawings` (#836): two film pairs, no gain; ChatGPT tries it once on Buffalo Creek.
- `claude/voice-niche-bakeoff`: research only; the voices were chosen from it.

## 1 Jan 2027, evening (through the Master Boss)
22. "The first film is released only if it does not lose beside the niche's 20 to 40 million view films; no dimension may be weak; quality before the date."
    Gate: all 13 dimensions at 8+, all pictures judged, side by side with three top films.
23. Thumbnails come, for now, from YouTube Studio, made by the owner. The platform learns his look (`docs/research/thumbnails/owner-look`).
