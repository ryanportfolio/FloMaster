---
name: build-flomaster-ui
description: Build or audit UI for the FloMasters plumbing site (pages, forms, booking flow, placeholder tags, trust and pricing sections). Not for backend, copy-only or art-direction work.
---

# Build or audit the FloMasters site UI

`CLAUDE.md` wins over this file. Where things live: `.claude/reference/architecture.md`. Checks: `.claude/reference/commands.md`.

An audit reports and changes nothing unless the user asks for fixes. Ask before changing the set of pages, the booking fields, the first-screen layout or the visual direction.

## Facts and tags

- Never type a business fact into a page. Read it from `src/data/facts.ts` through `Fact.astro`, or wrap a block of promises in `FactBlock.astro`. Prices come from `src/data/prices.js`.
- Inside a link or button use `<Fact plain>`: a tag label there is invalid HTML.
- An open fact that would read as a real credential, such as the contractor license number, uses `onlyWithTags`.
- Photos go through `Photo.astro`. `shot={null}` marks a real photo and removes the "replace" tag.
- Sample reviews always carry a visible "sample" label, even with tags off.
- The phone number on the site is real.
- Structured data may use confirmed facts only.

## Layout and forms

- Call and the booking link both show on the first screen at 375 x 667 and on desktop. Mark that button group `data-hero-actions`, so the phone bar waits until it scrolls away.
- The phone bar holds Call and Book only.
- The shared header has a license line; `/book` has its own header without one.
- Orange (`--signal`) is only for emergency and after-hours help, plus Call in the phone bar.
- The booking form asks for problem, time, street, optional unit, ZIP and mobile number. Fees show beside it, before the customer commits.
- A booking is a request. Never call it booked before Antonio confirms.
- No address, phone number or name in a URL.
- No city pages unless the page has jobs, reviews or details true only of that city.

## Look, copy and motion

- Every section needs one choice that could only belong to FloMasters in Hampton Roads. A section that would fit any plumber's site is not done.
- The site speaks as Antonio ("I", "me"): plain words, numbers instead of adjectives, no scare tactics, no exclamation marks. American spelling ("license"). Longer copy goes through the `writing` skill.
- The load reveal plays under reduced motion too (user's decision). A drawn scene needs a finished still picture for reduced motion, no script, no WebGL, forced colors and print. The two home repair scenes don't have one for forced colors yet.

## Reporting

Speed numbers are lab numbers from the production build. Don't claim WCAG AA from the scripts alone: check 200% zoom and wider text spacing by hand, and list the NVDA run and a real-browser autofill test for the user.
