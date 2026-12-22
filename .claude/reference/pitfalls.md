# Pitfalls

> Traps an agent would likely hit again. Delete an entry once the code or a script covers it.

- **Don't trust full-page phone screenshots of long pages.** Past 16,384 device px Chrome repeats the top of the page partway down, and `scripts/shoot.mjs` takes phone shots at 2x, so pages over about 8,000 CSS px are affected. Capture those at scale 1 or one screen at a time.
- **Click `tel:` links last, or in their own page, in browser scripts.** Chrome's "open this app?" prompt blocks every later navigation in that page.
- **Multiply wheel distances by the device scale factor in browser scripts.** At `deviceScaleFactor: 2`, a CDP `mouseWheel` with `deltaY: 100` scrolls 50 CSS px.
- **Check prerendering by hand in plain Chrome.** The speculation rules in `Base.astro` never activate while Playwright is attached (`PrerenderingDisabledByDevTools`), so a script can only confirm that an attempt starts.
- **Don't finish a visible phrase with a `.visually-hidden` span.** Chrome reads the two parts as separate pieces. Put `aria-hidden="true"` on the visible words and the whole spoken phrase in one hidden span, as `src/pages/faq.astro` does.
- **Don't import a heavy script right after `load`.** Lighthouse counts it in the home page's LCP, even from `requestIdleCallback`. Load it when its section is one screen away, and keep `rootMargin: '100% 0px'` in `ZoomStory.astro`: at 200% it starts during page load on desktop.
- **Don't hold the page in place with repeated `scrollTo` calls.** They fight a touch fling and the page visibly bounces, though `scrollY` looks steady. Add section height under a pinned picture instead, as `guard()` in `src/components/copper/scene.ts` does.
- **Keep the 6 x 4 px gradient tile on `.cut-letter` in `src/styles/pressure-plate.css`.** A full-size gradient clipped to large heading text stalls the first scroll by over 100 ms.
- **After removing a shared component from one page, compare computed styles on the other pages.** Astro can reorder the CSS, which flips rules of equal specificity even where the markup is unchanged.
- **Keep WebGL shaders small and build them one at a time.** Firefox stops the page while it builds a shader, even in a worker, and each inlined copy of a function adds to the stop. On the home page, queue each build through `window.fmGpuQueue`. Avoid `gl.readPixels`: it froze Firefox ESR for 10 to 60 s during a screenshot. Time shader changes on a fresh ESR profile.
- **Expect a stop of about 220 ms on the first scroll in a fresh Firefox ESR.** It happens on whichever page scrolls first, old or new. Compare with the old build in both orders before blaming a change.
- **Make scene tests assert that the scene is live (`data-live`, `sceneFrames`).** A wrong `uniform…v` call only raises a GL error, and the still picture then replaces the scene without failing the test. In `src/components/water/renderer.ts`, a two-number input needs its own `uniform2f` call.
- **Check the join between the pipe and water pictures in frames recorded during a wheel scroll.** Each canvas is drawn a few frames behind the page, so a broken join looks fine in a still.
- **Check print styles in a real PDF (`Page.printToPDF`), portrait and landscape.** An emulated print screenshot missed a drawing hidden behind the page. `position: static` does not cancel `z-index` on a grid or flex item; set `z-index: auto` too.
