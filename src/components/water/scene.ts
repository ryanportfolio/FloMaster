import { startRenderer } from "./renderer";
import { clamp01, picture, sm } from "./story";

// The copper scene shares its rising water: where the surface stands (CSS px up its picture), how far
// in it is, and one wave clock for both pictures, so their light lines up where they meet. `sceneBelow`
// tells it that this water is there to carry its light on.
type CopperCanvas = HTMLCanvasElement & { sceneP?: number; sceneWater?: { level: number; phase: number; light: number; soft: number; drawing: boolean }; scenePhase?: number; sceneBelow?: boolean };
interface Photo { box: HTMLElement; c: HTMLCanvasElement; top: number; height: number; w: number; h: number; k: number; asked: string; ready: string; near: boolean; seen: boolean; came: number; t: number; on: boolean; drawn: boolean }
const PIXELS = 2.55e6;
// In the order the visitor needs them.
const PARTS = ["deep", "light", "metal", "side", "dry", "shape", "wet", "sheen", "tube", "hole"];
// How the photos bend: the slow swell and the chop on it (CSS px) at full scroll speed, and as a
// photo comes into view; how long that lasts, and how slowly the water calms down after a scroll.
const STIRRED = [4.2, 1.1], ENTER = [7.5, 1.8], ENTER_MS = 1400, CALM_MS = 480, STILL = 0.35;

