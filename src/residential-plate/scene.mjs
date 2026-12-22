// Starts the live plate after first paint, and steps back to the still drawings when it cannot run.
import { pressPlate } from "./live.mjs";

function fallback(root) {
  // The still drawings change the height of preceding services. Keep the line being read in
  // place, including when the GPU context disappears while a tab is in the background.
  const spring = window.smoothScroll;
  const header = document.querySelector(".site-header")?.getBoundingClientRect().bottom || 0;
  const anchor =
    spring &&
    scrollY > 0 &&
    Array.from(
      document.querySelectorAll(
        "[data-service] h2, .account-note, .tariff tr, .coverage, .last-order h2, .order-lines a, .site-footer",
      ),
    ).find((el) => {
      const rect = el.getBoundingClientRect();
      return rect.bottom > header && rect.top < innerHeight;
    });
  const before = anchor ? anchor.getBoundingClientRect().top : 0;
  root.classList.remove("impressed");
  document.documentElement.classList.remove("press-ready");
  if (!anchor) return;
  // Size the document to its new content at once, so the line being read never leaves its place.
  const spacer = document.querySelector("[data-scroll-spacer]"), layer = document.querySelector("[data-scroll-layer]");
  const settle = () => {
    const y = anchor.getBoundingClientRect().top - spring.y.get() - before;
    if (Math.abs(y - scrollY) < 1) return;
    window.scrollTo({ top: y, behavior: "instant" });
    spring.scrollY.set(scrollY);
    spring.y.jump(-scrollY);
  };
  if (spacer && layer) spacer.style.height = `${layer.getBoundingClientRect().height}px`;
  dispatchEvent(new Event("resize"));
  settle();
  const native = scrollY;
  requestAnimationFrame(() => requestAnimationFrame(() => { if (scrollY === native) settle(); }));
}

export function fallbackPlate() {
  const root = document.querySelector("[data-pressure-plate]");
  document.documentElement.classList.remove("cv-a", "cv-b", "cv-c");
  if (root) fallback(root);
  else document.documentElement.classList.remove("press-ready");
}

export function startPlateScene() {
  const root = document.querySelector("[data-pressure-plate]");
  if (!root) return;
  if (!window.smoothScroll) {
    fallback(root);
    return;
  }
  pressPlate(root, window.smoothScroll, fallback).catch(() => fallback(root));
}
export function schedulePlateScene() {
  if (document.hidden || performance.getEntriesByName("first-contentful-paint").length) {
    setTimeout(startPlateScene, 0);
    return;
  }
  let started = false;
  const go = () => { if (!started) { started = true; startPlateScene(); } };
  const afterPaint = () => requestAnimationFrame(() => setTimeout(go, 0));
  if (typeof PerformanceObserver === "function") {
    let po;
    const timer = setTimeout(() => { po?.disconnect(); afterPaint(); }, 1200);
    try {
      po = new PerformanceObserver((list) => {
        if (list.getEntries().some((e) => e.name === "first-contentful-paint")) {
          clearTimeout(timer);
          po.disconnect();
          afterPaint();
        }
      });
      po.observe({ type: "paint", buffered: true });
    } catch {
      clearTimeout(timer);
      requestAnimationFrame(afterPaint);
    }
  } else {
    requestAnimationFrame(afterPaint);
  }
}
