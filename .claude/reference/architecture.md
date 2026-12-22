# Architecture

- Static Astro pages in `src/pages/`, shared layout `src/layouts/Base.astro`, and two Vercel functions in `api/`. `/book` uses `focused`: no shared header, footer or phone bar.
- Business facts: `src/data/facts.ts` (code, value, question, open or confirmed), shown through `src/components/Fact.astro`. Prices: `prices.js`. ZIPs: `coverage.js` (not checked against USPS). Hours and booking rules: `requestRules.js`, shared by the pages and `api/requests.js`; keep its hours in step with `hours` and `hoursRows` in `facts.ts`.
- Tags: `<html class="tags-on">`, set before paint from `?tags=on|off` or `localStorage["fm-tags"]`. Off by default, no button on the page. `PUBLIC_BUILD=1` drops them.
- Owner answers: `/review` and Antonio's checklist page (built from `src/data/owner-questions.ts`) save to Upstash through `api/answers.js`. `/review` leaves out some open facts on purpose. Opening, confirming or renaming a fact can fail the build until `api/_items.js` matches.
- Booking: `src/pages/book/index.astro` and `src/components/book/visit.ts` collect a three-step request. `api/requests.js` checks it, limits repeats (Upstash) and emails it (Resend). `/book/confirmed` reads the one-time receipt in `sessionStorage["fm-request-sent"]`. Forms share the phone number through `sessionStorage["fm-phone"]`.
- `Base.astro` loads likely next pages early. A page that reads `sessionStorage` at load must be added to its exclusion list.
- WebGL scenes: `astro.config.mjs` builds each into its own file, imported as `virtual:<name>-scene-url` and loaded after the page, near its section or when the browser is idle.
- `/reviews` is off (`src/pages/_reviews.astro`) until there are real reviews.
- Colors, type sizes and spacing: top of `src/styles/global.css`.
