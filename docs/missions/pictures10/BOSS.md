# Picture Boss: where it stands (24 Dec 2026, 16:00 UTC). Resume here

Session ids are not written here (public repository). Goal, targets: `PLAN.md`. Jobs and files: `TEAM.md`. Each part's state: `dN.md` on its branch.

## PR #692: MERGED as fa2183ef (15:49 UTC), live
The live account's deploy succeeded, `/api/health` 200, key page loads without errors. The red "Workers Builds" on main is the second Cloudflare
account (254c...), red on every merge for days; it is not the live site. The live version itself cannot be read (behind the key).
Next, in this order:
1. Bank build of `deepwater-horizon` from main (`bank-build.yml`), but only once the `film` job of the other session's Deepwater film 51599706635
   is done: it is still choosing pictures from that bank.
2. ONE proof film, Deepwater. Tell "বস 2" before the start. Baseline 51534959760: pictures 4.5, film 7.9. Read `Clips:` and `Last look:` in its log.

## Next PR
d6 b and c (4ab18b46, accepted: Deepwater distinct 79 -> 81 %, blind pairs 2 better 2 worse 6 same), d3 banks, then d5, d8, d2 when reported.
From d3: bank entries with `elsewhere` go only to lines that name that place; `bankFillList` at `local/voice-film.mjs:983` needs the script text (Down 6).

## Found today
- #686 is live but does nothing in a film: `guardTimeline` never got `bankLines`. Fixed in #692. So Teton run 51591905593 (started 13:10 UTC, about 4 h)
  shows the state BEFORE; it is only a baseline (best Teton: 51247132161, 8.0).
- Every bank clip was refused as "thumbnail not seen"; real colour photographs were recoloured; "1973 flood" locked Old River to the word "flood".
- The free 2B judge is weak: of 6 "sure" refusals on Old River 2 were right pictures; 3 of 9 changes were better. Hence warn only.
- Supply is the main limit (my opinion): St. Francis has 49 bank pictures for over 500 shots.
- T5 has two counts (holds in / out): Teton 62/6, Old River 53/13, Deepwater 69/7. A changed count is not a gain.

## Decisions
- Teton's 21 clips and all clips with unclear rights are borrowed (QUOTED), at most 4 a film. No burned-in TV logos.
- 2.39 bars off by default (they fill only 74 % of the frame, T17 wants 85 %); the owner was told and may ask for them back.
- `bankAi` stays unwired until Down 2 proves the label and the upload-kit disclosure (T19). d2's branch is not in #692 for that reason.

## Open work
| Down | Doing | Next |
|---|---|---|
| 1 | fresh session opened: a free local judge that agrees with the eye (`tools/eye-verdicts.json`, then 40 Teton pictures) | decide on `ZUPONA_LAST_LOOK_ACTS` |
| 2 | St. Francis replay with wider library use, 20+ hidden pairs; T19 | second topic |
| 3 | fresh session opened: St. Francis supply (49 true pictures, 500+ shots), Johnstown, Molasses. Trial banks are smaller but truer: Oroville 400 -> 87 (40 of 48 real), Vajont 0 -> 102 (48 of 48); none uploaded | I decide on the upload |
| 4 | nightly bank build repaired in code (c906a179), CI trial running | wait for the first film with its clips |
| 5 | own session again (15:50 UTC handover). c6092a87 must NOT be joined: Old River replay got worse (cards 274 -> 297, shown 105 -> 90 of 392, distinct 60 -> 35), suspect `recordRefusal` in capCandidates; explain or switch off first | time guard: prove its effect |
| 6 | archived at 222k tokens, b and c accepted, all pushed | open a fresh session when a place is free: the `elsewhere` rule above, measured on the saved Old River plan, no shot may become empty |
| 7 | Teton: 22 real shots, sharp 5 -> 12; 0 real logos in 15 flagged; stand-in pictures kept old colouring, fixed (1f476267) | mounts and handwriting, tilted swaths, casts |
| 8 | shot length 4.1-5.7 s, reasons for moves, then-and-now | keep off #691's lines in weak-joins.mjs |

## Traps
- The account runs only a limited number of sessions at once. A new session may stay PENDING: archive the finished one, then send "Please start your job".
  Never open a second session for the same job. Two parts (5 and 8) run as background agents inside the previous boss session because of this.
- Locally 11 render/graphics tests fail (browser version), on main too; CI is green.
