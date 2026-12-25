# Fewer distinct pictures after #702 and #703 (Deepwater film 725, run 51662354523), 25 Dec

## Cause
#703's names rule (`engine/src/named-people.mjs`), not its subject rule and not #702.
It changed 17 shots that showed strangers or Obama under other words, and the bank had only **4** pictures passing as
"quiet", one of them showing workers. Three drill-ship/tanker photos went to 6, 6 and 5 showings.
Replays of the same files: before both 0.819 distinct, #702 only 0.825, #703 only 0.789, both 0.786.
With only the names rule switched off: 0.832, so nothing else in #703 costs distinct pictures.

The refusals by eye (the 17 replaced pictures): right, except a calm sea under the dead (title says "oil spill").

Why only 4: the bank build marks every hand-picked Commons photograph `smallDocument` (`scripts/build-bank.mjs`,
`pickAssets`), also at 1920 px, and the rule refused documents. 46 of 48 "documents" in this bank are 1000 px or wider.

## Changed (names rule only)
- A full-size "document" may stand quietly (fire boats, burning rig, relief rig, Q4000).
- Order: an unused quiet picture, else the fitting picture beside stays on (9 s at most), else the least shown; never a
  sixth showing unless nothing else exists.
- "separating" tanks and "medics" no longer pass as quiet or unpeopled.

## Numbers (replays)
| Film 725 | #702 only | main (#702+#703) | with the change |
|---|---|---|---|
| distinct / shown (bench) | 233/284 (other session) | 218/278 (other session); here 220/280 | 220/280 |
| most showings of one picture | 4 | 6 | 4 |

After merging origin/main (c3fe56f0): main 220/279, most 6; this branch 220/279, most 4; returns 42 -> 41 (17 -> 16 without holds).

Johnstown 51658502740: 0.749 -> 0.749, returns 17 -> 17 (6 without holds); one changed shot.
17 changed shots on both films, sides shuffled, one judge (the author, who knows the pictures): new better 7, old 1,
no difference 9. The names pass run again finds no stranger left.

## Not done, not proven
- **The distinct count does not come back.** A stranger shown once, replaced by a quiet picture already shown, is one
  distinct picture fewer. No unused picture in the bank is known to be free of people and fitting; more are needed
  (bank), or eyes on the unused ones.
- Johnstown SC0090-1 takes "South Fork Rivanna Dam" (another dam) under a name, on main and with this change: a bank fault.
- The `smallDocument` mark itself is not fixed (needs a bank build); other passes still treat those photos as documents.
- Nothing is rendered. Under a reading of the dead a burning rig can now stand.
