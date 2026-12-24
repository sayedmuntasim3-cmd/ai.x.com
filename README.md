# Zupona AI Studio

> **Working on this repo? Read [`AGENTS.md`](AGENTS.md) first.** Every person and AI agent must follow it.

An AI documentary studio for YouTube: from an idea (or, soon, your own
voiceover) to a researched script, a shot-by-shot production blueprint, and
a rendered film with licensed footage.

- Live today on `main`: only the landing page for ai.zupona.com.
- The studio (engine, Cloudflare Worker, renderer) is on the working branches
  and is not deployed yet.

Start here:

- `docs/ENGINEERING_STATE.md`: what is built, verified and missing, and what comes next.
- `docs/ARCHITECTURE.md`: what runs on which device, how every failure is handled, how Bossism decides.
- `docs/BRAIN.md`: making films with your own free model, no paid API.
- `docs/VISION.md`: the owner's goals (the master list at the top).
- `docs/CONNECT.md`: connecting Cloudflare and the optional keys.

Checks: `npm ci && npm test`, `cd engine && npm run typecheck`, `npm run check`.
