// Moves the sea on the chart by itself: the water stands at the predicted level for this moment
// (tide.ts) and never stops moving. It fades in over flat navy, already at the present level. States
// (data-tide-state): now, off (no prediction for this date); not set while the water is being made.
import { height, rate, known } from "./tide";
import type { Chart } from "./chart";
import type { Field } from "./field";
import { makeWater, type Water } from "./water";

const HOUR = 3600e3;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
// Feet to the waterline's place: 0 at the shoreline (an ordinary high), 1 at the lowest water.
const lineOf = (ft: number) => clamp((2.2 - ft) / 3.1, 0, 1) ** 1.1;
const flowOf = (ms: number) => clamp(rate(ms) / 0.65, -1, 1);

export function initSea(root: HTMLElement, chart: Chart) {
  const ds = root.dataset, stats = ((window as unknown as { __tide: { frames: number } }).__tide = { frames: 0 });
  if (!known(Date.now())) { ds.tideState = "off"; root.classList.remove("zc-soon"); return; }
  const rm = matchMedia("(prefers-reduced-motion: reduce)");
  let water: Water | null = null, near = false, seen = false;
  let raf = 0, last = 0, drawn = 0, noted = 0;
  // The moment shown and the level drawn.
  let t = Date.now(), ft = height(t), wet = 0, wetAt = 0, ride = 0, drift = 0, clock = 40;

  function note() {
    ds.tideT = String(Math.round(t)); ds.tideFt = ft.toFixed(3);
  }
  function draw() {
    if (!water) return;
    // Sand the water left within the last two and a half hours is still damp.
    if (Math.abs(t - wetAt) > HOUR / 15) { wetAt = t; wet = 1; for (let i = 0; i <= 5; i++) wet = Math.min(wet, lineOf(height(t - i * 0.5 * HOUR))); }
    water.draw(chart.view(), { line: lineOf(ft), wet: Math.min(wet, lineOf(ft)), flow: flowOf(t), drift, ride, clock });
    stats.frames++;
  }
  function tick(ts: number) {
    raf = 0;
    const dt = clamp((ts - last) / 1000, 0, 0.1), was = ft;
    last = ts; t = Date.now(); ft = height(t);
    if (ts - noted > 5000) { noted = ts; note(); }
    // How far the lines' light has run is added up at each frame's own zoom, so a glide does not throw it about.
    const flow = flowOf(t), v = chart.view();
    clock += dt; if (v.W) drift += (flow * dt * 24 * v.cam[2]) / (3 * v.W); ride += flow * dt * 0.2 + (ft - was) * 0.5;
    // At rest things move a few px a second: 30 drawings a second show that as well as 60. While the
    // chart itself moves, it asks for the drawing in the same frame as the land.
    if (!chart.busy() && ts - drawn > 30) { drawn = ts; draw(); }
    wake();
  }
  const moving = () => !!water && seen && !document.hidden && !rm.matches;
  function wake() { if (!raf && moving()) raf = requestAnimationFrame(tick); }
  /** Out of sight, or without motion: at the present, drawn once if any of it shows. */
  function still() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0; t = Date.now(); ft = height(t); note();
    if (near && !document.hidden) draw();
  }
  /** Goes on moving from the present, after a time out of sight. */
  function go() { last = performance.now(); t = Date.now(); ft = height(t); note(); wake(); }

  // The chart moved its view. Out of sight nothing is drawn; coming back draws it again.
  chart.onPaint(() => { if (near && !document.hidden) draw(); });

  // How much of the chart shows between the sticky header and the phone's bottom bar.
  const tall = (q: string) => { const e = document.querySelector<HTMLElement>(q); return e && getComputedStyle(e).display !== "none" ? Math.round(e.offsetHeight) : 0; };
  const top = tall(".site-header"), bottom = tall("[data-sticky]");
  new IntersectionObserver((es) => {
    const e = es[es.length - 1], fits = Math.min(e.boundingClientRect.height, innerHeight - top - bottom), shown = e.intersectionRect.height, on = e.isIntersecting && shown > 0.12 * fits, was = near;
    near = e.isIntersecting;
    if (on === seen && near === was) return;
    seen = on;
    if (moving()) go(); else still();
  }, { rootMargin: `-${top}px 0px -${bottom}px 0px`, threshold: Array.from({ length: 51 }, (_, i) => i / 50) }).observe(root);
  document.addEventListener("visibilitychange", () => { if (moving()) go(); else still(); });
  rm.addEventListener("change", () => { if (moving()) go(); else still(); });
  setInterval(() => { if (!moving() && !document.hidden) still(); }, 60e3);
  note();

  // The water: measured in a worker, built in the background, faded in when its first frame is ready.
  // Whatever fails, or takes longer than six seconds, leaves the plain chart, with its waves.
  const plain = () => { water = null; still(); ds.tideState = "now"; root.classList.remove("has-tide", "zc-soon"); root.querySelector(".zc-tide")?.remove(); };
  function begin() {
    if (matchMedia("(forced-colors: active)").matches || typeof Worker === "undefined") { plain(); return; }
    let worker: Worker, late = false, away = document.hidden;
    try { worker = new Worker(ds.field!, { type: "module" }); } catch { plain(); return; }
    // A hidden tab runs its timers slowly, so time spent there does not count against the limit.
    const left = () => { away = true; }, over = () => {
      if (away) { away = document.hidden; limit = setTimeout(over, 6000); return; }
      late = true; done(); plain();
    };
    let limit = setTimeout(over, 6000);
    const done = () => { clearTimeout(limit); document.removeEventListener("visibilitychange", left); worker.terminate(); };
    document.addEventListener("visibilitychange", left);
    worker.onerror = () => { done(); plain(); };
    worker.onmessage = async (e: MessageEvent<Field>) => {
      worker.terminate();
      const canvas = document.createElement("canvas"), made = await makeWater(canvas, e.data).catch(() => null);
      if (late) { canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext(); return; }
      done();
      if (!made) { plain(); return; }
      water = made; canvas.className = "zc-tide";
      canvas.addEventListener("webglcontextlost", plain);
      root.querySelector(".zc-land")!.before(canvas);
      // One true drawing before it is shown, also when the chart is still below the screen.
      if (!moving()) still();
      draw();
      // Without this read the browser never sees the canvas at opacity 0, and shows it at once instead of fading it in.
      void getComputedStyle(canvas).opacity;
      requestAnimationFrame(() => { if (water) { root.classList.add("has-tide"); ds.tideState = "now"; } wake(); });
    };
    const lands = [...root.querySelectorAll(".zc-city")].map((p) => p.getAttribute("d")!);
    worker.postMessage({ paths: [...lands, root.querySelector(".zc-nb")!.getAttribute("d")!], neighbours: lands.length });
  }
  // One screen before the chart comes into view.
  const soon = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { soon.disconnect(); begin(); } }, { rootMargin: "100% 0px" });
  soon.observe(root);
}
