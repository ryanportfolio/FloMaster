import { refraction } from "./refraction";

const init = () => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  type P = [number, number];
  type Box = { l: number; t: number; r: number; b: number };
  type Scene = { photo: string; photoW?: string; ray: string; rayW?: string; at: P; label: string; say: string };
  const KEY = "fm-xray-found"; // set when the find starts (or the visitor moves the lens); scripts/check-reveal.mjs reads it
  const SLOP = 6; // px of horizontal travel before a touch drag takes over
  const TAP = 10; // a touch that ends within this many px of where it started is a tap
  const GLIDE = 1800; // ms, a find
  const HOLD = 4500; // ms on each found fault before the next scene
  const AWAY = 900; // ms, the lens moving off the fault before the scene changes
  const CLEARANCE = 9 + 16; // Crosshair tick plus space to the nearest text.
  const FADE = 600; // ms, the cross-fade to the next scene (matches .xr-photo's transition)
  const deskQuery = matchMedia("(min-width: 900px)");
  let stored = false; // written once per page: a drag's first move does no storage work after that
  const remember = () => { if (stored) return; stored = true; try { sessionStorage.setItem(KEY, "1"); } catch {} };
  const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // Catmull-Rom through the points at e (0..1 over the whole path): no corners at the turns.
  const curve = (path: P[], e: number): P => {
    const n = path.length - 1;
    const k = Math.min(n - 1e-9, e * n), i = Math.floor(k), f = k - i;
    const at = (j: number): P => j < 0 ? [2 * path[0][0] - path[1][0], 2 * path[0][1] - path[1][1]]
      : j > n ? [2 * path[n][0] - path[n - 1][0], 2 * path[n][1] - path[n - 1][1]] : path[j];
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const cr = (p0: number, p1: number, p2: number, p3: number) =>
      0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f);
    return [cr(a[0], b[0], c[0], d[0]), cr(a[1], b[1], c[1], d[1])];
  };

  document.querySelectorAll<HTMLElement>("[data-xray]").forEach((root) => {
    if (root.dataset.xrayInit) return;
    root.dataset.xrayInit = "1";
    const stage = root.querySelector<HTMLElement>("[data-xray-stage]")!;
    const photo = stage.querySelector<HTMLImageElement>(".xr-photo")!;
    const photoPic = photo.parentElement?.tagName === "PICTURE" ? photo.parentElement : null;
    const avifSource = photoPic?.querySelector<HTMLSourceElement>('source[type="image/avif"]') ?? null;
    const lens = root.querySelector<HTMLElement>("[data-xray-lens]")!;
    const ring = root.querySelector<HTMLElement>("[data-xray-ring]")!;
    const mark = root.querySelector<HTMLElement>("[data-xray-mark]")!;
    const live = root.querySelector<HTMLElement>("[data-xray-live]")!;
    const notes = Array.from(root.querySelectorAll<HTMLElement>("[data-xray-note]"));
    const hero = root.closest<HTMLElement>(".hero");
    const copy = hero?.querySelector<HTMLElement>(".hero-copy") ?? null;
    const header = document.querySelector<HTMLElement>(".site-header");
    const bar = document.querySelector<HTMLElement>("[data-sticky]");
    const scenes: Scene[] = JSON.parse(root.dataset.scenes!);
    const IW = Number(root.dataset.iw), IH = Number(root.dataset.ih);
    let si = 0; // the scene shown
    let [LU, LV] = scenes[0].at;
    let note = notes[0];

    // The X-ray picture, inside the lens. Starts after the LCP hero photo finishes loading
    // so it never competes for bandwidth on slow connections.
    const makeRay = (srcset: string) => {
      const img = new Image();
      img.className = "xr-ray";
      img.alt = "";
      img.draggable = false;
      img.decoding = "async";
      img.sizes = root.dataset.raySizes!;
      img.srcset = srcset;
      return img;
    };
    let ray: HTMLImageElement | null = null;
    let useAvif = true;
    const firstAvifSet = avifSource?.srcset || photo.srcset;
    const firstWebpSet = photo.srcset;
    const photoSetOf = (i: number) => (useAvif ? scenes[i].photo || firstAvifSet : scenes[i].photoW || firstWebpSet);
    const raySetOf = (i: number) => (useAvif ? scenes[i].ray : scenes[i].rayW || scenes[i].ray);
    const shot2 = new Image();
    shot2.alt = "";
    shot2.className = "xr-photo is-out";
    shot2.draggable = false;
    shot2.decoding = "async";
    shot2.sizes = photo.sizes;
    const shots = [photo, shot2];
    let shown = 0;

    let W = 0, H = 0, R = 0, dw = 0, dh = 0, ox = 0, oy = 0;
    let u = LU, v = LV;
    let ready = false;
    let found = false;
    let touched = false;
    let anim = 0;
    let finding = false;
    let timer = 0;
    let switching = false;

    const measure = () => {
      W = stage.clientWidth;
      H = stage.clientHeight;
      const cs = getComputedStyle(stage);
      const px = parseFloat(cs.getPropertyValue("--xr-x")) / 100;
      const py = parseFloat(cs.getPropertyValue("--xr-y")) / 100;
      const s = Math.max(W / IW, H / IH);
      dw = IW * s; dh = IH * s;
      ox = (W - dw) * px; oy = (H - dh) * py;
      const desk = deskQuery.matches;
      let band = Infinity;
      if (!desk) {
        const barH = bar && getComputedStyle(bar).display !== "none" ? bar.offsetHeight : 0;
        band = innerHeight - (header ? header.offsetHeight : 0) - barH;
      }
      R = Math.round(clamp(Math.min(Math.min(W, H) * (desk ? 0.19 : 0.3), band * 0.36), desk ? 96 : 64, desk ? 160 : 110));
      if (desk) {
        const panel = note.parentElement!;
        const inset = Math.min(panel.offsetTop, H - panel.offsetTop - panel.offsetHeight);
        const nearest = Math.min(...scenes.map(({ at: [, y] }) => Math.max(y, 1 - y)));
        const roomPx = Math.floor(H * nearest - panel.offsetHeight - inset - CLEARANCE);
        R = Math.min(R, Math.max(72, roomPx));
        ox = clamp(Math.min(ox, W - R - 16 - LU * dw), W - dw, 0);
        oy = clamp(Math.min(oy, H - R - 16 - LV * dh), H - dh, 0);
      }
      if (ready) shots[shown].style.objectPosition = `${ox}px ${oy}px`;
      root.style.setProperty("--r", `${R}px`);
      if (ray) {
        ray.style.width = `${dw}px`;
        ray.style.height = `${dh}px`;
      }
      mark.style.transform = `translate3d(${ox + LU * dw}px, ${oy + LV * dh}px, 0)`;
    };
    const toPx = ([a, b]: P): P => [ox + a * dw, oy + b * dh];
    const toUV = ([x, y]: P): P => [(x - ox) / dw, (y - oy) / dh];

    const announce = () => { live.textContent = ""; requestAnimationFrame(() => { live.textContent = scenes[si].say; }); };
    type How = "visitor" | "quiet";
    const setFound = (f: boolean, how: How) => {
      if (f === found) return;
      found = f;
      root.classList.toggle("is-found", f);
      if (f && how === "visitor") announce();
    };

    const place = (how: How) => {
      if (!ready || !ray) return;
      const x = ox + u * dw, y = oy + v * dh;
      const t = `translate3d(${x - R}px, ${y - R}px, 0)`;
      lens.style.transform = t;
      ring.style.transform = t;
      ray.style.transform = `translate3d(${ox + R - x}px, ${oy + R - y}px, 0)`;
      const d = Math.hypot(x - (ox + LU * dw), y - (oy + LV * dh));
      setFound(found ? d < R * 0.6 : d < R * 0.35, how);
    };

    const setXY = (x: number, y: number) => {
      if (!dw) measure();
      if (!dw) return;
      [u, v] = toUV([clamp(x, 0, W), clamp(y, 0, H)]);
    };

    let rest: P = [LU, LV];
    let restHow: How = "quiet";
    const stopAnim = () => { cancelAnimationFrame(anim); anim = 0; finding = false; };
    const settle = () => { if (anim) { stopAnim(); [u, v] = rest; place(restHow); } };

    const glide = (pts: P[], ms: number, how: How, keep?: () => boolean, done?: () => void) => {
      stopAnim();
      const path: P[] = [[u, v], ...pts];
      rest = path[path.length - 1];
      restHow = how;
      let t0 = -1;
      const tick = (now: number) => {
        if (keep && !keep()) return;
        if (t0 < 0) t0 = now;
        const t = Math.min(1, (now - t0) / ms);
        [u, v] = curve(path, 0.5 - Math.cos(Math.PI * t) / 2);
        if (t === 1) [u, v] = rest;
        place(how);
        if (t < 1) { anim = requestAnimationFrame(tick); return; }
        anim = 0;
        finding = false;
        done?.();
      };
      anim = requestAnimationFrame(tick);
    };

    const room = () => {
      const s = stage.getBoundingClientRect();
      const desk = deskQuery.matches;
      const boxOf = (el: Element | null): Box | null => {
        if (!el) return null;
        const q = el.getBoundingClientRect();
        return q.width && q.height ? { l: q.left - s.left, t: q.top - s.top, r: q.right - s.left, b: q.bottom - s.top } : null;
      };
      const obs: Box[] = [];
      let noteBox: Box | null = null;
      if (desk) {
        for (const el of [...(copy ? Array.from(copy.children) : []), hero?.querySelector(".hero-card") ?? null]) { const b = boxOf(el); if (b) obs.push(b); }
        noteBox = boxOf(note);
      }
      const m = R + 8;
      const top = desk ? Math.max(0, (header ? header.getBoundingClientRect().bottom : 0) - s.top) : 0;
      const y0 = Math.max(m, top + m);
      const y1 = desk ? Math.min(H - m, innerHeight - s.top - 16 - R) : H - m;
      const clear = R + CLEARANCE;
      const clear2 = clear * clear;
      const [lx, ly] = toPx([LU, LV]);
      const near2 = (R * 0.6) * (R * 0.6);
      const gap2 = (x: number, y: number, o: Box) => {
        const dx = x - clamp(x, o.l, o.r), dy = y - clamp(y, o.t, o.b);
        return dx * dx + dy * dy;
      };
      return (x: number, y: number) => {
        if (x < m || x > W - m || y < y0 || y > y1) return false;
        for (let i = 0; i < obs.length; i++) if (gap2(x, y, obs[i]) < clear2) return false;
        if (noteBox) {
          const dx = x - lx, dy = y - ly;
          if (dx * dx + dy * dy <= near2 && gap2(x, y, noteBox) < clear2) return false;
        }
        return true;
      };
    };

    const startPose = (at: P = [LU, LV]): P => {
      if (!deskQuery.matches) return [W * 0.68, R + 6];
      const ok = room();
      const [lx, ly] = toPx(at);
      const minD2 = (R * 1.35) * (R * 1.35);
      let best: P | null = null, score = -Infinity, far: P | null = null, farD2 = -1;
      for (let y = 0; y <= H; y += 12) for (let x = 0; x <= W; x += 12) {
        if (!ok(x, y)) continue;
        const dx = x - lx, dy = y - ly, d2 = dx * dx + dy * dy;
        if (d2 > farD2) { farD2 = d2; far = [x, y]; }
        if (d2 >= minD2 && x - 0.5 * y > score) { score = x - 0.5 * y; best = [x, y]; }
      }
      const seed = best ?? far;
      if (seed) {
        for (let y = Math.max(0, seed[1] - 12); y <= Math.min(H, seed[1] + 12); y += 6) {
          for (let x = Math.max(0, seed[0] - 12); x <= Math.min(W, seed[0] + 12); x += 6) {
            if (!ok(x, y)) continue;
            const dx = x - lx, dy = y - ly, d2 = dx * dx + dy * dy;
            if (d2 > farD2) { farD2 = d2; far = [x, y]; }
            if (d2 >= minD2 && x - 0.5 * y > score) { score = x - 0.5 * y; best = [x, y]; }
          }
        }
      }
      return best ?? far ?? [lx, ly];
    };

    const awayPose = (at: P): P => {
      const m = R + 8;
      const ok = deskQuery.matches ? room() : (x: number, y: number) => x >= m && x <= W - m && y >= m && y <= H - m;
      const [lx, ly] = toPx(at);
      let far: P | null = null, farD2 = -1;
      for (let y = 0; y <= H; y += 12) for (let x = 0; x <= W; x += 12) {
        if (!ok(x, y)) continue;
        const dx = x - lx, dy = y - ly, d2 = dx * dx + dy * dy;
        if (d2 > farD2) { farD2 = d2; far = [x, y]; }
      }
      return far ?? startPose(at);
    };

    const route = (): P[] => {
      const A = toPx([u, v]), L = toPx([LU, LV]);
      const dx = L[0] - A[0], dy = L[1] - A[1], len = Math.hypot(dx, dy);
      const line = (f: number, off: number): P => [A[0] + dx * f - (dy / (len || 1)) * off, A[1] + dy * f + (dx / (len || 1)) * off];
      const ok = room();
      for (const amp of [0.2, -0.2, 0.12, -0.12, 0.06, -0.06, 0]) {
        const pts: P[] = [A, line(1 / 3, amp * len), line(2 / 3, -amp * len), L];
        let fits = true;
        for (let i = 4; i <= 96 && fits; i++) { const [x, y] = curve(pts, i / 100); fits = ok(x, y); }
        if (fits) return pts.slice(1).map(toUV);
      }
      return [line(1 / 3, 0), line(2 / 3, 0), L].map(toUV);
    };

    const cycling = () => ready && !opening && !reduced.matches && scenes.length > 1 && !touched && !document.hidden;
    const stopCycle = () => { clearTimeout(timer); timer = 0; };
    const loaded = new Map<number, Promise<HTMLImageElement>>();
    const preload = (i: number) => {
      if (!loaded.has(i)) {
        const img = makeRay(raySetOf(i));
        const pic = new Image();
        pic.sizes = photo.sizes;
        pic.srcset = photoSetOf(i);
        loaded.set(i, Promise.all([img.decode(), pic.decode()]).then(() => img));
      }
      return loaded.get(i)!;
    };
    const useScene = (i: number, nextRay: HTMLImageElement) => {
      const center = toPx([u, v]);
      si = i;
      [LU, LV] = scenes[i].at;
      const inc = shots[1 - shown], out = shots[shown];
      const nextSet = photoSetOf(i);
      if (inc === shots[0] && avifSource?.isConnected) avifSource.srcset = nextSet;
      else inc.srcset = nextSet;
      if (inc === shots[1]) inc.classList.remove("is-out");
      else { inc.classList.remove("is-out"); out.classList.add("is-out"); }
      shown = 1 - shown;
      if (ray) lens.replaceChild(nextRay, ray);
      else lens.append(nextRay);
      ray = nextRay;
      notes.forEach((n, k) => n.classList.toggle("is-on", k === i));
      note = notes[i];
      root.classList.toggle("is-high-fault", LV < 0.5);
      stage.setAttribute("aria-label", scenes[i].label);
      measure();
      [u, v] = toUV(center);
      place("quiet");
    };
    const find = () => {
      if (touched) return;
      let frames = 0;
      glide(route(), GLIDE, "quiet", () => {
        if (++frames === 2) remember();
        return true;
      }, held);
      finding = true;
    };
    const held = () => {
      stopCycle();
      if (!cycling()) return;
      const next = (si + 1) % scenes.length;
      preload(next).catch(() => {});
      timer = window.setTimeout(async () => {
        timer = 0;
        if (!cycling()) return;
        switching = true;
        const img = await preload(next).catch(() => null);
        if (!img) { loaded.delete(next); switching = false; held(); return; }
        if (!cycling()) { switching = false; return; }
        glide([toUV(awayPose(scenes[next].at))], AWAY, "quiet", undefined, async () => {
          if (!cycling()) { switching = false; return; }
          useScene(next, img);
          await wait(FADE);
          switching = false;
          if (cycling()) find();
        });
      }, HOLD);
    };
    let resumeAfterTouch = false;
    const resume = () => {
      if (!cycling() || anim || timer || switching) return;
      if (id !== null) { resumeAfterTouch = true; return; }
      if (found) held(); else find();
    };

    document.addEventListener("visibilitychange", () => { if (document.hidden) stopCycle(); else resume(); });
    reduced.addEventListener("change", () => {
      if (!reduced.matches) return resume();
      stopCycle();
      if (touched) return settle();
      stopAnim();
      switching = false;
      [u, v] = [LU, LV];
      place("quiet");
    });

    let box: DOMRect | null = null;
    const xyOf = (e: PointerEvent): P => {
      const r = box ?? (box = stage.getBoundingClientRect());
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const moveTo = (e: PointerEvent) => { const [x, y] = xyOf(e); setXY(x, y); place("visitor"); };
    const claim = () => { stopCycle(); if (touched && !anim) return; touched = true; stopAnim(); remember(); };
    const key = root.querySelector<HTMLButtonElement>("[data-xray-key]")!;
    key.addEventListener("click", () => {
      claim();
      if (found) { announce(); return; }
      if (reduced.matches) { [u, v] = [LU, LV]; place("visitor"); }
      else glide([[LU, LV]], 900, "visitor");
    });

    let id: number | null = null;
    let dragging = false;
    let sx = 0, sy = 0;
    const press = (e: PointerEvent) => {
      box = stage.getBoundingClientRect();
      id = e.pointerId; sx = e.clientX; sy = e.clientY;
      dragging = true;
      e.preventDefault();
      moveTo(e);
      claim();
      try { stage.setPointerCapture(e.pointerId); } catch {}
      root.classList.add("is-dragging");
    };
    stage.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || id !== null) return;
      if (e.pointerType !== "touch") { press(e); return; }
      box = stage.getBoundingClientRect();
      id = e.pointerId; sx = e.clientX; sy = e.clientY;
      dragging = false;
    });
    stage.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id) return;
      if (!dragging) {
        const dx = Math.abs(e.clientX - sx);
        if (dx < SLOP || dx < Math.abs(e.clientY - sy)) return;
        dragging = true;
        moveTo(e);
        claim();
        root.classList.add("is-dragging");
        return;
      }
      moveTo(e);
    });
    const reset = () => { id = null; dragging = false; root.classList.remove("is-dragging"); };
    addEventListener("pagehide", () => {
      if (id !== null) { try { stage.releasePointerCapture(id); } catch {} }
      reset();
    });
    addEventListener("pageshow", (e) => { if (e.persisted) reset(); });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      if (!dragging && e.type === "pointerup" && Math.hypot(e.clientX - sx, e.clientY - sy) < TAP) { moveTo(e); claim(); }
      reset();
      if (resumeAfterTouch) { resumeAfterTouch = false; resume(); }
    };
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
    stage.addEventListener("lostpointercapture", end);
    stage.addEventListener("dragstart", (e) => e.preventDefault());
    const rebox = () => { box = id !== null ? stage.getBoundingClientRect() : null; };
    addEventListener("scroll", rebox, { passive: true });
    addEventListener("resize", rebox);

    const onGlyph = (x: number, y: number) => {
      const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
      let node: Node | null = null, off = 0;
      if (d.caretPositionFromPoint) { const cp = d.caretPositionFromPoint(x, y); if (cp) { node = cp.offsetNode; off = cp.offset; } }
      else if (document.caretRangeFromPoint) { const rg = document.caretRangeFromPoint(x, y); if (rg) { node = rg.startContainer; off = rg.startOffset; } }
      if (!node || node.nodeType !== Node.TEXT_NODE) return false;
      const len = (node as Text).length;
      const rg = document.createRange();
      for (const o of [off - 1, off]) {
        if (o < 0 || o >= len) continue;
        rg.setStart(node, o); rg.setEnd(node, o + 1);
        for (const r of Array.from(rg.getClientRects())) if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2) return true;
      }
      return false;
    };
    if (hero && copy) hero.addEventListener("pointerdown", (e) => {
      if (!deskQuery.matches || e.button !== 0 || e.pointerType === "touch" || id !== null) return;
      const t = e.target as Element;
      if (!copy.contains(t) || t.closest("a, button, input, select, textarea, label, img, [tabindex], [data-open]")) return;
      const s = stage.getBoundingClientRect();
      if (e.clientX < s.left || e.clientX > s.right || e.clientY < s.top || e.clientY > s.bottom) return;
      if (onGlyph(e.clientX, e.clientY)) return;
      press(e);
    });

    new ResizeObserver(() => {
      box = null;
      if (!ready) return;
      const pw = W, ph = H;
      measure();
      if (anim && (pw !== W || ph !== H)) { settle(); stopCycle(); switching = false; if (found) held(); else find(); }
      place("quiet");
    }).observe(stage);

    let opening: Promise<void> | undefined;
    let aperture: { origin: P; width: number; height: number } | undefined;
    if (stage.classList.contains("xr-opening")) {
      try {
        if (!document.hidden && !reduced.matches && !scrollY && performance.now() < 1400) {
          measure();
          const target: P = deskQuery.matches ? [W * 0.64, H * 0.43] : [W * 0.59, H * 0.39];
          const origin = room()(...target) ? target : startPose();
          opening = refraction(stage, ...origin, R, deskQuery.matches);
          if (opening) {
            aperture = { origin, width: W, height: H };
            try { sessionStorage.setItem("fm-refraction", "1"); } catch {}
            opening.then(() => { opening = undefined; });
          }
        }
      } finally {
        stage.classList.remove("xr-opening");
      }
    }
    const begin = () => {
      if (!ray) return;
      ready = true;
      lens.append(ray);
      (photoPic ?? photo).after(shots[1]);
      measure();
      const origin = aperture && aperture.width === W && aperture.height === H && room()(...aperture.origin)
        ? aperture.origin : startPose();
      if (!touched) [u, v] = reduced.matches ? [LU, LV] : toUV(origin);
      place(touched ? "visitor" : "quiet");
      root.classList.add("is-ready");
      key.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("is-anim")));
      if (touched || reduced.matches) return;
      const settled = (window as unknown as { fmReveal?: { settled: Promise<void> } }).fmReveal?.settled;
      Promise.all([opening, Promise.race([settled, wait(2500)])]).then(resume);
    };

    // Wait for the LCP hero photo before fetching the X-ray image so the photo gets full bandwidth.
    const painted = new Promise<void>((resolve) => {
      if (photo.complete) return resolve();
      photo.addEventListener("load", () => resolve(), { once: true });
      photo.addEventListener("error", () => resolve(), { once: true });
    });
    painted.then(() => {
      // Detect whether the browser selected the AVIF <source> or fell back to WebP.
      useAvif = !avifSource || /\.avif(?:$|\?)/i.test(photo.currentSrc || photo.src);
      if (!useAvif && avifSource) avifSource.remove();
      ray = makeRay(raySetOf(0));
      return ray.decode();
    }).then(begin, () => root.classList.add("is-noray"));
  });
};

const schedule = () => setTimeout(init, 0);
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", schedule, { once: true });
} else {
  schedule();
}
