# Secrets & environment variables

Names only, never values. They are set in the Vercel project.

| Variable | Purpose | Read in |
|---|---|---|
| `RESEND_API_KEY` | Sends request emails; also keys the hash of visitor addresses in the rate limit | `api/requests.js` |
| `RESEND_FROM` | Sender: one plain address on the verified domain | `api/requests.js` |
| `RESEND_TO` | One inbox that someone reads. Leave unset until it works: a visitor sees success once Resend accepts the email, delivered or not. Use a test inbox for previews | `api/requests.js` |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limit and saved checklist answers. `KV_REST_API_URL` and `KV_REST_API_TOKEN` work too | `api/requests.js`, `api/_store.js` |
| `FLOMASTER_DEV_STORE` | `memory` keeps checklist answers in memory for local testing | `api/_store.js` |

Without the mail or Upstash settings, a valid request gets a 503.
