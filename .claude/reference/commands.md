# Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on http://localhost:4321 (not for measuring speed) |
| `npm run build` | Prototype build into `dist/` (tags, `noindex`) |
| `npm run build:public` | Launch build; see `deployment.md` |
| `npx astro preview --port 4321` | Serve `dist/`. One server at a time; `npx astro preview stop` stops it |

`dev` and `preview` don't run `api/`, so forms can't send locally. `check-flows.mjs` fakes the replies.

## Checks

Run after `npm run build`. Each opens Chrome offscreen and starts its own preview server, or reuses a running one that serves exactly this `dist/`. `FM_PORT=<port>` lets two checkouts run at once.

| Command | Checks |
|---|---|
| `node scripts/check-flows.mjs` | Booking and callback forms, retries, no personal data in URLs, tags, sticky bar, home copper repair film, callback hours |
| `node scripts/check-a11y.mjs` | axe WCAG A/AA on every page except the 404, phone and desktop, tags off and on |
| `node scripts/check-keyboard.mjs` | 8 pages at phone width: visible focus, nothing hidden under the header or bottom bar, target sizes |
| `node scripts/check-overflow.mjs` | No sideways scrolling at 320 and 375 px, every page except the 404 |
| `node scripts/check-reveal.mjs` | Load reveal: order, layout shift, dropped frames, no script, reduced motion, taps on Call. `CHECK_BASE=<url>` tests another served build |
| `node scripts/check-perf.mjs` | Lighthouse mobile, median of 3 runs on 4 pages, plus slowest tap or key at 4x CPU slowdown (stands in for INP) |

No build or browser needed:

| Command | Checks |
|---|---|
| `node --test scripts/requests.test.mjs` | `api/requests.js`: validation, email content, retries, rate limit. Sends nothing |
| `node scripts/check-tide.mjs` | Tide predictions against NOAA. First run needs the network; saves to `.tmp/noaa` |

## Rebuild generated files

| Command | When |
|---|---|
| `npm run logo` | Logo changes: `src/assets/logo-static.svg`, `public/favicon.svg` |
| `node scripts/build-share.mjs` | After `npm run build`, when the logo or house engraving changes: `public/share.png` |
| `node scripts/build-repair-posters.mjs` | After `npm run build`, when `src/components/repair/` changes: `public/repair/repair.webp` |
| `node scripts/build-tide-current.mjs` | Map shapes or `zipchart/field.ts` change: `src/assets/tide/current.json` |
| `py scripts/build-streets.py` | ZIP list changes: `public/streets/index.json`. Downloads Census files |

## Screenshots and photos

| Command | What it does |
|---|---|
| `MSYS_NO_PATHCONV=1 node scripts/shoot.mjs --out D:/screenshots/FloMaster/<run> [--tags on] / /pricing` | Phone and desktop screenshots |
| `node scripts/grid.mjs <out.jpg> <tileWidth> <cols> <files...>` | Contact sheet |

AI photos: make them with the `codex-image-gen` skill, keep raw output in `.tmp/img/`, put finished JPGs in `src/assets/photos/`.
