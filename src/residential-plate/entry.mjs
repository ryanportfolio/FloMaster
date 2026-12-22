// Combined entry for /residential: interaction helpers, spring scroll and the live plate.
// Built as one hashed module (/_astro/pressure-plate.<hash>.js) so the page stays lean. The plate
// loads the same file again as a worker, where it only cuts the lines and hands them back.
import { initPlateScroll } from "./scroll-entry.mjs";
import { fallbackPlate, schedulePlateScene } from "./scene.mjs";
import { pack } from "./pack.mjs";

if (typeof document === "undefined") {
  self.onmessage = ({ data }) => {
    const sheet = pack(data);
    self.postMessage(sheet, [sheet.data]);
  };
} else openPage();

function openPage() {
function mountAndStart() {
  if (!initPlateScroll()) {
    fallbackPlate();
    return;
  }
  if (document.prerendering) {
    document.addEventListener("prerenderingchange", schedulePlateScene, { once: true });
  } else {
    schedulePlateScene();
  }
}

// Release staggered content-visibility slices across separate macrotasks, committing each
// newly revealed slice's layout in its own turn so every post-FCP task stays under 50ms.
const cl = document.documentElement.classList;
if (cl.contains("cv-a") || cl.contains("cv-b") || cl.contains("cv-c")) {
  cl.remove("cv-a");
  void document.querySelector(".account:nth-child(3)")?.offsetHeight;
  setTimeout(() => {
    cl.remove("cv-b");
    void document.querySelector(".last-order")?.offsetHeight;
    setTimeout(() => {
      cl.remove("cv-c");
      setTimeout(mountAndStart, 0);
    }, 0);
  }, 0);
} else {
  mountAndStart();
}

// Keep review questions inside the clipped sheet, even in narrow price cells.
function fitQuestion(target) {
  const tag = target?.closest?.(".pressure-print .fact-tag");
  if (!tag) return;
  const question = tag.querySelector(".fact-q");
  if (!question) return;
  const { left } = tag.getBoundingClientRect();
  const room = document.documentElement.clientWidth - question.offsetWidth - 8;
  question.style.left = `${Math.min(0, room - left)}px`;
}
// Paper needs every still drawing, also those the reader never scrolled to.
addEventListener("beforeprint", () => {
  for (const img of document.querySelectorAll(".still img")) img.loading = "eager";
});
document.addEventListener("pointerover", (e) => fitQuestion(e.target));
window.addEventListener("resize", () => fitQuestion(document.activeElement));

// The sticky call bar sits outside the page's scroll layer. Native focus
// and the spring both need its inset, even if the artwork never starts.
let jumpAt = -Infinity,
  tabDuringJump = false,
  pending;
function reset() {
  pending?.abort();
  pending = undefined;
  jumpAt = -Infinity;
  tabDuringJump = false;
}
for (const type of ["wheel", "pointerdown", "touchstart"])
  document.addEventListener(type, reset, { capture: true, passive: true });
document.addEventListener(
  "keydown",
  ({ key }) => {
    if (["Shift", "Control", "Alt", "Meta"].includes(key)) return;
    const since = performance.now() - jumpAt;
    reset();
    if (key === "Home" || key === "End") jumpAt = performance.now();
    if (key === "Tab" && since < 800) tabDuringJump = true;
  },
  true,
);
document.addEventListener("focusin", ({ target }) => {
  fitQuestion(target);
  if (!(target instanceof Element) || !target.closest("main,footer") || !target.matches(":focus-visible")) return;
  const inset = () => {
    if (target !== document.activeElement) return;
    const bar = document.querySelector(".sticky-bar")?.getBoundingClientRect();
    const spring = target.closest("[data-scroll-layer]") && window.smoothScroll;
    const r = target.getBoundingClientRect();
    const delta = spring ? -spring.y.get() - scrollY : 0;
    const tip = target.querySelector(".fact-q")?.offsetHeight || 0;
    const foot = innerHeight - (bar?.height || 0) - tip - 10;
    const head = (document.querySelector(".site-header")?.getBoundingClientRect().bottom || 0) + 10;
    if (r.bottom + delta > foot && r.height < foot - head)
      scrollTo({ top: scrollY + r.bottom + delta - foot, behavior: "instant" });
    else if (r.top + delta < head) scrollTo({ top: scrollY + r.top + delta - head, behavior: "instant" });
  };
  if (tabDuringJump) {
    // A native Home/End animation can advance again after focus's first
    // frame (even after Chrome emits scrollend). Wait for a quiet native
    // position before making one correction; never fight a user gesture.
    tabDuringJump = false;
    const scope = (pending = new AbortController());
    let quiet;
    const settle = () => {
      clearTimeout(quiet);
      quiet = setTimeout(() => {
        scope.abort();
        inset();
      }, 80);
    };
    const expiry = setTimeout(() => scope.abort(), 1000);
    scope.signal.addEventListener("abort", () => {
      clearTimeout(quiet);
      clearTimeout(expiry);
    });
    document.addEventListener("scroll", settle, { signal: scope.signal, passive: true });
    settle();
  } else requestAnimationFrame(inset);
});
}
