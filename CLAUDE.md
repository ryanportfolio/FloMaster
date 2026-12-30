# Claude Code Guidelines

## What this project is

Website for FloMasters, a one-person plumbing business in Hampton Roads, Virginia, residential and commercial. The owner, Antonio Spence, is a master plumber who does every job. The site is a prototype for him to review, live at https://flomastersva.com and hidden from search engines.

Won't compromise on:

- No invented business facts on a public site. Unconfirmed claims (licence, fees, prices, 24/7, warranty, reviews) stay tagged placeholders until the owner confirms them.
- No stock photos, no fake or filtered reviews. AI-generated images appear only as tagged stand-ins in the prototype and are replaced by real photos before any public launch. Line drawings (the booking, About and price list art) are permanent artwork, not stand-ins, and carry no tag (owner decision, 2026-12-20).
- Every fee listed. No financing offers and no Google Verified badge: he has neither.
- Emergency (phone) and planned (booking) paths split from the first screen.
- Mobile Core Web Vitals good (LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1) and WCAG 2.2 AA.

## Writing

- Chat replies and files only agents read: `caveman` style.
- Anything for another reader: the `writing` skill, normal prose. Keep facts, caveats, exact quotations, code and identifiers.
- No jargon anywhere: say what a thing does in plain words. Define an unavoidable term the first time.

## CRITICAL: Verification

A clean `npm run build`, then the checks in `.claude/reference/commands.md` that cover the change, on the production build. There is no CI for them.

- Never claim a check, or a visual result, you didn't run. Can't run it → say so plainly.
- Visual checks: headed Chrome on the real GPU through `connectSharedChrome()` (`scripts/lib/shared-browser.mjs`); a separate one through `launchPlacedChrome()` (`scripts/lib/launch-chrome.mjs`) only for the exceptions in the next rule. Never headless (WebGL falls back to the CPU), never minimized (rAF drops to 1 fps). Put this rule in every subagent prompt that does browser work.
- All sessions and subagents on the same Playwright major.minor version share one test Chrome: `connectSharedChrome()` (`scripts/lib/shared-browser.mjs`, needs `playwright` or `playwright-core` installed). Each parallel job uses its own `browser.newContext()` and ends with `browser.close()`, which leaves Chrome running for the others. Launch a separate one through `launchPlacedChrome()` only for frame-timing or performance measurements, heavy 3D, video export, special launch flags, a visible window, a persistent profile, or crash and memory tests. The `mcp__playwright-iso__*` tools are one browser per session, shared by the main session and all its subagents (`--isolated` only keeps the profile in memory): use them from the main session or one subagent at a time. Never the shared playwright plugin or the app's Browser pane, which hold one browser and deadlock a second user.
- No unit tests or type tests unless the user asks.

## Working rules

- Do what was asked: no extra refactors, features or abstractions. Reproduce a bug before fixing it.
- If a test or requirement is wrong, say so. Never hard-code to pass it.
- Scratch work goes in `.tmp/` (gitignored).
- Finished and verified → commit, push, and open or update the PR (`gh pr list --head <branch>` first). Not before, and stage only your own changes. Merge only when asked, with squash.
- Never force-push or run destructive git operations without an explicit request.
- PowerShell mangles `"` inside commit messages and PR bodies: write them to a `.tmp/` file and use `git commit -F` / `gh pr create --body-file`.

## Environment & deploy target

Hosted on Vercel, with email through Resend and a request counter in Upstash. Merging to `main` does not publish: see `.claude/reference/deployment.md`.

- flomastersva.com stays open without a password (user decision, 2026-12-22) and `noindex` until launch. Any other review deployment must be private (password or access control) and `noindex`.
- Placeholder phone numbers use the fictional 555-0100 to 555-0199 range.
- Ask before installing app-runtime dependencies. Hand database changes to the user as a script instead of running them.
- Publishing anything, changing the host, and sending real texts or emails always need the user.

## Project reference library

Read the matching file in `.claude/reference/` before work in an unfamiliar area.

| File | Covers |
|---|---|
| `architecture.md` | How pages, facts, forms and scenes fit together |
| `commands.md` | Run, build, check |
| `deployment.md` | Host, publishing, what a public launch still needs |
| `secrets.md` | Environment variable names |
| `tech-stack.md` | Deliberate choices |
| `pitfalls.md` | Traps that already cost time |

A confirmed quirk that cost a retry, a backed-out change or a user correction goes in `pitfalls.md` without asking. Amend before adding. Other reference edits go through `/recall save`. Save only what stays true: no PR numbers, branch names, task status or plans.

## Codex compatibility

Editing a skill in `.claude/skills/` updates its Codex version in `.agents/skills/` in the same change (tool names: `.agents/codex-tools.md`), then run `node .claude/scripts/sync-codex-skills.mjs --baseline <name>` and `--check`. A new skill is registered `native` or `disabled` in `.agents/skill-modes.json`. Never ship a generated adapter.
