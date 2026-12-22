# Deployment

- Vercel project `flomaster`, team `sardonicasts-projects`, domain flomastersva.com.
- The project is not connected to GitHub, so merging publishes nothing. Publish with the Vercel CLI (`vercel deploy --prod`) from an up-to-date `main`, only when the user asks. `vercel ls flomaster` shows what is live.
- `vercel link` writes `.vercel/`, which git does not ignore here: don't commit it.
- Email keys exist only in Production, so forms on a preview deployment can't send.
- Hidden from search engines in three places: the `X-Robots-Tag` header in `vercel.json`, `public/robots.txt`, and a meta tag in `Base.astro`.

## Before a public launch

`npm run build:public` refuses to build while a fact is unconfirmed, sample reviews or AI photos remain, or the ZIP list is unchecked. It does not cover:

- The header in `vercel.json` and `public/robots.txt`, which still block search engines.
- Vercel runs the plain build, not `build:public`, so the tags and the `/review` page would go public.
- Virginia's fee-disclosure and advertising rules, not checked yet.
- A final speed pass. The user set the 400 KB home page limit aside until then.
- A screen reader (NVDA) run and a test on a real iPhone.
