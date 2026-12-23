// Drives the booking, callback, tag-switch and repair flows in headed Chrome and
// reports pass/fail for each check. Run after `astro build`.
import { isDeepStrictEqual } from "node:util";
import { launchPlacedChrome } from "./lib/launch-chrome.mjs";
import { requestDates } from "../src/data/requestRules.js";
import { startPreview } from "./lib/preview.mjs";

const timeout = 8000;
const deadlineMs = 90_000;
let server, browser, timer, expired;
let step = "start preview";
const results = [];
const check = (name, ok, detail = "") => { step = name; results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`); };
const withTimeouts = (page) => { page.setDefaultTimeout(timeout); page.setDefaultNavigationTimeout(timeout); return page; };
const openTiming = "I'll text / call you back within 1 hour during working hours";
const closedTiming = "It's outside my working hours. I'll call you back within 24 hours.";

async function run() {
  const preview = await startPreview();
  if (expired) { preview.stop(); return; }
  server = preview;
  const { base } = server;
  step = "launch Chrome";
  const chrome = await launchPlacedChrome({ place: "offscreen", purpose: "flow checks", timeout, args: ["--mute-audio"] });
  if (expired) { await chrome.close(); return; }
  browser = chrome;
  const ctx = await browser.newContext({ viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
  const page = withTimeouts(await ctx.newPage());

  // Hold each mocked response until the test has exercised an in-flight duplicate.
  // Block unexpected writes too, including reversion to a native form POST.
  const endpoint = `${base}/api/requests`;
  const isRequestPost = (req) => req.method() === "POST" && req.url() === endpoint;
  const attempts = [];
  const unexpectedWrites = [];
  let gate;
  await ctx.route("**/*", async (route) => {
    const req = route.request();
    if (!isRequestPost(req)) {
      if (["GET", "HEAD"].includes(req.method()) && new URL(req.url()).pathname !== "/api/requests") return route.continue();
      unexpectedWrites.push(req.method());
      return route.abort();
    }
    attempts.push(req);
    // Only the intended request receives a response; an extra POST still counts.
    const response = gate;
    if (!response || response.used) return route.abort();
    response.used = true;
    await response.hold;
    await route.fulfill({ status: response.status, json: { ok: response.status === 200 } });
  });
  const submit = async (name, form, button, status) => {
    let release;
    const hold = new Promise((resolve) => { release = resolve; });
    gate = { hold, status, used: false };
    step = `${name}: waiting for POST /api/requests (${status})`;
    try {
      await Promise.all([page.waitForRequest(isRequestPost, { timeout }), page.click(button)]);
      check(`${name} disables submit while waiting (${status})`, await page.isDisabled(button));
      if (form === "[data-book]") check("date navigation locked while sending", await page.isDisabled("[data-prev]") && await page.isDisabled("[data-next]"));
      // A disabled button already blocks clicks. Exercise the handler guard as well.
      await page.locator(form).dispatchEvent("submit", { bubbles: true, cancelable: true });
    } finally {
      release();
    }
  };
  const checkPosts = (name, beganAt, expected) => {
    const posts = attempts.slice(beganAt);
    check(`${name} sends exactly two POSTs (initial and retry, no duplicates)`, posts.length === 2, `${posts.length} POSTs`);
    check(`${name} sends only expected JSON fields on both attempts`, posts.length === 2 && posts.every((req) => {
      try { return /^application\/json\b/i.test(req.headers()["content-type"] ?? "") && isDeepStrictEqual(req.postDataJSON(), expected); }
      catch { return false; }
    }));
    const key = posts[0]?.headers()["idempotency-key"];
    check(`${name} retry reuses the original idempotency key`, Boolean(key) && key === posts[1]?.headers()["idempotency-key"]);
  };

  // 1. Guided visit: each step validates before progressing.
  step = "select problem and arrival window";
  await page.goto(`${base}/book`);
  await page.tap("button[name=job][value=water-heaters]");
  check("price panel shows the chosen job", (await page.textContent("[data-price-job]:visible"))?.includes("Water heater") ?? false);
  await page.tap("[data-continue]");
  check("missing window focuses the first option", await page.locator("input[name=window]:focus").count() === 1);
  await page.locator(".window").first().tap();
  await page.tap("[data-continue]");
  await page.click("[data-submit]");
  check("empty contact step shows an error summary", !!(await page.textContent("[data-summary]")));
  check("focus moves to the name", await page.locator("#name:focus").count() === 1);
  const invalid = await page.$$eval("[aria-invalid=true]", (els) => els.map((e) => e.id));
  check("text fields marked aria-invalid", ["name", "street", "zip", "phone"].every((id) => invalid.includes(id)), invalid.join(","));

  // 2. Select a street with touch, then keyboard. Editing must leave manual input usable.
  step = "street suggestions";
  await page.fill("#street", "1200 Ocean View Avenue");
  await page.getByRole("option", { name: /W Ocean View Ave/ }).waitFor({ state: "visible", timeout });
  check("omitting a direction offers both streets", await page.getByRole("option", { name: /E Ocean View Ave/ }).count() === 1);
  await page.fill("#street", "1200 Colo");
  const option = page.getByRole("option", { name: /Colonial Ave, Norfolk/ });
  await option.tap();
  check("tapping a suggestion fills street and ZIP", await page.inputValue("#street") === "1200 Colonial Ave" && await page.inputValue("#zip") === "23517");
  await page.fill("#street", "1200 Colonial");
  await option.waitFor({ state: "visible", timeout });
  check("editing a suggestion clears the previous ZIP", await page.inputValue("#zip") === "");
  const index = await option.evaluate(el => [...el.parentNode.children].indexOf(el));
  for (let i = 0; i <= index; i++) await page.press("#street", "ArrowDown");
  await page.press("#street", "Enter");
  check("keyboard selection fills a covered ZIP without a message", await page.inputValue("#zip") === "23517" && await page.isHidden("#err-zip"));
  await page.fill("#zip", "90210");
  check("ZIP not listed is flagged", (await page.textContent("#err-zip"))?.includes("ZIP isn't on my list") ?? false);
  await page.fill("#zip", "23437");
  check("accepted edge ZIP clears the coverage warning", await page.isHidden("#err-zip"));
  await page.fill("#zip", "23517");
  await page.fill("#phone", "757 555 0142");
  await page.fill("#name", "Sam");

  // 3. Name and phone carry into the callback form (WCAG 3.3.7).
  await page.tap("[data-back]");
  await page.tap("[data-back]");
  check("current problem marked when editing", await page.getAttribute("button[value=water-heaters]", "aria-pressed") === "true");
  await page.tap(".visit-nav a");
  check("phone number carried into callback form live, no reload", (await page.inputValue("#cb-book-phone")) === "757 555 0142");
  check("name carried into callback form live", (await page.inputValue("#cb-book-name")) === "Sam");
  await page.fill("#cb-book-name", "");
  await page.click("#callback button[type=submit]");
  const nameError = async () => (await page.textContent("#cb-book-name-err")) || (await page.getAttribute("#cb-book-name", "aria-invalid"));
  check("callback without a name shows an error", (await nameError()) === "Enter your name.");
  await page.locator("#name").evaluate((el) => { el.value = "Sam"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  check("a name typed in the booking form clears the callback's error", (await page.inputValue("#cb-book-name")) === "Sam" && !(await nameError()));
  await page.fill("#cb-book-phone", "757 555 0199");
  check("callback edits flow back to the booking form", (await page.inputValue("#phone")) === "757 555 0199");
  const when = (await page.textContent("#callback [data-when]")) ?? "";
  check("booking callback shows one of the two timing promises", [openTiming, closedTiming].includes(when.trim()), when.trim());
  await page.reload();
  check("phone number restored after reload", (await page.inputValue("#phone")) === "757 555 0199");
  check("callback link opens the prefilled form", await page.isVisible("#callback") && (await page.inputValue("#cb-book-phone")) === "757 555 0199");

  step = "reload after choosing a later month";
  await page.goto(`${base}/book?job=drains`);
  await page.tap("[data-next]");
  await page.locator(".window").first().tap();
  await page.reload();
  check("reload never substitutes a different window", await page.locator("input[name=window]:checked").count() === 0);

  // 4. Browse the full request range, including month boundaries, and retry the last day.
  const name = "Sam", street = "1200 Colonial Ave", zip = "23517", phone = "757 555 0142", note = "Fixture makes a ticking noise";
  await page.goto(`${base}/book`);
  await page.tap("button[name=job][value=other]");
  await page.fill("#other-note", note);
  step = "browse arrival dates";
  const dates = requestDates();
  await page.locator(".window").first().tap();
  await page.tap("[data-next]");
  check("paging clears the old window", await page.locator("input[name=window]:checked").count() === 0);
  await page.tap("[data-prev]");
  check("earliest dates restored", await page.isDisabled("[data-prev]") && await page.inputValue("input[name=when-day]:checked") === dates[0]);
  const shown = [];
  for (const month of new Set(dates.map(d => d.slice(0, 7)))) {
    if (shown.length) await page.tap("[data-next]");
    shown.push(...await page.locator("input[name=when-day]").evaluateAll(inputs => inputs.map(el => el.value)));
  }
  check("calendar covers exactly six weeks", isDeepStrictEqual(dates, shown) && dates.length === 42);
  await page.locator(".day").last().tap();
  await page.locator(".window").nth(1).tap();
  const { date, start } = await page.locator("input[name=window]:checked").evaluate((input) => input.dataset);
  check("latest request date is selectable", await page.isDisabled("[data-next]") && date === dates.at(-1));
  await page.tap("[data-continue]");
  await page.fill("#name", name);
  await page.fill("#street", street);
  await page.fill("#unit", "Apt 2B");
  await page.fill("#zip", "235");
  check("partial ZIP stays quiet before submission", await page.isHidden("#err-zip"));
  await page.fill("#zip", "90210");
  check("unsupported ZIP is flagged immediately", await page.isVisible("#err-zip") && await page.getAttribute("#zip", "aria-invalid") === "true");
  await page.fill("#zip", zip);
  check("corrected ZIP clears the warning", await page.isHidden("#err-zip") && !(await page.getAttribute("#zip", "aria-invalid")));
  await page.fill("#phone", phone);
  const bookStart = attempts.length;
  check("invalid booking did not send a request", bookStart === 0);
  await submit("booking", "[data-book]", "[data-submit]", 502);
  step = "booking: waiting for failure feedback and retry";
  await page.locator("[data-send-error]").filter({ hasText: /try again/i }).waitFor({ state: "visible", timeout });
  check("failed booking stays on a URL with no personal data", page.url() === `${base}/book`);
  check("failed booking keeps its answers", (await page.inputValue("#name")) === name && (await page.inputValue("#street")) === street && (await page.inputValue("#zip")) === zip && (await page.inputValue("#phone")) === phone && (await page.inputValue("#other-note")) === note && (await page.locator("input[name=window]:checked").getAttribute("data-date")) === date);
  check("retry restores date navigation at the last page", await page.isEnabled("[data-prev]") && await page.isDisabled("[data-next]"));
  check("failed booking enables retry", await page.isEnabled("[data-submit]"));
  await submit("booking retry", "[data-book]", "[data-submit]", 200);
  step = "booking retry: waiting for confirmation";
  await page.waitForURL("**/book/confirmed**", { timeout });
  check("confirmation URL carries no personal data", page.url() === `${base}/book/confirmed`);
  checkPosts("booking", bookStart, { type: "booking", name, job: "other", note, date, start: Number(start), street, unit: "Apt 2B", zip, phone });
  await page.locator("[data-address]").waitFor({ state: "visible", timeout });
  const addr = await page.textContent("[data-address]");
  check("confirmation shows the entered address", addr?.includes("1200 Colonial Ave, Apt 2B") && addr.includes("Norfolk") || false, addr?.trim());
  check("confirmation reports Request sent", (await page.textContent("[data-status]"))?.trim() === "Request sent");
  check("real receipt never shows a sample-booking note", await page.locator("[data-sample], .demo-note").count() === 0);
  const ics = await page.locator("[data-ics]").evaluate(async (link, ms) => {
    if (!link.href.startsWith("blob:")) return "";
    return (await fetch(link.href, { signal: AbortSignal.timeout(ms) })).text();
  }, timeout, { timeout });
  check("calendar file is tentative and has a start and end time", /(?:^|\n)STATUS:TENTATIVE\r?\n/.test(ics) && /DTSTART:\d{8}T\d{6}Z/.test(ics) && /DTEND:\d{8}T\d{6}Z/.test(ics));
  step = "booking receipt reload: waiting for the empty state";
  await page.reload();
  await page.locator("[data-empty]").waitFor({ state: "visible", timeout });
  check("receipt is one-time and reload shows no personal details", await page.isHidden("[data-receipt]") && !(await page.textContent("[data-address]"))?.trim());
  check("receipt reload does not resend the booking", attempts.length === bookStart + 2);

  // Callback lives on this page, shows a failure via its live region, and
  // retries without losing the number or message (or putting them in the URL).
  const cbForm = "[data-callback]", cbButton = `${cbForm} button[type=submit]`, cbDone = `${cbForm} [data-done]`;
  const cbName = "Sam", cbPhone = "757 555 0199", what = "Please call about the utility sink";
  await page.goto(`${base}/emergency`);
  await page.fill("#cb-emergency-phone", cbPhone);
  await page.click(cbButton);
  check("callback without a name is stopped at the name", await page.locator("#cb-emergency-name[aria-invalid=true]:focus").count() === 1 && (await page.textContent("#cb-emergency-name-err")) === "Enter your name.");
  await page.fill("#cb-emergency-name", cbName);
  check("filling in the name clears its error", await page.isHidden("#cb-emergency-name-err") && await page.getAttribute("#cb-emergency-name", "aria-invalid") === null);
  await page.fill("#cb-emergency-what", what);
  const cbStart = attempts.length;
  await submit("callback", cbForm, cbButton, 502);
  step = "callback: waiting for failure feedback and retry";
  await page.locator(cbDone).filter({ hasText: /try again/i }).waitFor({ state: "visible", timeout });
  check("failed callback stays on a URL with no personal data", page.url() === `${base}/emergency`);
  check("failed callback keeps its answers", (await page.inputValue("#cb-emergency-name")) === cbName && (await page.inputValue("#cb-emergency-phone")) === cbPhone && (await page.inputValue("#cb-emergency-what")) === what);
  check("failed callback enables retry", await page.isEnabled(cbButton));
  await submit("callback retry", cbForm, cbButton, 200);
  step = "callback retry: waiting for sent status";
  await page.locator(cbDone).filter({ hasText: /^Callback request sent\.$/ }).waitFor({ state: "visible", timeout });
  check("callback confirms a successful retry without navigating or leaking personal data", page.url() === `${base}/emergency`);
  checkPosts("callback", cbStart, { type: "callback", name: cbName, phone: cbPhone, what });
  check("no request escaped the expected POST URL", unexpectedWrites.length === 0);

  // 5. Tags: off by default, ?tags=on turns them on before paint.
  await page.goto(`${base}/pricing`);
  check("tags off by default", !(await page.evaluate(() => document.documentElement.classList.contains("tags-on"))));
  await page.goto(`${base}/pricing?tags=on`);
  check("?tags=on shows tags", await page.evaluate(() => document.documentElement.classList.contains("tags-on")));
  const tagCount = await page.$$eval(".fact-tag", (els) => els.filter((e) => getComputedStyle(e).display !== "none").length);
  check("visible tags on pricing", tagCount > 5, `${tagCount} tags`);
  for (const p of ["/residential", "/"]) {
    await page.goto(`${base}${p}?tags=on`);
    const outlined = await page.$$eval(".fact[data-open]", (els) => els.filter((e) => /\$\d/.test(e.textContent)).length);
    check(`sample prices outlined on ${p}`, outlined >= 5, `${outlined} prices`);
  }
  await page.goto(`${base}/book?tags=on&job=drains`);
  const drainPrices = await page.locator("[data-fees=drains] [data-price-rows] .fact[data-open]").allTextContents();
  check("booking outlines the single flat-rate drain row", drainPrices.length === 1 && drainPrices[0].trim() === "$250 flat");
  await page.goto(`${base}/pricing?tags=on`);
  const nested = await page.$$eval("a .fact-tag, button .fact-tag", (els) => els.length);
  check("no tag labels nested in links or buttons", nested === 0, `${nested}`);
  // Any visible "Confirm" label drawn over text outside itself (closed menus and hidden text skipped).
  const covering = () => page.evaluate(() => {
    const out = [];
    const tags = [...document.querySelectorAll(".fact-tag")].filter((t) => getComputedStyle(t).display !== "none" && t.getClientRects().length);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const texts = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!n.textContent.trim() || !el || el.closest(".fact-tag, .photo-tag, .visually-hidden, [hidden], template, script, style")) continue;
      if (el.closest("details:not([open])") && !el.closest("summary")) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const rect of r.getClientRects()) if (rect.width > 1 && rect.height > 1) texts.push({ rect, el, t: n.textContent.trim().slice(0, 30) });
    }
    for (const t of tags) {
      const a = t.getBoundingClientRect();
      for (const x of texts) {
        const b = x.rect, w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w <= 2 || h <= 2 || t.contains(x.el)) continue;
        const hit = document.elementFromPoint(Math.max(a.left, b.left) + w / 2, Math.max(a.top, b.top) + h / 2);
        if (hit && t.contains(hit)) out.push(`${t.firstChild.textContent} covers "${x.t}"`);
      }
    }
    return out;
  });
  const coveredPricing = await covering();
  check("no confirm label covers text with tags on (pricing)", coveredPricing.length === 0, coveredPricing.slice(0, 3).join(" | "));
  for (const p of ["/book?job=drains", "/residential/drains", "/"]) {
    await page.goto(`${base}${p}${p.includes("?") ? "&" : "?"}tags=on`);
    const c = await covering();
    check(`no confirm label covers text with tags on (${p})`, c.length === 0, c.slice(0, 3).join(" | "));
  }

  // 5b. Misleading placeholders (the contractor licence number) appear only with tags on.
  for (const p of ["/about", "/commercial", "/"]) {
    await page.goto(`${base}${p}?tags=off`);
    const offVisible = await page.evaluate(() => document.body.innerText.includes("2705-"));
    await page.goto(`${base}${p}?tags=on`);
    const onVisible = await page.evaluate(() => document.body.innerText.includes("2705-"));
    check(`placeholder contractor licence hidden with tags off, shown with tags on (${p})`, !offVisible && onVisible);
  }
  // Sample reviews stay hidden until real ones exist: /reviews is not built (src/pages/_reviews.astro).
  check("reviews page is hidden (404)", (await page.goto(`${base}/reviews`)).status() === 404);
  check("no relative 'days ago' dates anywhere on home", !(await page.goto(`${base}/`).then(() => page.evaluate(() => /days? ago|weeks? ago/.test(document.body.innerText)))));

  // 6. Sticky bar waits on the home page, shows on inner pages.
  await page.goto(`${base}/`);
  check("sticky bar hidden while hero buttons visible", await page.evaluate(() => document.querySelector("[data-sticky]").classList.contains("is-waiting")));
  await page.evaluate(() => window.scrollTo(0, 1400));
  await page.waitForTimeout(400);
  check("sticky bar appears after scrolling", await page.evaluate(() => !document.querySelector("[data-sticky]").classList.contains("is-waiting")));
  await page.goto(`${base}/faq`);
  check("sticky bar shows from load on FAQ", await page.evaluate(() => !document.querySelector("[data-sticky]").classList.contains("is-waiting")));

  // 7. The sample repair plays by itself as a film; the picture holds until the film has ended.
  {
    const enter = async (p) => {
      await p.goto(`${base}/`);
      await p.evaluate(() => document.fonts.ready);
      await p.locator('#zoom').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
      step = 'first copper repair frames';
      await p.waitForFunction(() => document.querySelector('#zoom[data-live] canvas')?.sceneFrames >= 2);
      return p.locator('#zoom').evaluate(el => {
        const plate = el.querySelector('.plate');
        const start = scrollY + el.getBoundingClientRect().top - parseFloat(getComputedStyle(plate).top);
        scrollTo({ top: start, behavior: 'instant' });
        return { start };
      });
    };
    const d = withTimeouts(await browser.newPage({ viewport: { width: 1280, height: 860 } }));
    const { start } = await enter(d);
    step = 'copper repair film';
    const began = Date.now();
    const frames = () => d.evaluate(() => document.querySelector('#zoom canvas').sceneFrames);
    // It plays by itself, at one pace, through every caption in order.
    await d.waitForFunction(() => document.querySelectorAll('#zoom .step')[1].hasAttribute('data-current'), null, { timeout: 8000 });
    for (let i = 2; i < 4; i++) {
      await d.waitForFunction(index => document.querySelectorAll('#zoom .step')[index].hasAttribute('data-current'), i, { timeout: 8000 });
    }
    // Scrolling on mid-film moves the page but cannot bring the next band up early.
    await d.mouse.move(640, 430);
    for (let i = 0; i < 12; i++) { await d.mouse.wheel(0, 400); await d.waitForTimeout(80); }
    check('scrolling on cannot start the next band before the film ends', await d.locator('#zoom').evaluate((el, start) =>
      scrollY > start + 1000 && el.querySelector('canvas').sceneP < 1 && !el.hasAttribute('data-exiting')
      && el.nextElementSibling.nextElementSibling.getBoundingClientRect().top >= innerHeight - 30, start));
    await d.waitForFunction(() => document.querySelectorAll('#zoom .step')[4].hasAttribute('data-current'));
    await d.waitForFunction(() => document.querySelector('#zoom canvas').sceneP >= 1, null, { timeout: 8000 });
    const duration = Date.now() - began;
    check('the repair finishes in 10 seconds', Math.abs(duration - 10000) <= 500, duration + ' ms');
    check('the hold is gone once the film ends', await d.locator('#zoom').evaluate(el => el.offsetHeight) < 860 * 2
      && Math.abs(await d.evaluate(() => scrollY) - start) < 5);
    await d.waitForTimeout(6000);
    const restAt = await frames();
    await d.waitForTimeout(1000);
    check('nothing is drawn once the film has finished', await frames() === restAt);
    await d.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), start + 60);
    await d.waitForFunction(() => document.querySelector('#zoom').hasAttribute('data-exiting'), null, { timeout: 2000 });
    await d.keyboard.press('End');
    await d.waitForFunction(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 2, null, { timeout: 3000 });
    check('End moves past the repair', await d.locator('#zoom').evaluate(el => el.getBoundingClientRect().bottom < 0));

    // A failed first draw used to leave the live controls over a black canvas.
    step = 'static repair after a failed first draw';
    // Reproduce a stale overlay selector before the lazy renderer mounts.
    await d.route('**/_astro/scene.*.js', async route => {
      await d.locator('#zoom .callout').evaluate(el => el.remove());
      await route.continue();
    });
    await d.goto(`${base}/`);
    await d.locator('#zoom').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
    await d.waitForFunction(() => document.querySelector('#zoom[data-ready]:not([data-live]) canvas')?.sceneFrames === 0);
    await d.waitForFunction(() => [...document.querySelectorAll('#zoom img')].filter(img => img.naturalWidth && img.clientWidth).length === 2);
    check('draw failure shows both photos and the final caption without a pause button',
      !await d.locator('#zoom .pause').isVisible() && await d.locator('#zoom .step:last-child[data-current]').isVisible());
    await d.close();

    // Reduced motion does not stop the film (owner decision, 2026-12-22).
    const calm = withTimeouts(await browser.newPage({ viewport: { width: 375, height: 667 }, reducedMotion: 'reduce' }));
    await enter(calm);
    step = 'copper repair film with reduced motion';
    await calm.waitForFunction(() => document.querySelector('#zoom canvas').sceneP >= 1, null, { timeout: 14000 });
    check('the repair film plays with reduced motion on', await calm.locator('#zoom').evaluate(el =>
      el.hasAttribute('data-live') && el.querySelector('canvas').sceneFrames > 100));
    await calm.close();

    // Touch: phone width, real touch input through the DevTools protocol.
    const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const t = withTimeouts(await tctx.newPage());
    const cdp = await tctx.newCDPSession(t);
    const phone = await enter(t);
    const swipe = async (dist) => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 230, y: 380 + dist / 2 }] });
      for (let i = 1; i <= 8; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 230, y: 380 + dist / 2 - (i * dist) / 8 }] }); await t.waitForTimeout(16); }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await swipe(300);
    await t.waitForFunction(y => scrollY > y + 100, phone.start, { timeout: 3000 });
    check('a single phone swipe advances the page', await t.evaluate(() => scrollY) > phone.start + 100);
    await tctx.close();
  }

  await ctx.close();

  // 8. Virginia's working hours have inclusive opening times and exclusive closing times.
  //    Give the browser an unrelated timezone to catch accidental visitor-local checks.
  for (const [iso, want] of [
    ["2026-10-09T19:30:00-04:00", closedTiming],
    ["2026-10-10T14:00:00-04:00", openTiming],
    ["2026-10-12T05:00:00-04:00", closedTiming],
    ["2026-10-12T10:00:00-04:00", closedTiming],
    ["2026-10-12T11:59:00-04:00", closedTiming],
    ["2026-10-12T12:00:00-04:00", openTiming],
    ["2026-10-12T16:59:00-04:00", openTiming],
    ["2026-10-12T17:00:00-04:00", closedTiming],
  ]) {
    step = `callback timing at ${iso}`;
    const c2 = await browser.newContext({ viewport: { width: 375, height: 740 }, timezoneId: "America/Los_Angeles" });
    const p2 = withTimeouts(await c2.newPage());
    await p2.clock.setFixedTime(new Date(iso));
    await p2.goto(`${base}/emergency`);
    const msg = (await p2.textContent("[data-when]")) ?? "";
    check(`callback timing line at ${iso}`, msg.trim() === want, msg.trim());
    await c2.close();
  }
}

try {
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      expired = true;
      reject(new Error(`Overall deadline (${deadlineMs / 1000}s) exceeded at: ${step}`));
    }, deadlineMs);
  });
  await Promise.race([run(), deadline]);
} catch (err) {
  check(`flow checks stopped at: ${step}`, false, err.message);
} finally {
  clearTimeout(timer);
  try { await browser?.close(); }
  finally { server?.stop(); }
}
const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `${failed.length} of ${results.length} checks failed` : `all ${results.length} checks passed`);
process.exitCode = failed.length ? 1 : 0;