// Runs the water behind Services: under the surface, the fall, the drain. `fail` puts the still
// version back.
export async function mount(root: HTMLElement, fail: () => void) {
  const section = root.closest("section")!, canvas = root.querySelector("canvas")!, pin = root.querySelector<HTMLElement>(".water-pin")!,
    bar = root.querySelector<HTMLElement>(".water-bar")!, more = section.querySelector<HTMLElement>(".svc-more")!, title = section.querySelector<HTMLElement>("h2")!,
    zoom = document.querySelector<HTMLElement>("#zoom"), plate = document.querySelector<HTMLElement>("#zoom .plate"), copper = document.querySelector<CopperCanvas>("#zoom canvas"),
    motion = matchMedia("(prefers-reduced-motion: reduce)"), contrast = matchMedia("(forced-colors: active)");
  if (motion.matches || contrast.matches) return fail();
  // Firefox holds the whole page while it builds a program. Build them one by one, each in a moment
  // when nothing moves if there is one, and never while the pipe scene starts, its film plays or
  // its water rises.
  const free = (since: number, name: string) => {
    const now = performance.now(), r = zoom?.getBoundingClientRect(), quiet = now - touched > 180;
    if (r && r.bottom > 0 && r.top < innerHeight * 2) {
      const over = section.getBoundingClientRect().top;
      if (over < innerHeight * 0.3) return quiet || now - since > 90;
      if (!zoom!.hasAttribute("data-live")) return false;
      if (r.top < innerHeight) return (copper?.sceneP ?? 0) >= 1 && (smooth || (over >= innerHeight * 0.96 && (quiet || name === "deep")));
    }
    // Far from here a moving page can spare a moment now and then.
    return quiet || now - since > 260;
  };
  const wait = () => new Promise((ok) => setTimeout(ok, 50)), stirs = () => { touched = performance.now(); };
  let touched = performance.now(), smooth = false;
  addEventListener("scroll", stirs, { passive: true });
  // The graphics card is busy with the pipe scene while that starts: come before it or after it.
  for (const since = touched; !free(since, "deep");) {
    await wait();
    if (!section.hasAttribute("data-wet")) return removeEventListener("scroll", stirs);
  }
  const started = await startRenderer(canvas);
  removeEventListener("scroll", stirs);
  if (!started) return fail();
  const w = started.w;
  if (!section.hasAttribute("data-wet")) return w.terminate();
  // The preference may have changed while the renderer started.
  if (motion.matches || contrast.matches) {
    w.terminate();
    return fail();
  }
  smooth = started.smooth;

  let frames = 0;
  // Read-only measurement for checks: counts frames sent to the worker, not animation callbacks.
  Object.defineProperty(canvas, "sceneFrames", { get: () => frames, configurable: true });

  // A canvas over each service photo, shown only while the water bends that photo.
  const photos: Photo[] = Array.from(section.querySelectorAll<HTMLElement>(".svc-photo"), (box) => {
    const c = document.createElement("canvas");
    c.className = "svc-bend";
    c.width = c.height = 1;
    c.setAttribute("aria-hidden", "true");
    box.append(c);
    return { box, c, top: 0, height: 0, w: 1, h: 1, k: 1, asked: "", ready: "", near: false, seen: false, came: 0, t: 0, on: false, drawn: false };
  });

  const built = new Set<string>();
  let visible = false, failed = false, raf = 0, last = 0, prev = 0, period = 16.67, checkLayout = true, first = true;
  let held = false, slow = 0, fast = 0, scale = 1, busy = false, watchdog = 0, sent = 0, pending: Record<string, unknown> | null = null;
  let T = 0, energy = 0, stir = 0, t = 0, phase = 0, lastY = scrollY, fresh = true, loading = false;
  let top = 0, bottom = 0, moreBottom = 0, titleBottom = 0, stick = 0, stageW = 1, stageH = 1, inset = 0, plateH = 1, photoPixels = 0;

  function layout() {
    const y = scrollY, r = section.getBoundingClientRect();
    top = r.top + y;
    bottom = r.bottom + y;
    moreBottom = more.getBoundingClientRect().bottom + y;
    titleBottom = title.getBoundingClientRect().bottom + y;
    stick = parseFloat(getComputedStyle(pin).top) || 0;
    stageW = Math.max(1, pin.clientWidth);
    stageH = Math.max(1, pin.clientHeight);
    inset = bar.offsetHeight;
    plateH = stageH - inset;
    photoPixels = stageW * stageH > 1e6 ? 6.4e5 : 5e5;
    const boxes = photos.map((p) => p.box.getBoundingClientRect());
    // The most photo there can be on one screen decides how fine the bent pictures are.
    const most = Math.max(1, ...boxes.map((a) => boxes.reduce((sum, b) => (b.bottom > a.top && b.top < a.top + stageH ? sum + b.width * b.height : sum), 0)));
    const k = Math.min(devicePixelRatio || 1, Math.sqrt(photoPixels / most));
    photos.forEach((p, i) => {
      p.top = boxes[i].top + y;
      p.height = boxes[i].height;
      p.w = Math.max(1, Math.round(boxes[i].width * k));
      p.h = Math.max(1, Math.round(boxes[i].height * k));
      p.k = p.w / Math.max(1, boxes[i].width);
    });
    checkLayout = false;
  }
  layout();
  try {
    const list = photos.map((p) => p.c.transferControlToOffscreen());
    w.postMessage({ type: "photos", list }, list);
  } catch {
    w.terminate();
    return fail();
  }

  // Photos are fetched, decoded and handed to the graphics card one at a time, before they arrive.
  const wanted = (p: Photo) => p.box.querySelector("img")!.currentSrc + p.w + "x" + p.h;
  function loadNext() {
    if (loading || failed || !built.has("deep")) return;
    // The boxes may have changed size, or had none yet while the page held their layout back.
    if (checkLayout) layout();
    const p = photos.find((q) => {
      const img = q.box.querySelector("img");
      return q.near && !q.on && q.w > 1 && q.h > 1 && img?.complete && img.naturalWidth && q.asked !== wanted(q);
    });
    if (!p) return;
    const src = p.box.querySelector("img")!.currentSrc;
    loading = true;
    p.asked = wanted(p);
    p.ready = "";
    w.postMessage({ type: "load", i: photos.indexOf(p), src, w: p.w, h: p.h });
  }

  // One frame in flight; while the worker draws, only the newest state waits.
  function submit(msg: Record<string, unknown>) {
    if (busy) { pending = msg; return; }
    busy = true;
    clearTimeout(watchdog);
    watchdog = window.setTimeout(stop, 5000);
    w.postMessage(msg);
    frames++;
  }
  let answer: ((ok: boolean) => void) | null = null;
  w.onmessage = ({ data }) => {
    if (data?.type === "built") return answer?.(true);
    if (data?.type === "photo") {
      loading = false;
      if (data.ok) photos[data.i].ready = photos[data.i].asked;
      else photos[data.i].box.dataset.plain = "";
      return loadNext();
    }
    if (data?.type === "bent") {
      for (const i of data.list as number[]) if (photos[i].on) {
        photos[i].drawn = true;
        photos[i].c.style.visibility = "visible";
      }
      return;
    }
    if (data?.type !== "drawn") {
      if (data?.log) console.warn("Water:", data.log);
      answer?.(false);
      return stop();
    }
    clearTimeout(watchdog);
    busy = false;
    // Lower the internal resolution while frames take too long; raise it again when they are quick.
    if (data.ms > 13) { slow++; fast = 0; } else { slow = 0; fast = data.ms < 6 ? fast + 1 : 0; }
    if (slow >= 6) { scale = Math.max(0.5, scale - 0.12); slow = 0; }
    if (fast >= 300) { scale = Math.min(1, scale + 0.06); fast = 0; }
    if (!root.hasAttribute("data-live")) {
      root.setAttribute("data-live", "");
      section.setAttribute("data-under", "");
      if (copper) copper.sceneBelow = true;
    }
    if (pending) { const m = pending; pending = null; submit(m); }
  };
  w.onerror = (e) => { console.warn("Water:", e.message); answer?.(false); stop(); };

  // In a window taller than Services the white heading is still on screen when the fall is due: hold
  // the surface above it until the heading has left, then catch up while the water drains.
  function fall(place: number) {
    const from = Math.min(0.5, 1 - (moreBottom - titleBottom) / plateH);
    if (from <= -0.3 || place >= 0.62) return place;
    return place < from ? Math.min(place, -0.3) : -0.3 + (0.92 * (place - from)) / (0.62 - from);
  }
  function render(time: number) {
    if (checkLayout) layout();
    const dt = prev ? time - prev : 16.67;
    prev = time;
    if (dt > 3 && dt < 55) period = period * 0.89 + dt * 0.11;
    // Never faster than 60 fps, on a whole number of refreshes.
    const every = Math.max(1, Math.ceil((1000 / 60 - 0.35) / period));
    let moving = true;
    if (!last || time - last >= Math.max(1000 / 60 - 0.35, period * (every - 0.48))) {
      const elapsed = last ? Math.min(time - last, 60) : 16.67, y = scrollY;
      last = time;
      // Until every program is there the water has not begun to fall; then it catches up.
      const whole = built.size === PARTS.length, place = fall((y + stick + plateH - moreBottom) / plateH), goal = whole ? place : Math.min(place, -0.32);
      const speed = fresh ? 0 : Math.abs(y - lastY) / elapsed;
      lastY = y;
      // The water has weight: it follows the page with a short, soft delay.
      T = fresh || goal < -0.4 || goal > 2.4 ? goal : T + (goal - T) * (1 - Math.exp(-elapsed / 130));
      if (Math.abs(goal - T) < 0.0004) T = goal;
      const push = Math.min(1, speed / 2.2), stirring = Math.min(1, speed / 2.4);
      energy = fresh ? 0 : energy + (push - energy) * (1 - Math.exp(-elapsed / (push > energy ? 90 : 520)));
      stir = fresh ? 0 : stir + (stirring - stir) * (1 - Math.exp(-elapsed / (stirring > stir ? 140 : CALM_MS)));
      fresh = false;
      // It runs on for under five seconds after the last input, easing to a stop.
      const calm = clamp01((4600 - (time - touched)) / 1600), ease = calm * calm * (3 - 2 * calm);
      t += elapsed * 0.001 * ease;
      // One wave clock for both pictures: the copper scene keeps it while it draws.
      const rise = copper?.sceneWater;
      if (rise?.drawing) phase = rise.phase;
      else {
        phase += elapsed * 0.001 * (0.6 * ease + 2.4 * energy);
        if (copper && rise) copper.scenePhase = phase;
      }
      // While the band rises, its picture stands still on the screen like the pipe's, and the band's
      // edge uncovers it. This picture is drawn a frame or two late: moving with the band, its shafts
      // of light would break along the join. Well past that, sticky puts it in the same place.
      const hold = top - y > stick - 0.5 * plateH;
      if (hold !== held) root.toggleAttribute("data-hold", (held = hold));
      const pinTop = hold ? stick : Math.min(stick, bottom - y - stageH), cover = 0.7 * plateH, past = y + stick + plateH - top;
      // The copper picture is held still until the band has covered 0.7 of it, then leaves with the band.
      const rising = rise?.drawing && plate && rise.level > 0;
      const m: Record<string, any> = picture(T, { w: stageW, h: stageH, inset }, {
        scale: Math.min(Math.max(1.5, Math.min(devicePixelRatio || 1, 2)), Math.sqrt((PIXELS - photoPixels) / (stageW * stageH))) * scale,
        phase, swell: 6 + 12 * energy, reach: (0.4 + 0.15 * sm(-0.25, 0.1, T)) * plateH, shift: plateH - stageH, t,
        // Once the page takes the picture with it, the drain lags behind a little.
        hang: 0.22 * plateH * (1 - Math.exp(-Math.max(0, stick - pinTop) / (0.3 * plateH))),
        join: past, soft: rising ? rise.soft : 0, glow: 0.7 * plateH + 0.55 * Math.max(0, past - cover - 0.6 * plateH), light: rising ? rise.light : past < cover && rise?.drawing ? 0 : 1,
      });
      // The photos on screen that are still under the surface.
      const surface = pinTop + stageH - m.line, bent: { i: number; k: number; u: number[]; t: number }[] = [];
      let stirred = false;
      photos.forEach((p, i) => {
        const at = p.top - y, seen = at < innerHeight - 0.12 * p.height && at + p.height > stick;
        if (seen && !p.seen) p.came = time;
        p.seen = seen;
        const enter = p.came ? (1 - clamp01((time - p.came) / ENTER_MS)) ** 3 : 0;
        const under = sm(-0.1 * p.height, 0.6 * p.height, at + p.height * 0.75 - surface) * Math.min(1, p.height / 230 + 0.15);
        const swell = under * (STIRRED[0] * stir + ENTER[0] * enter), chop = under * (STIRRED[1] * stir + ENTER[1] * enter);
        p.t += elapsed * 0.001 * (0.75 + 0.9 * stir + 0.05 * i);
        const on = seen && swell > STILL && !!p.ready && p.ready === wanted(p) && !("plain" in p.box.dataset);
        if (on) {
          stirred = true;
          p.on = true;
          // Every photo is drawn at half the frame rate, by turns.
          if (!p.drawn || (sent + i) % 2) bent.push({ i, k: p.k, t: p.t, u: [swell, chop, 1.3 + i * 2.4, 0.014 * Math.min(8, swell)] });
        } else if (p.on) {
          // The bend is too small to see: the real photo takes over again.
          p.on = p.drawn = false;
          p.c.style.visibility = "";
          // Its pixels go back once it is surely off the screen.
          setTimeout(() => { if (!p.on && !failed) w.postMessage({ type: "free", i }); }, 120);
        }
      });
      sent++;
      m.photos = bent;

      m.first = first;
      first = false;
      submit(m);
      moving = ease > 0 || T !== goal || energy > 0.01 || stirred;
    }
    if (moving && visible) raf = requestAnimationFrame(draw);
  }
  function draw(time: number) {
    raf = 0;
    if (failed || !visible || document.hidden) return;
    try {
      render(time);
    } catch (error) {
      console.error("Water scene stopped", error);
      stop();
    }
  }
  function wake() {
    if (!raf && visible && !document.hidden && !failed && built.has("deep")) {
      prev = last = 0;
      raf = requestAnimationFrame(draw);
    }
  }
  function touch() {
    touched = performance.now();
    wake();
  }
  function onVisibility() {
    if (document.hidden) fresh = true;
    else touch();
  }
  function onPreference() {
    if (motion.matches || contrast.matches) stop();
  }
  function stop() {
    if (failed) return;
    failed = true;
    clearTimeout(watchdog);
    cancelAnimationFrame(raf);
    w.terminate();
    answer?.(false);
    io.disconnect();
    near.disconnect();
    ro.disconnect();
    removeEventListener("scroll", touch);
    document.removeEventListener("visibilitychange", onVisibility);
    motion.removeEventListener("change", onPreference);
    contrast.removeEventListener("change", onPreference);
    for (const p of photos) p.c.remove();
    if (copper) copper.sceneBelow = false;
    root.removeAttribute("data-live");
    root.removeAttribute("data-hold");
    section.removeAttribute("data-under");
    fail();
  }
  const io = new IntersectionObserver((entries) => {
    const now = entries[entries.length - 1].isIntersecting;
    if (now && !visible) fresh = true;
    visible = now;
    if (visible) touch();
    else { cancelAnimationFrame(raf); raf = 0; pending = null; }
  });
  io.observe(root);
  const near = new IntersectionObserver((entries) => {
    for (const e of entries) photos.find((p) => p.box === e.target)!.near = e.isIntersecting;
    loadNext();
  }, { rootMargin: "80% 0px" });
  photos.forEach((p) => {
    near.observe(p.box);
    p.box.querySelector("img")?.addEventListener("load", loadNext);
  });
  const ro = new ResizeObserver(() => { checkLayout = true; touch(); loadNext(); });
  ro.observe(pin);
  ro.observe(document.body);
  addEventListener("scroll", touch, { passive: true });
  root.addEventListener("water-stop", stop);
  document.addEventListener("visibilitychange", onVisibility);
  motion.addEventListener("change", onPreference);
  contrast.addEventListener("change", onPreference);

  const queue = window as unknown as { fmGpuQueue?: Promise<unknown> };
  for (const name of PARTS) {
    const since = performance.now();
    await wait();
    // Whatever else is building its shaders goes first; then look again whether the moment is right.
    for (let last: unknown = null; ;) {
      while (!failed && !free(since, name)) await wait();
      if (failed) return;
      if (last === queue.fmGpuQueue) break;
      await (last = queue.fmGpuQueue);
    }
    const done = new Promise<boolean>((ok) => {
      answer = ok;
      w.postMessage({ type: "build", name });
      setTimeout(ok, 15000, false);
    });
    // The others in the queue wait five seconds at most; this scene gives up after fifteen.
    queue.fmGpuQueue = Promise.race([done, new Promise((ok) => setTimeout(ok, 5000))]);
    const ok = await done;
    answer = null;
    if (failed) return;
    if (!ok) return stop();
    built.add(name);
    loadNext();
    // Draw once now, so the water is there before the section is.
    if (name === "deep" && !raf) try { render(performance.now()); } catch { stop(); }
    // Something new can be drawn, but the visitor did nothing: do not restart the clock.
    wake();
  }
}
