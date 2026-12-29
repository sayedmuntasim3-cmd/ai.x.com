# Read this first: rules for everyone who works on this platform

**Entry point (29 Dec 2026): read `docs/ULTIMATE-MASTER.md` first.** It holds the full audit, the 13-dimension bars from research, the any-story plan and the tickable work list in 4 lanes. Take the top unticked item in your lane, finish it, tick it with evidence. / **প্রবেশপথ: আগে `docs/ULTIMATE-MASTER.md` পড়ো।**

Every person, AI agent or session (Claude, ChatGPT, Codex, Gemini, a contractor, an auditor) reads this
file **before** touching the code. `CLAUDE.md` holds the owner's dated decisions; this file holds the
working rules. If the two ever disagree, the stricter rule wins.

যে কেউ (মানুষ, Claude, ChatGPT বা অন্য যেকোনো AI) এই প্ল্যাটফর্মে কাজ বা অডিট শুরু করার আগে এই
ফাইলটা পড়বে। নিচের নিয়মগুলো মালিকের নিজের দেওয়া।

**Thumbnail, title, hook, script, edit or upload kit?** Read your part of `docs/research/YOUTUBE-RULES.md` first (25 Dec 2026).

## The rules (owner's rules, 24 Dec 2026)

1. **At most 2 working sessions at the same time. One owner per area.** Before you start, check who
   already owns the area (pictures, voice, animation, sound, ...) in `docs/missions/*/TEAM.md`,
   `docs/WORK-LOG.md` and the open PRs. If someone owns it, do not work on it in parallel.
   একসাথে সর্বোচ্চ ২টা সেশন কাজ করবে। প্রতিটা কাজের এলাকার একজনই মালিক।
2. **Check before you build. Nothing is built twice.** Search the code, the open PRs and the unmerged
   branches for the same idea first. Reuse and improve what exists. Do not add a second system for the
   same job. Delete nothing (see `CLAUDE.md`, 4 Dec 2026).
   নতুন কিছু বানানোর আগে কোড, খোলা PR আর branch-এ খুঁজে দেখো। একই জিনিস দুবার বানানো যাবে না।
3. **Prove one film fully before spreading the work.** Finish one real film end to end at the quality
   bar before starting work on many films or many areas.
   একটা ফিল্ম পুরোপুরি ঠিক করে দেখাও, তারপর কাজ ছড়াও।
4. **Work is not done until it is merged to `main`.** A branch or PR that is never merged is lost work:
   nobody can find it and the platform never gets it. Finish by merging, not by leaving a PR open.
   `main`-এ মার্জ না হলে কাজ শেষ হয়নি। মার্জ না হওয়া কাজ হারানো কাজ।
5. **Merge without waiting when it is safe.** When your change is tested together with the latest
   `main` (CI green, build passes, quick check of the live site) and nothing breaks, and it is not a
   duplicate of something already in `main` or another PR, merge it yourself. Then tell the owner what
   was merged. Do not wait for permission and do not ask for each merge.
   পরীক্ষা পাস করলে, কিছু না ভাঙলে আর ডুপ্লিকেট না হলে অনুমতির অপেক্ষা না করে মার্জ করো, তারপর মালিককে জানাও।
6. **If a merge breaks anything, fix it or revert it at once,** before you report. Never leave `main`
   broken. No force-push, no reset, no branch deletion.
   মার্জের পর কিছু ভাঙলে সাথে সাথে ঠিক করো বা revert করো, তারপর জানাও।
7. **Always report to the owner, whatever the result:** done, failed, blocked or half done. Report in
   the session the owner is in. Say what was merged (PR numbers), what was not and why.
   ফল যা-ই হোক, মালিককে জানাতেই হবে, মালিক যে সেশনেই থাকুক।
8. **Measure on a real rendered film.** Judge every change on a real film, before and after, with blind
   pairs where you can. Drop a change that makes the film worse. Judge every dimension (thumbnail, hook,
   retention, pictures, animation, effects, motion, sound, voice, sync), not one or two.
   আসল রেন্ডার করা ফিল্মে আগে-পরে মেপে দেখো। যে বদল ফিল্ম খারাপ করে, সেটা বাদ।
9. **Keep the log.** Add a short dated entry to `docs/WORK-LOG.md` for what you did, what you measured
   and what is left, so the next session does not have to re-audit.
   যা করলে, যা মাপলে আর যা বাকি, `docs/WORK-LOG.md`-এ লিখে রাখো।

## Limits that stay

- 28 Dec 2026 (owner): **one studio only**: https://ai-x-com.sayedmuntasim3.workers.dev/ . The old advanced studio page (/studio/) is closed and its tools (script check, topic radar, YouTube retention, daily report) live at `#/tools` (`src/tools.tsx`). The second Cloudflare account (254c..., ai-x-com.sayedmuntasim4.workers.dev, old landing page and branch previews) is not the platform: never connect work, links or tests to it.
- No money: no paid API, no purchase, no paid plan.
- Do not change the landing page look (colours, fonts, layout, the mode switch) without the owner's yes.
- Do not publish to YouTube or open new accounts for the owner.
- This repository is public: never commit keys, tokens, passwords, emails or personal details. Keys go in
  GitHub secrets, entered by the owner.

## Where to start

`docs/PLATFORM-A-TO-Z.md` (the whole platform), `docs/ENGINEERING_STATE.md`, `CLAUDE.md` (owner's
decisions), `docs/WORK-LOG.md` (latest work).
