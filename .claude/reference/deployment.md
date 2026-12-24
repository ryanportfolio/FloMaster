# Deployment

- Vercel project `flomaster`, team `sardonicasts-projects`, domain flomastersva.com (`www` redirects to it). `flomaster.vercel.app` belongs to someone else.
- The project is not connected to GitHub, so merging publishes nothing. Publish with the Vercel CLI (`vercel deploy --prod`) from an up-to-date `main`, only when the user asks. `vercel ls flomaster` shows what is live.
- `vercel link` writes `.vercel/`, which git does not ignore here: don't commit it.
- `vercel.json` builds with `scripts/build-vercel.mjs`: a production deployment gets `npm run build:public`, any other gets the review build. **So `--prod` publishes a site search engines can index.**
- Email keys exist only in Production, so forms on a preview deployment can't send. The variables are in `secrets.md`.

## Search engines

Review builds are hidden in three places: the `X-Robots-Tag` header in `vercel.json` (every host except flomastersva.com, and `api/` everywhere), `public/robots.txt`, and a meta tag in `Base.astro`. The public build drops the meta tag and writes its own `robots.txt` and `sitemap.xml`. A page with `noindex` on `<Base>` (404, `/book/confirmed`, `/appointment`) stays out of search and out of the sitemap in every build.

## What the public build leaves out

- Open facts. Pages ask `show("factKey")`; anything that reads an open fact's value stops the build. `scripts/build-public.mjs` then searches `dist/` for the same values and for other wordings of them, and deletes the build if it finds one.
- AI stand-in photos (`Photo.astro` refuses them). `Drawing.astro` puts the site's own drawings there. The home page X-ray scenes are AI pictures that stay, labelled "Illustration".

To bring content back: set the fact to `"confirmed"` in `src/data/facts.ts` with its real value and source, and run `npm run build:public`. For a photo, replace the file and change the page's `isPublicBuild` condition; `shot={null}` marks a real photo, and the file name goes in `clearedPhotos` in `src/data/facts.ts` (the build refuses any other picture from `src/assets/photos`).

## Still open

- Virginia's fee-disclosure and advertising rules, not checked yet.
- The owner has not reviewed the privacy page, which describes what the code does (`src/pages/privacy.astro`).
- A final speed pass. The user set the 400 KB home page limit aside until then.
- A screen reader (NVDA) run and a test on a real iPhone.
