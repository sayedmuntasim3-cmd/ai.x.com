# Deepwater Horizon — packaging

Practices the scorecard's `packaging` measure: the title, the thumbnail and the chapters describe the same film the
script actually is. Nothing in this file promises a scene the script does not contain.

## Title

**Deepwater Horizon: the well that was already finished**

Why this one: the film's question is not "what happened" (the world watched it happen in 2010) but "how does a rig lose a
well it had already finished drilling". "Already finished" is the fact that makes the story strange, and it is honest —
the well had reached total depth on 9 April, eleven days before the blowout.

Alternatives, in the order they were rejected:

1. *Nine minutes: the night Macondo blew* — accurate and dramatic, but it sells a 16-minute film as a 9-minute one.
2. *The cement, the test and the valve* — the film's structure in five words, too technical for a thumbnail.
3. *Eleven men and eighty-seven days* — the human and the environmental halves, but it skips the engineering, which is where
   the film's answer lives.

## Thumbnail

One frame, no text over the subject: the rig at night, floodlights on, shot from above and slightly ahead, the sea black
around it. Small cream caption block in the lower third in the house serif: **"already finished"**. No fire, no smoke, no
oil plume: the fire is the ending of the story's first act, and a fire thumbnail makes this look like every other spill
video. The rig intact is the more unsettling image, because the viewer knows what is coming.

Text-free variant for the channel's own experiments: the same frame, uncropped, with no caption at all.

## Description

Forty-one miles into the Gulf of Mexico, on the night of 20 April 2010, a drilling rig was closing a well it had already
finished drilling. Nine minutes after the first mud spilled onto the deck, the Deepwater Horizon was on fire. Eleven men
died. This is the story of the four ordinary decisions that turned a difficult well into the largest accidental marine
oil spill in the history of the industry — and of what three official investigations found when they read the paperwork
afterwards.

Sources named in the film: the National Commission's report to the President (2011), the BOEMRE/Coast Guard joint
investigation (2011) and the Chemical Safety Board's blowout-preventer analysis (2014). The full ledger is in this film's
`sources.md`.

## Chapters

Times are the script's spoken timings at 150 words per minute; the rendered film will differ by the narrator's pace and
the gaps between paragraphs, so the chapter marks are written from the rendered film's `timeline.json`, not from this
table.

| # | Time | Chapter |
|---|---|---|
| 1 | 0:00 | Cold open: nine minutes |
| 2 | 1:10 | A well with no room for error |
| 3 | 2:54 | The cement that was meant to seal it |
| 4 | 4:40 | The test that said the well was safe |
| 5 | 6:18 | The kick |
| 6 | 7:57 | Eleven men |
| 7 | 9:26 | The valve that was supposed to close it |
| 8 | 10:59 | Eighty-seven days |
| 9 | 12:25 | What the investigations found |
| 10 | 13:59 | What changed, and what did not |

Ten chapters, a new one every 95–110 seconds of speech, which is inside the 90–120 second rule in the story engine.

## Series frame

This is the first film of the **Systems That Failed** strand: a disaster everyone remembers, explained through the
decisions that were approved on the day. The next two candidates are the St. Francis Dam (already in the topic list as
`st-francis-dam`) and the Tacoma Narrows Bridge (`tacoma-narrows-1940`). The strand's promise to the viewer, stated in the
cold open of each film and paid off at the end: *you will know which decision mattered, and the sources will say so.*
