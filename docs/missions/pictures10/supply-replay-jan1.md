# Supply count and must-draw lines: Deepwater 4-8, Hyatt, Surfside (1 Jan 2027)

Saved films 53097949687, 53096633338, 53096631216. By replay and by eye (one person). No new film.
The count is per spoken sentence (95), not Boss 7's passed pictures (97), so the two are close but not the same.
Those three films were made while the picture ranking was stopped, so what was on screen is the plan's raw choice.

## What the three films showed
| Film | Lines | Right on screen | Not right | of which: a right picture is in the film's own bank | must be drawn |
|---|---|---|---|---|---|
| Deepwater 4-8 | 30 | 10 | 20 | 4 | 16 |
| Hyatt | 36 | 17 | 19 | 14 | 5 |
| Surfside | 29 | 10 | 19 | 4 | 15 |
| All | 95 | 37 | 58 | 22 | 36 |

## Wider sources (#858 with #861 and #864): 0 more lines
Local harvest without upload, 25 minutes a topic: Hyatt 397 to 398 kept (1 new report figure), Surfside 207 to 237 (new real
pictures: rescue teams at the site). None shows a line that had no picture. The Deepwater harvest died unfinished; that bank holds 961 of at most 1000.
**Supply is not what loses these lines.** An exception: a story with no bank. Skyway (run 53134460150) had 0 pictures because the
12-minute limit stopped its first harvest before anything was saved (36 % distinct). The full harvest now runs on branch films too (#858, joined).

## Choosing the 22 that exist (the bank's line matcher, `local/bank-lines.mjs`)
A right picture is first for 3 lines, in the first three for 7, in the first ten for 13.
Tried, neither shipped:
- another weight between what a picture shows and what its record says, or the sentence before as context: no better (top three 4 to 7);
- our own brain (Qwen3-VL-4B) picking from the 20 best records: 2 right against the matcher's 3, "none" for 13 that had one,
  a pick for 6 of 36 lines that have none; 11 s a line.

Most of the 22 are report drawings (Hyatt), where a title such as "Figure 3.11" says little about the sentence.

## Must be drawn
For whoever draws (JOB-3). Line numbers are the sentences of the saved film. Check every word and number against the script's facts file.
Each drawing is simple and true: no invented face, logo, reading or number, and it reads as a drawing.

### Hyatt Regency
| Lines | Words | One simple true drawing |
|---|---|---|
| 3 | The hotel was barely a year old. | A calendar: hotel opening to the collapse, about one year. Dates only from the facts file. |
| 7 | Crown Center was a Hallmark development, and the hotel was owned by the Crown Center Redevelopment … | Plain ownership card: Crown Center Redevelopment Corporation (a Hallmark development) owns the hotel. |
| 24 | The plans said a walkway should carry one hundred pounds on every square foot of floor. That number is a … | A walkway floor with a 100 lb weight on each square foot; label "live load: people". |
| 28, 29 | Each walkway hung from the rod and carried its own weight. The second floor did not hang from the fourth … / It hung from the same rod, below it. | One rod, two walkways: the lower one hangs from the same rod below; no link between the two floors. |

### Surfside
| Lines | Words | One simple true drawing |
|---|---|---|
| 1, 10 | Think of a pipe that freezes in winter. / It expands. Think of a pipe that freezes in winter. Water turns to ice, takes up more room, and the pipe … | A water pipe: water turns to ice, takes more room, the pipe splits. Reads as an analogy. |
| 5 | It was water. The pool deck sat a few blocks from the ocean. | Map or side view: the pool deck a few blocks from the ocean, water over it. |
| 11, 12, 15 | Rusting rebar does the same thing, slowly. / It pushes outward on the concrete around it. The concrete cracks. / The damage feeds itself. | A bar in concrete: rust grows, pushes out, the concrete cracks, more water gets in, the loop repeats. |
| 17 | It slowly weakens both the concrete and the steel inside it. Nobody could see this happening. The damage … | A slab cut open: the surface looks sound, damage under it. |
| 20, 23 | It pointed to what it called a major error in the construction of the pool deck. / That was a written warning from a licensed engineer, three years before the collapse. | A plain report page card (2018): "major error" and the warning. Only words the script quotes; no fake letterhead or signature. |
| 21, 22 | The waterproofing had not been sloped, so rainwater sat on it instead of draining away. Over the years, … / The waterproofing was beyond its useful life, and it needed to be removed and replaced. And it warned that … | The deck in section: flat waterproofing, rain standing on it; then the layer marked for removal. |
| 25, 26 | Here, the story is not about concrete. / It is about people, and money. | Plain words card: not concrete; people and money. |
| 28 | Owners disagreed about whether to do it, and how soon. The board of the association changed. Costs went up. | Owners around a table, no faces; a cost bar that rises. |
| 29 | At a meeting in November twenty eighteen, residents were told by the town's building official that the … | A meeting card: November 2018, "very good shape", as the script says it. |

### Deepwater Horizon (see also must-draw-deepwater.md)
| Lines | Words | One simple true drawing |
|---|---|---|
| 1, 2, 3 | Think of a bottle of soda. / While the cap is on, the gas stays dissolved and calm. Loosen the cap even a little, and bubbles rise. / Loosen it fast, and the drink sprays out of the bottle. A deep oil reservoir is like that bottle, but at a … | A soda bottle: cap on and still, loosened and bubbling, off and spraying. An analogy. |
| 4, 14 | As long as the mud is heavy enough, the oil and gas stay put. / That is what they were holding back: oil and gas under huge pressure, held in place because the rock below … | The well column: heavy mud pushing down, oil and gas pushing up, balanced. |
| 10 | When the drilling is finished, the well is sealed so it can be left safely and later turned into a … | The finished well sealed and left, to be opened later for production. |
| 15, 16 | So how do you know that the seal you cannot see is really holding? / The crew must be sure the cement worked. | The cement hidden at the bottom, a question over it, the crew reading a gauge far above. |
| 17, 18, 22 | Engineers talk about barriers. / A barrier is anything that stands between the oil and gas in the rock and the people on the rig. Cement at … / The idea is that no single barrier has to be perfect, because there are several in a row. For a blowout to … | The well section with each barrier lighting in turn; a blowout needs all of them to fail. |
| 23 | Macondo had already shown it was a difficult well. Another rig had started it the fall before, until a … | Timeline: a first rig starts the well, a hurricane damages it, Deepwater Horizon takes over. |
| 25 | The crew had had to bring it under control. Some of them had taken to calling it the well from hell. | Quote card: "the well from hell". |
| 27 | The plan had allowed fifty-one days and about ninety-six million dollars. | Card: plan 51 days, about 96 million dollars. |
| 29 | That pressure matters, because in the final days, a series of decisions were made that saved time or … | Decision cards that stack, each raising a risk mark. |
| 30 | It used a special nitrogen foam cement, a lighter mixture meant to avoid fracturing the fragile rock. A … | Foam cement: cement with gas bubbles, lighter, over fragile rock. |
