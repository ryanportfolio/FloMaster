// Drives the booking, callback, tag-switch and repair flows in headed Chrome and
// reports pass/fail for each check. Run after `astro build`.
import { launchPlacedChrome } from "./lib/launch-chrome.mjs";
import { startPreview } from "./lib/preview.mjs";

const server = await startPreview(4321);
const base = server.base;
const browser = await launchPlacedChrome({ place: "offscreen", purpose: "flow checks" });
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`); };

try {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();

  // 1. Booking: empty submit shows errors and focuses the first problem.
  await page.goto(`${base}/book`);
  await page.click("[data-submit]");
  const summary = await page.textContent("[data-summary]");
  check("empty submit shows an error summary", /5 things need fixing/.test(summary ?? ""), summary?.trim());
  const focusedName = await page.evaluate(() => (document.activeElement)?.getAttribute("name"));
  check("focus moves to the first problem (job)", focusedName === "job", `focused name=${focusedName}`);
  const invalid = await page.$$eval("[aria-invalid=true]", (els) => els.map((e) => e.id));
  check("text fields marked aria-invalid", ["street", "zip", "phone"].every((id) => invalid.includes(id)), invalid.join(","));

  // 2. Errors clear as fields are fixed; price panel shows for the chosen job.
  await page.check("input[name=job][value=water-heaters]", { force: true });
  check("price panel shows the chosen job", (await page.textContent("[data-price-job]"))?.includes("Water heater") ?? false);
  check("job error cleared after choosing", ((await page.textContent("#err-job")) ?? "") === "");
  await page.check("input[name=window] >> nth=1", { force: true });
  await page.fill("#street", "1200 Colonial Ave");
  await page.fill("#zip", "23517");
  check("ZIP check confirms the city", (await page.textContent("[data-zip-status]"))?.includes("Norfolk") ?? false);
  await page.fill("#zip", "90210");
  check("out-of-area ZIP is flagged", (await page.textContent("[data-zip-status]"))?.includes("outside my area") ?? false);
  await page.fill("#zip", "23517");
  await page.fill("#phone", "757 555 0142");

  // 3. Phone carries into the callback form (WCAG 3.3.7).
  check("phone number carried into callback form live, no reload", (await page.inputValue("#cb-book-phone")) === "757 555 0142");
  await page.fill("#cb-book-phone", "757 555 0199");
  check("callback edits flow back to the booking form", (await page.inputValue("#phone")) === "757 555 0199");
  await page.fill("#phone", "757 555 0142");
  const when = (await page.textContent("#callback [data-when]")) ?? "";
  check("callback timing message is the callback fact in hours and empty outside them", when.trim() === "" || /call you back within/.test(when), when.trim());
  await page.reload();
  check("phone number restored after reload", (await page.inputValue("#phone")) === "757 555 0142");
  check("callback form prefilled with the same number", (await page.inputValue("#cb-book-phone")) === "757 555 0142");

  // 4. Submit goes to confirmation with details, none in the URL.
  await page.check("input[name=job][value=water-heaters]", { force: true });
  await page.check("input[name=window] >> nth=1", { force: true });
  await page.fill("#street", "1200 Colonial Ave");
  await page.fill("#zip", "23517");
  await Promise.all([page.waitForURL("**/book/confirmed**"), page.click("[data-submit]")]);
  const url = page.url();
  check("confirmation URL carries no personal data", !/757|Colonial|23517/.test(decodeURIComponent(url)), url);
  const addr = await page.textContent("[data-address]");
  check("confirmation shows the entered address", addr?.includes("1200 Colonial Ave") && addr.includes("Norfolk") || false, addr?.trim());
  check("sample-booking note hidden for a real booking", await page.isHidden("[data-sample]"));
  const ics = await page.evaluate(async () => (await fetch(document.querySelector("[data-ics]").href)).text());
  check("calendar file has a start and end time", /DTSTART:\d{8}T\d{6}Z/.test(ics) && /DTEND:\d{8}T\d{6}Z/.test(ics), (ics.match(/DTSTART:\S+/) ?? [""])[0]);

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
  check("booking price summary outlined", (await page.$$eval("[data-price-rows] .fact[data-open]", (els) => els.length)) === 3);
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
  await page.goto(`${base}/reviews?tags=off`);
  check("reviews page makes no 'I don't pick and choose' claim", !(await page.evaluate(() => document.body.innerText.includes("pick and choose"))));
  check("no relative 'days ago' dates anywhere on home", !(await page.goto(`${base}/`).then(() => page.evaluate(() => /days? ago|weeks? ago/.test(document.body.innerText)))));

  // 6. Sticky bar waits on the home page, shows on inner pages.
  await page.goto(`${base}/`);
  check("sticky bar hidden while hero buttons visible", await page.evaluate(() => document.querySelector("[data-sticky]").classList.contains("is-waiting")));
  await page.evaluate(() => window.scrollTo(0, 1400));
  await page.waitForTimeout(400);
  check("sticky bar appears after scrolling", await page.evaluate(() => !document.querySelector("[data-sticky]").classList.contains("is-waiting")));
  await page.goto(`${base}/faq`);
  check("sticky bar shows from load on FAQ", await page.evaluate(() => !document.querySelector("[data-sticky]").classList.contains("is-waiting")));

  // 7. The sample follows native scrolling. A fast wheel move must not end it permanently.
  {
    const enter = async (p) => {
      await p.goto(`${base}/`);
      await p.evaluate(() => document.fonts.ready);
      await p.locator('#zoom').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
      await p.waitForSelector('#zoom[data-live]', { timeout: 8000 });
      return p.locator('#zoom').evaluate(el => {
        const plate = el.querySelector('.plate');
        const start = scrollY + el.getBoundingClientRect().top - parseFloat(getComputedStyle(plate).top);
        scrollTo({ top: start, behavior: 'instant' });
        return { start, travel: el.offsetHeight - plate.offsetHeight };
      });
    };
    const d = await browser.newPage({ viewport: { width: 1280, height: 860 } });
    const { start, travel } = await enter(d);
    check('repair gives each step at least one screen', travel >= 860 * 5 && travel <= 860 * 6);
    await d.mouse.move(640, 430);
    await d.mouse.wheel(0, Math.round(travel));
    // Even a whole-story wheel burst must render every intervening caption.
    const burst = Date.now();
    for (let i = 1; i < 5; i++) {
      await d.waitForFunction(index => document.querySelectorAll('#zoom .step')[index].hasAttribute('data-current'), i, { timeout: 3000 });
    }
    check('a burst takes at least 3.5 seconds to reach the pressure test', Date.now() - burst >= 3500);
    check('fast scroll reaches the dry joint without locking', Math.abs(await d.evaluate(() => scrollY) - start - travel) < 5);
    await d.mouse.wheel(0, -Math.round(travel / 2));
    await d.waitForFunction(() => document.querySelectorAll('#zoom .step')[2].hasAttribute('data-current'), null, { timeout: 3000 });
    check('reverse scroll restores an intermediate repair step', await d.locator('#zoom .step').evaluateAll(steps => {
      const index = steps.findIndex(el => el.hasAttribute('data-current'));
      return index > 0 && index < steps.length - 1;
    }));
    await d.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), start + travel + 60);
    await d.waitForFunction(() => getComputedStyle(document.querySelector('#zoom .summary')).clipPath === 'none', null, { timeout: 2000 });
    check('leaving reveals the promises without skipping to Tested', !await d.locator('#zoom').evaluate(el => el.hasAttribute('data-tested')));
    await d.keyboard.press('End');
    await d.waitForFunction(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 2, null, { timeout: 3000 });
    check('End moves past the repair', await d.locator('#zoom').evaluate(el => el.getBoundingClientRect().bottom < 0));
    await d.close();

    // Touch: phone width, real touch input through the DevTools protocol.
    const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const t = await tctx.newPage();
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

  // 8. Outside working hours (Virginia time) the callback form shows no timing line (owner's call);
  //    in hours it names the callback fact.
  for (const [iso, want] of [["2026-10-09T19:30:00-04:00", ""], ["2026-10-10T14:00:00-04:00", ""], ["2026-10-12T05:00:00-04:00", ""], ["2026-10-12T10:00:00-04:00", "call you back within"]]) {
    const c2 = await browser.newContext({ viewport: { width: 375, height: 740 } });
    const p2 = await c2.newPage();
    await p2.clock.setFixedTime(new Date(iso));
    await p2.goto(`${base}/emergency`);
    const msg = (await p2.textContent("[data-when]")) ?? "";
    check(`callback timing line at ${iso}`, want ? msg.includes(want) : msg.trim() === "", msg.trim());
    await c2.close();
  }
} finally {
  await browser.close();
  server.stop();
}
const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `${failed.length} of ${results.length} checks failed` : `all ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
