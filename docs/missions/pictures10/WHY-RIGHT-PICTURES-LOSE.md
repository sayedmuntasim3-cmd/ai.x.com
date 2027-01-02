# Why right pictures lose — 60 lines where a fitting picture was in reach

Source: saved records of HYATT film run `52329050440` (`film.timeline.json`, `film.pictures.json`: 196 wrong pictures) against bank `hyatt-regency-walkway` (400 assets: 53 photos, 347 AI illustrations). Deepwater run `53097949687` was checked (`media-C1.json`, `pictures-plan.json`: 25 of 29 prep picks replaced) but only 6 had a weak line match, so the 60 below are Hyatt. Every row: the line and brief were read, the bank was searched for another picture that fit better (2+ shared content words, higher score than the chosen one), then the saved timeline and bank width were checked for the step that removed it.

Code named below: `render/asset-rank/rerank.mjs` (`MIN_STILL_WIDTH = 1600`, `MIN_VIDEO_WIDTH = 1920`, `refusal()`, `chooseSequence` with the 600 s repeat window), `render/visual-plan.mjs` (planned R1 diagram/kinetic-type cards and `requests`), `render/render-film.mjs` (later passes that fill and hold pictures).

## 1. repeat rule — 23 lines
The fitting picture is in the bank, big enough, and its caption fits the line. It was already used within the 600 s repeat window, so `chooseSequence` refused it and the ranker fell to a report page.
FOR THE LEAD: in `render/asset-rank/rerank.mjs` `chooseSequence`, when every remaining candidate is refused only by the repeat window, allow the fitting picture to return with `why: { repeat: true }` (one reuse per picture, outside the near-copy check); or grow the Hyatt bank with more real photos of the same subject. Do not widen the 600 s window for all films.

## 2. size rule — 20 lines
The fitting picture is a real Hyatt photo or report figure, but its stored width is 481, 333, 477 or 1337 px, under `MIN_STILL_WIDTH = 1600`; `refusal()` refuses it outright. The chosen picture is a Figure page that passed the width check.
FOR THE LEAD: re-harvest the Hyatt bank photos and NBS report pages at 1600 px or wider (bank build/import for `hyatt-regency-walkway`; keep the same assets, larger renders). Never lower `MIN_STILL_WIDTH` to make these pass.

## 3. later pass — 17 lines
The brief asked for an R1 diagram card or kinetic-type card (a drawn picture made for the line). The plan did not draw it; a later pass filled the slot with a bank photo of an NBS report page (title `Figure x.y`), which is text on paper, not the thing named.
FOR THE LEAD: in `render/visual-plan.mjs`, when a planned `R1` diagram/kinetic-type card fails to render, keep the card and push a drawing request through `o.requests`; in `render/render-film.mjs` the fill pass (`fillGraphicFor` / held-picture replacement) must not replace a planned graphic card with a bank picture whose title starts with `Figure` or carries no word of the line.

