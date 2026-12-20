# FloMasters Plumbing and Drains

Website prototype for FloMasters, Antonio Spence's one-person plumbing business in Hampton Roads, Virginia. It is a base design to show the owner: every fact he hasn't confirmed yet appears as an ideal-case placeholder with a "confirm this" tag, and every photo is an AI-generated stand-in to be replaced with a real one.

- Research: [docs/research.md](docs/research.md)
- Design brief: [docs/design-brief.md](docs/design-brief.md)

## Run it

```bash
npm install
npm run build
npx astro preview
```

Open http://localhost:4321. Add `?tags=on` to any page, or use "Items to confirm" in the bar at the top, to see what the owner needs to supply. `/review` lists every item as a printable checklist.

`npm run build:public` builds the site for launch. It refuses to run until every fact is confirmed and every sample review and stand-in photo is replaced.

Commands and checks: [.claude/reference/commands.md](.claude/reference/commands.md).

## Request delivery

Vercel runs `api/requests.js` for visit and callback requests. Set three server-only environment variables in the target deployment and redeploy:

- `RESEND_API_KEY`: a sending key for the verified sender.
- `RESEND_FROM`: one plain email address on that domain.
- `RESEND_TO`: one monitored inbox. Leave unset until the mailbox works. Use a separate test inbox for previews.

The function also needs Vercel’s `x-real-ip` and the existing Upstash integration (`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, or `KV_REST_API_URL` and `KV_REST_API_TOKEN`). It limits each network address to 10 attempts per 10 minutes. Without mail configuration or a working counter, valid submissions return 503. Astro preview alone does not serve the function. A success means Resend accepted the email, not that it reached the inbox or a time was reserved. Check delivery and bounces in Resend. Retries of unchanged details on the same form reuse the Resend idempotency key; a reload starts a new form.

## Mail to the domain

`api/inbound.js` passes mail sent to any address at the domain on to `RESEND_TO`, with the original sender as the reply-to. In Resend, turn on receiving for the domain, add the MX record it shows, and create a webhook for the `email.received` event pointing at `/api/inbound`. Then set two more server-only variables and redeploy:

- `RESEND_WEBHOOK_SECRET`: the webhook's signing secret (starts `whsec_`).
- `RESEND_INBOUND_KEY`: a full-access API key. A sending key cannot read received mail. When unset, `RESEND_API_KEY` is used.

Mail from the site's own sending address, and mail that fails both SPF and DKIM, is dropped. Attachments over 20 MB in total are named in the forwarded mail, not sent on. Run `node --test scripts/inbound.test.mjs`; it sends nothing.

Run `node --test scripts/requests.test.mjs` and, after building, `node scripts/check-flows.mjs`. Both simulate delivery without sending mail.
