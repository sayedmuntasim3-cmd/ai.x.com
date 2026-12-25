# Handover to Picture Boss 4 (25 Dec 2026, 12:10 UTC)

Picture Boss 3 stopped at the owner's order: the weekly limit stood at 92 %. Nothing is to be lost or done twice. Read this file, then only
the part of `BOSS.md` you need.

## Update by Picture Boss 4 (25 Dec, 20:10 UTC)
- #721 merged, production checked. `pic-d10-francis`, `pic-d12-next`, `pic-d13-teton` joined in PR #726 (`claude/pic-boss4-join`): CI green, ON HOLD, its replay table is in the PR.
- Film 728 (Deepwater): the renderer was offered 188 bank stills; film 726 had 342. Counted from both `topic-bank.json` files; 175 were gone, mostly clean-up. The fill code counts the
  same on both commits, so the bank's content changed, not the code. The live bank (rebuilt 11:50) offers 279 stills and 75 clips. Not yet proven by a film.
- St. Francis has 102 photographs and 19 clips; script-against-bank table and footage hunt NOT started (d10.md round 8, d11.md).
- Next: a bank built with #726, the same replay with it, then decide on #726.

## What the owner wants
- Pictures that show what the words say, no wrong picture, a strict 10/10 as goal; first target 7 so that a film passes. Report only
  measured numbers. No views promised. Animation is on hold ("থাক আপাতত").
- No picture work may stay stuck in a PR or on a branch, and none may be left half done and begun again elsewhere.
- Limits: no money, no paid API, no Claude API in the product; delete nothing; no force-push; landing page look unchanged; no picture
  shown as real that is not; the repository is public, nothing private in it.

## Measured state
| Film | All | Pictures | Note |
|---|---|---|---|
| Deepwater 726 | 8.6 | 6 | draft; motion 6, animation 6, grade 7 |
| Teton 727 | 8.3 | 4.7 | draft; made with code BEFORE today's fixes |

No film has yet been made with today's fixes: their effect on the score is not known. By eye: Teton 727, 40 shots: 10 right, 15 weak,
15 wrong. Deepwater, replay with the new drawings, 77 shots: 7 right, 16 weak, 54 wrong (before 2 / 19 / 59 of 80).

## Merged on 25 Dec
#707 #710 #712 (one photograph no longer 17 times: 4 on a replay), #713 and #716 (report pictures Johnstown, St. Francis, Old River),
#715 (a full disk no longer hangs the plan), #717 (film colours under kinetic words), #718 (Deepwater drawings on named lines, more Old
River and Johnstown, one picture once), #719 (no second of a clip twice: replay Deepwater 8 to 1, Teton 23 to 4).

## Banks
- Looked at, 48 real photographs each: Teton (new, 159 photographs, very good, but about 70 are only called "2131 Teton Flood"),
  St. Francis (best, 103), Old River (new, good), Deepwater (true, nearly all clean-up).
- Builds queued or running on main at 12:00 UTC: boston-molasses-flood, johnstown-flood (twice, the second is the one that counts),
  old-river-control, deepwater-horizon (from main 195f0afe). One topic per run. Look at each afterwards, by eye.
- After #721: old-river-control once more.

## Work not in main, group A: new, to be finished and merged first
| Branch | What | State |
|---|---|---|
| `claude/pic-oldriver-film`, PR #721 | 22 true Old River clips; the 1973 and 1927 flood photographs keep their place | preview seen on 4a402853; merge when CI is green and Boss 2's #704 is in |
| `claude/pic-d13-teton` | no other dam under the named dam; at most 3 uses of a photograph; true titles for the Teton photographs | in work; conflicts with main (#720 also set a stock rule: keep ONE list of stock libraries) |
| `claude/pic-d12-next` | clean-up pictures never under lines about the well or the night; rig pictures; new ordered scenes | in work |
| `claude/pic-d10-francis` | St. Francis script matched to its bank line by line | in work, may not be pushed yet |
| `claude/pic-d11-francis` | true footage for St. Francis | in work, may not be pushed yet |
| `claude/pic-commission-seat` | seats the owner's ordered pictures and clips on their lines | tested with stand-ins only; waits for the owner's test files; conflicts with main in 2 places |
| `claude/pic-commission` | the first list of ordered scenes (v1), replaced by v3 | keep; v3 is in the seat branch (`commission/needed.json`) |
| `claude/pic-boss-notes` | these notes | merge as documents |

## Group B: older branches of picture work, not in main (checked by `git merge-tree` only, NOT read)
For each: does main already do this? If yes, write one line here and leave the branch. If not, bring the useful logic onto a new branch
from main. Do not merge them as they are, most conflict. Cheapest first:
- Merging changes nothing, so already in main: `pictures-as-shown`, `pictures-of-the-day` (PR #665 is still open: say so on the list).
- Small remains: `sharper-picks`, `pictures-together`, `pictures-22`, `pictures-27`, `pictures-35`, `ai-pictures-groq`, `no-topic-subject`,
  `w6-hook-pictures` and the two `fix/hook-picture-floor-*` (same work three times), the two `fix/eyes-clip-benchmark-*`.
- Larger remains: `picture-identity`, `same-picture-records`, `pictures-25`, `pictures-batch2` (35 conflicts), `r5-old-river-bank`,
  `freebuff/big13-exact-picture`, `codex/picture-line-fit` (PR #587), `codex/join-picture-evidence` (PR #610), `pic-d11-motion`.
- The library catalogue (`owner-library-catalog`, `library-catalog-run-full`, `-trial`, `library-proof-run-dw`) belongs to the owner's own
  AI library, which films do not use now (`ZUPONA_LIBRARY_PICTURES` off). Ask the owner before joining it.
- Not picture work: the `dot/shorts-*`, `codex/animation-*` PRs, #704, #708, #714 (other sessions).

## Next film
St. Francis Dam, Boss 2 makes it, after #704. Script `docs/voices/v5/25-st-francis-dam-v5`; new line "What did he miss?" after
"the St. Francis Dam collapsed." Look at its plan by eye before the render is judged. This film measures today's work for the first time.

## The owner's own pictures (v3)
128 scenes, 222 pictures, 108 clips of exactly 10 s, for Johnstown and Deepwater; files are with the owner and in `commission-v3/` beside this file (the texts in the seat branch may be older). He should make only the test
batch: 1B first 2 scenes, 1A first 5, 5B first 2, then a Drive link. Then: judge the quality, seat them, PR the seating code. Down 12's
extra Deepwater scenes come after that.

## Rules on thumbnail, title, hook, story, picture, animation, sound
`docs/research/YOUTUBE-RULES.md` is in main (#720): the owner asked another session for it. Section 6 pictures, 7 animation, 13 orders by area.

## How merging works here
CI green, preview opened in a browser, merge through the PR, production checked. The permission system refuses each merge command; repeat
the exact call as the LAST call of the turn and the owner can allow it. Never go around it. Join finished work into few PRs: each costs the
owner one approval.

## How to spend little (why Boss 3 was stopped)
- Do not subscribe to PR activity: every preview comment woke the boss and re-read the whole chat. Look once when there is a reason.
- Few workers, sonnet, one report each, archived when done. No new worker while one can finish the task.
- Short outputs; no whole files; no repeated checks.

## Tools (beside this file, `tools/`)
`node tools/pv.cjs <url>` opens `/` and `/studio/` in a browser (expect the "Private beta" key page, 200, errors []). `python3 tools/sheetbank.py <topic>`
makes one sheet of 48 real photographs of a stored bank. `sheet727.py` makes a sheet of 40 film shots with the words spoken under them (paths inside to adapt).
