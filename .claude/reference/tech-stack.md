# Tech stack

Deliberate choices; don't replace them without asking.

- Astro with static output, plain CSS and small vanilla scripts. No UI framework, no CSS framework.
- WebGL scenes are hand-written, with no 3D library.
- Forms go through Vercel functions in `api/`, Resend for email, Upstash Redis for storage. A booking is a request that Antonio confirms himself; there is no calendar or automatic texting.
