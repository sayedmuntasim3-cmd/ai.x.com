# Handoff to the lead session "বস 1" (24 Dec 2026, 00:35 Dhaka; 23 Dec 18:35 UTC)

Why: the owner asked for the same lead in a fresh chat, because the old chat used too many tokens. Same role, same work; only the name differs.
The old lead (session_018ZdrYYvbXGyQT4A6gdbEzZ, "বস টপ 1") has stopped and only forwards stray reports.
Read `CLAUDE.md`, this file, then the part of `BOARD.md` you need. `HANDOFF.md` is the older one; its "What the owner asked for", "Limits" and "How to" still hold.

## The owner's newest message (23 Dec, about 18:30 UTC, in his words)
"তোমার কাজ তুমি চালাইয়া যাও ... তুমি বস টপ 1, তোমাকে আমি সকল কিছুর পারমিশন দেওয়া হয়েছে, মার্চ করার পারমিশন ... সারা জীবনের জন্য দেওয়া হয়ে গেছে।
এখন তুমি দেখো যে জায়গাগুলোতে যদিও বা কোনোভাবে আটকে যায় ফিল্ম, তাহলে ওই জায়গাগুলো ঠিক করবে এবং সারা জীবনের জন্য যাতে ওই জায়গাগুলোতে কোনো ফিল্ম বানাতে
যাতে সমস্যা না হয় ... তোমার প্ল্যাটফর্মে তুমি লিডার এবং বিশ্বমানেরভাবে কাজ করো।"
So: go on without being told again; do not ask him for each merge; find every place where a film can get stuck and close it for good; use few tokens.
Earlier the same day he said through another session that his usage limit was nearly spent.
His standing merge permission is quoted in `CLAUDE.md` (23 Dec): what helps is merged, what would harm stays out. The rules there are unchanged
(PR, CI green, preview opened, production checked; delete nothing, no force-push, no money, landing look only with his yes).

## Running now (check the state before acting)
| What | Id | State at 18:31 UTC |
|---|---|---|
| Old River film, voice ...705, main 5f81ee54 | run 51360071052 | All parts drawn and joined; "Fix the failing shots" since 18:26, limit 100 min |
| Deepwater picture bank | bank run 51406435463 | Running. When done, read its titles, then give the seed a `mustSay` wall |
| Bank walls St. Francis, Johnstown | PR #648 (`claude/modest-johnson-fh6ou8`) | Preview seen; CI runs again because of this file |
| A film gets a second try | PR #649 (`claude/film-second-try`, another session) | Code read, good; CI running, preview not opened yet |

## Next, in order
1. #648 and #649: merge when green (open #649's preview first), check production at 1366 and 390 px.
2. Old River film ends: one message with the result to the new Boss (session_018ZdrYYvaXpvQSfwcXhmAUA: watches the frames, so do not do a second
   frame review) and to thumbnail design (session_018ZdrYYKJVqGx8NrcF2kDDp: compares it with Teton 51286365009). Rate it line by line against
   Teton 51247132161 (8.0 / 7.1), always both averages, and tell the owner honestly.
3. St. Francis film on main after #648: voice_id ...706, topic "St. Francis Dam failure 1928", selftest `script-25-st-francis-dam-v5`, ticket
   `selftest`, ext `wav`. Before it, test that the topic finds bank `st-francis-dam` (`topicForQuery`). Then Johnstown, Teton, Deepwater.
4. The places where a film gets stuck (his newest order). Seen so far, facts only:
   - every install, part and join had one try, one lost part cancelled the others: #649;
   - `Critic: the free brain did not answer a batch` 174 times in a few seconds: self-tests run with outside models off, and our own brain has no
     critic stage. 258 shots of 535 stayed unjudged. Whether an owner's film also meets this when the quota is spent: not checked;
   - 746 thumbnails not fetched (cdn.pixabay.com, some 429), so good candidates are never looked at;
   - the bank step "owner-library" ran over 20 minutes without an answer; bank jobs stop at 90 minutes. Workaround: `--no-owner-library`;
   - Cloudflare builds of main failed on several commits today and passed on the next one; the reason is not known (the log is in his dashboard);
   - preparation of Old River took 2 h 04 min, rendering about 1 h 20 min with 5 parts at a time.
5. Pictures are the weakest line. Old River: 57.8 % of shots show their words, 143 word cards for want of a picture, 301 repeat choices, 191 of 195
   clips are stock. After the film, 8 of its 14 "moments" were another spillway: fixed for later films in #645.
6. Final report he asked for: what is complete, what is not, which work was good, advice.

## Merged on 23 Dec
#595, #598, #608, #616 (with 13 inside), #622 to #641, #645. New ways of working from them: hand-planned drawings beside each v5 script
(`.visuals.json`, fields `never` and `most`), `picks`, `others` and `mustSay` in `engine/src/topic-banks.mjs`.

## Left open on purpose
#4, #6, #95 (no shared history, would replace the Worker entry), #612 (older facts, would bring errors back), #610, #611, #587 (useful parts are in),
#646 (draft of another session; its author says not to merge it yet). Nothing is deleted.
The owner has not answered whether 10 Old River pictures from archive.org copies of DTIC reports may be used (`HELD_PICKS`): they stay unused, and no more are fetched.

## Workers
Motion-sound (session_018ZdrYZS7JGrrFWM3SkevVB) and Any topic (session_018ZdrYXjkdrbBqjVoXbeh6B) finished and stopped; the rest as in `HANDOFF.md` and `BOARD.md`.
Give a worker your session id with its next message. Start one only for work that needs it: his tokens are short.