## The 60 lines
| # | cause | id | spoken line | chosen | should have been |
|---|---|---|---|---|---|
| 1 | repeat rule | SC0011-1 | Engineers had to hang three walkways | Aerial view of Kansas City,… | Figure 5.4 (1920 px) |
| 2 | repeat rule | SC0026-2 | second floor. A nut under the fourth-floor | Figure 5.11 | Kansas City Hyatt Regency Walkway… |
| 3 | repeat rule | SC0028-2 | hang from the fourth floor. | Figure 5.3 | Figure 5.4 (1920 px) |
| 4 | repeat rule | SC0038-1 | So the question that matters is not only | Figure 6.10 | Kansas City Hyatt Regency Walkway… |
| 5 | repeat rule | SC0042-1 | of the structural work was Daniel Duncan. | Figure 6.18 | Kansas City Hyatt Regency Walkway… |
| 6 | repeat rule | SC0043-2 | Havens Steel Company. | Figure 6.9 | Kansas City Hyatt Regency Walkway… |
| 7 | repeat rule | SC0073-1 | Then it fell onto the second-floor walkway | Figure 4.2 | Kansas City Hyatt Regency Walkway… |
| 8 | repeat rule | SC0082-1 | for a forklift. By seven fifty-two, more | Figure 5.11 | Kansas City Hyatt Regency Walkway… |
| 9 | repeat rule | SC0105-2 | on the second-floor walkway shortly before | Figure 4.4 | Kansas City Hyatt Regency Walkway… |
| 10 | repeat rule | SC0129-2 | nut for the second-floor walkway could be | Figure 5.3 | Kansas City Hyatt Regency Walkway… |
| 11 | repeat rule | SC0129-2.r | screwed on. The threads could be damaged | Figure 5.3 | Figure 5.6 (1920 px) |
| 12 | repeat rule | SC0137-2 | the second-floor walkway directly from the | Figure 5.15 | Kansas City Hyatt Regency Walkway… |
| 13 | repeat rule | SC0139-3 | crowd. Now they also carried the floor | Figure 6.10 | Figure 5.4 (1920 px) |
| 14 | repeat rule | SC0141-1 | The record gives several reasons. | Figure 6.18 | Kansas City Hyatt Regency Walkway… |
| 15 | repeat rule | SC0142-1 | But his drawings did not say that, and | Figure 6.8 | Kansas City Hyatt Regency Walkway… |
| 16 | repeat rule | SC0165-2 | In a nineteen eighty-eight opinion, the | Figure 5.22 | Kansas City Hyatt Regency Walkway… |
| 17 | repeat rule | SC0172-2 | engineer had. The engineer thought the | Figure 5.30 a | Kansas City Hyatt Regency Walkway… |
| 18 | repeat rule | SC0178-1 | engineering design. The hotel did not stay | Figure 4.4 | Kansas City Hyatt Regency Walkway… |
| 19 | repeat rule | SC0185-1 | stayed up, was taken out during the | Figure 5.32 | Kansas City Hyatt Regency Walkway… |
| 20 | repeat rule | SC0188-1 | condition. In Kansas City, a memorial was | Figure 5.13 | Kansas City Hyatt Regency Walkway… |
| 21 | repeat rule | SC0194-1 | Other things changed too. | Figure 4.2 | Kansas City Hyatt Regency Walkway… |
| 22 | repeat rule | SC0199-1 | liability. The hotel's owner offered one | Figure 6.10 | Kansas City Hyatt Regency Walkway… |
| 23 | repeat rule | SC0203-2 | treated as a formality, and a check that | Figure 5.15 | Kansas City Hyatt Regency Walkway… |
| 24 | size rule | SC0004-1 | evening, the fourth-floor walkway fell | Figure 5.22 | Kansas City Hyatt Regency Walkway… |
| 25 | size rule | SC0005-2 | seen the drawings. Keep your eye on one | Figure 5.29 | Kansas City Hyatt Regency Walkway… |
| 26 | size rule | SC0009-2 | function block, and a large open atrium | Figure 4.4 | Figure 3.1 (1337 px) |
| 27 | size rule | SC0009-2.2 | the hotel designed the walkways to look as | Figure 4.4 | Figure 3.3 (1337 px) |
| 28 | size rule | SC0011-2 | across that open space, at the second, | Figure 5.30 a | Kansas City Hyatt Regency Walkway… |
| 29 | size rule | SC0012-1 | Each was about one hundred twenty feet | Figure 6.9 | Kansas City Hyatt Regency Walkway… |
| 30 | size rule | SC0025-1 | of every beam. The rod began at the roof, | Figure 5.22 | Figure 3.11 (1337 px) |
| 31 | size rule | SC0056-1 | beams. Ten days later, an ironworker named | Figure 5.30 a | Figure 3.10 (1337 px) |
| 32 | size rule | SC0066-2 | floor were full, and guests were finding | Figure 5.7 | Hyatt Regency collapse support (4… |
| 33 | size rule | SC0074-1 | which hung to the side, stayed up. | Figure 4.3 | Kansas City Hyatt Regency Walkway… |
| 34 | size rule | SC0075-2 | nut and washer on the hanger rod pulled | Figure 5.13 | Figure 3.11 (1337 px) |
| 35 | size rule | SC0076-1 | through it. For a moment, the nut caught | Figure 5.13 | Figure 3.11 (1337 px) |
| 36 | size rule | SC0077-1-V38 | floor lost its support, the load shifted | Aerial view of Kansas City,… | Hyatt Regency collapse support (4… |
| 37 | size rule | SC0113-1 | connections. The bureau found that all six | Figure 4.4 | Figure 3.11 (1337 px) |
| 38 | size rule | SC0129-1 | would have had to thread the whole length | Figure 4.2 | Figure 3.11 (1337 px) |
| 39 | size rule | SC0130-2 | while the fourth-floor walkway was lifted | Figure 5.3 | Figure 3.7 (1337 px) |
| 40 | size rule | SC0136-1 | calculations for the loads at each | Figure 5.29 | Figure 3.11 (1337 px) |
| 41 | size rule | SC0138-1 | roof. In the new plan, the second-floor | Figure 5.15 | Figure 3.5 (1337 px) |
| 42 | size rule | SC0148-2 | box beam on the fourth-floor walkway. | Figure 6.9 | Hyatt Regency collapse support (4… |
| 43 | size rule | SC0153-2 | on the third floor, which had stayed up. | Figure 4.6 | Kansas City Hyatt Regency Walkway… |
| 44 | later pass | SC0003-2 | over half the load it was supposed to | Figure 5.22 | planned R1 diagram/card |
| 45 | later pass | SC0019-1 | The rod passes through a hole drilled | Figure 4.2 | planned R1 diagram/card |
| 46 | later pass | SC0032-2 | Required strength is the load the code | Figure 5.30 a | planned R1 diagram/card |
| 47 | later pass | SC0036-3 | made. Those drawings go back to the | Figure 6.10 | planned R1 diagram/card |
| 48 | later pass | SC0038-2 | It is who read them, and what they | Figure 6.8 | planned R1 diagram/card |
| 49 | later pass | SC0039-1 | checked. Several groups shared the work on | Figure 6.8 | planned R1 diagram/card |
| 50 | later pass | SC0039-2 | Patty Berkebile Nelson Duncan Monroe | Figure 5.7 | planned R1 diagram/card |
| 51 | later pass | SC0039-2.2 | Lefebvre, known by its initials, PBNDML. | Figure 5.7 | planned R1 diagram/card |
| 52 | later pass | SC0041-1 | professional seal on the structural | Figure 5.19 | planned R1 diagram/card |
| 53 | later pass | SC0043-1 | The general contractor was Eldridge and | Figure 6.9 | planned R1 diagram/card |
| 54 | later pass | SC0045-1 | design rules, including the one hundred | Figure 5.29 | planned R1 diagram/card |
| 55 | later pass | SC0046-1 | The city's building code at the time was | Figure 5.32 | planned R1 diagram/card |
| 56 | later pass | SC0046-2 | nineteen seventy-six, and its steel | Figure 5.32 | planned R1 diagram/card |
| 57 | later pass | SC0046-3 | provisions followed the American Institute | Figure 5.13 | planned R1 diagram/card |
| 58 | later pass | SC0049-1 | and it was part of the design the | Figure 4.2 | planned R1 diagram/card |
| 59 | later pass | SC0050-2 | as fast-tracked, with design and | Figure 5.22 | planned R1 diagram/card |
| 60 | later pass | SC0051-1 | It was a fifty-million-dollar hotel. | Figure 5.22 | planned R1 diagram/card |

Deepwater note: 25 of 29 prep picks were replaced later (mostly a burning-rig photo chosen by topic title under a bottle/diagram line); prep alternates held no fitting picture, so no Deepwater row is counted here.
