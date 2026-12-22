// The two valve handles, shared by the home page and the emergency page.
// A handle is dragged round its axis from any point, or pressed (click, tap, Enter, Space) to play the full turn.
// btn.valveClosed runs from 0 (open) to 1 (shut); a bubbling "valve" event follows every change.

export interface ValveButton extends HTMLButtonElement {
  valveClosed: number;
  /** Lean the handle by a few degrees without turning the valve. */
  valveLean(deg: number): void;
}

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const DEG = 180 / Math.PI;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function initValve(btn: ValveButton) {
  const wheel = btn.classList.contains("vs-valve--wheel");
  const full = wheel ? 810 : 90;
  // Over the last `near` degrees the seat pushes back: the hand travels `extra` degrees more than the handle.
  const near = wheel ? 40 : 12, extra = wheel ? 12 : 3;
  const reach = wheel ? 72 : 104; // handle size in drawing units
  const parts = [...btn.querySelectorAll<SVGElement>(".vs-move")];
  const label = btn.querySelector("[data-valve-state]")!;
  const axis = btn.querySelector("[data-axis]")!;
  let angle = 0, lean = 0, raf = 0, goal = 0;

  const show = () => { for (const p of parts) p.style.transform = `rotate(${(angle + lean).toFixed(2)}deg)`; };
  function set(a: number) {
    a = clamp(a, 0, full);
    if (full - a < 0.05) a = full;
    if (a < 0.05) a = 0;
    if (a !== angle) {
      angle = a;
      btn.valveClosed = a / full;
      const shut = a === full;
      if ((btn.getAttribute("aria-pressed") === "true") !== shut) {
        btn.setAttribute("aria-pressed", String(shut));
        label.textContent = shut ? "Off" : "Open";
      }
      btn.style.setProperty("--c", btn.valveClosed.toFixed(3));
      btn.dispatchEvent(new CustomEvent("valve", { bubbles: true }));
    }
    show();
  }

  // Hand travel to handle angle, and back.
  const seat = (h: number) => {
    const u = clamp((h - full + near) / (near + extra), 0, 1);
    return u ? full - near + (near + extra) * u - extra * u * u : h;
  };
  const hand = (a: number) => {
    const y = a - full + near, b = near + extra;
    return y <= 0 ? a : full - near + (b * (b - Math.sqrt(Math.max(0, b * b - 4 * extra * y)))) / (2 * extra);
  };

  // A small squeeze against the stop that dies away. It never swings back past the seat.
  let squeeze = 0;
  function thunk(dir: number) {
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(9);
    if (calm.matches) return;
    const t0 = performance.now(), size = dir * (wheel ? 1.5 : 1.1);
    cancelAnimationFrame(squeeze);
    const step = (t: number) => {
      const u = (t - t0) / 170;
      lean = u >= 1 ? 0 : size * (1 - Math.max(0, u)) ** 3;
      show();
      if (u < 1) squeeze = requestAnimationFrame(step);
    };
    squeeze = requestAnimationFrame(step);
  }

  // What the hand takes hold of is the handle as drawn: a lean becomes part of the turn.
  function fold() {
    cancelAnimationFrame(squeeze);
    if (!lean) return;
    const a = angle + lean;
    lean = 0;
    set(a);
  }

  // ---------- press ----------
  // Played like a hand: the wheel in three pulls with a new grip between them, the lever in one push.
  function play(to: number) {
    cancelAnimationFrame(raf);
    fold();
    goal = to;
    const from = angle, part = Math.abs(to - from) / full;
    if (calm.matches || !part) { raf = 0; return set(to); }
    const time = (wheel ? 1400 : 600) * Math.max(0.3, part), pulls = wheel ? Math.max(1, Math.round(3 * part)) : 1, k = wheel ? 0.72 : 0.94;
    const t0 = performance.now(), w = 2 * Math.PI * pulls;
    const step = (t: number) => {
      const u = calm.matches ? 1 : clamp((t - t0) / time, 0, 1);
      set(from + (to - from) * (u - (k * Math.sin(w * u)) / w));
      if (u < 1) raf = requestAnimationFrame(step);
      else { raf = 0; set(to); thunk(to ? 1 : -1); }
    };
    raf = requestAnimationFrame(step);
  }

  // ---------- drag ----------
  let cx = 0, cy = 0, size = 1, last = 0, travel = 0, dragged = false, turning = false, stopped = 0, hx = 0, hy = 0, again = 0;
  // The axis is measured once per grab, and once more if the page scrolls or changes size during a turn.
  function measure() {
    const r = axis.getBoundingClientRect();
    cx = r.left + r.width / 2; cy = r.top + r.height / 2; size = (r.width * reach) / 4;
  }
  const moved = () => { again ||= requestAnimationFrame(() => { again = 0; measure(); last = at(hx, hy); }); };
  const at = (x: number, y: number) => Math.atan2(y - cy, x - cx) * DEG;
  const inReach = (x: number, y: number, slack: number) => { const d = Math.hypot(x - cx, y - cy); return d > size * 0.24 && d < size + slack; };
  function grab(x: number, y: number) {
    halted = -1;
    fold();
    turning = dragged = true;
    last = at(x, y);
    travel = hand(angle);
    stopped = angle === full ? 1 : angle === 0 ? -1 : 0;
    btn.classList.add("is-held");
    addEventListener("scroll", moved, { passive: true });
    addEventListener("resize", moved);
  }
  function pull(x: number, y: number) {
    hx = x; hy = y;
    if (again) return;
    const now = at(x, y);
    // Too close to the axis an angle means nothing.
    if (Math.hypot(x - cx, y - cy) < size * 0.16) { last = now; return; }
    let d = now - last;
    d -= 360 * Math.round(d / 360);
    last = now;
    travel += d;
    // Past a stop the lever waits until the hand is back over it, also after a full circle. The wheel is round:
    // it takes hold again at once.
    if (wheel) travel = clamp(travel, 0, full + extra);
    else if (travel > full + extra + 360 || travel < -360) travel -= 360 * Math.sign(travel);
    set(seat(clamp(travel, 0, full + extra)));
    const end = angle === full ? 1 : angle === 0 ? -1 : 0;
    if (end && end !== stopped) thunk(end);
    stopped = end;
  }
  function drop() {
    if (!turning) return;
    turning = false;
    btn.classList.remove("is-held");
    cancelAnimationFrame(again); again = 0;
    removeEventListener("scroll", moved);
    removeEventListener("resize", moved);
  }

  // A hand laid on a handle that is turning by itself stops it. `halted` keeps where it was going.
  let halted = -1, since = 0;
  function halt() {
    since = performance.now();
    if (raf) { cancelAnimationFrame(raf); raf = 0; halted = goal; }
  }
  const quick = () => performance.now() - since < 250;

  // Mouse and pen.
  let sx = 0, sy = 0, held = -1;
  btn.addEventListener("pointerdown", (e) => {
    dragged = false;
    trail = [];
    if (e.pointerType === "touch" || e.button) return;
    measure();
    if (!inReach(e.clientX, e.clientY, 22)) return;
    held = e.pointerId; sx = e.clientX; sy = e.clientY;
    btn.setPointerCapture(held);
    halt();
  });
  btn.addEventListener("pointermove", (e) => {
    if (!mode && e.pointerType === "touch" && e.isPrimary) trail.push([e.clientX, e.clientY]);
    if (e.pointerId !== held) return;
    if (!e.buttons) return release(e);
    if (!turning) {
      // A click may slip a little.
      if (Math.hypot(e.clientX - sx, e.clientY - sy) < (quick() ? 5 : 3)) return;
      // Count from the grab point, so the point under the pointer stays under it.
      grab(sx, sy);
    }
    pull(e.clientX, e.clientY);
  });
  const release = (e: PointerEvent) => {
    if (e.pointerId !== held) return;
    held = -1;
    if (halted >= 0 && performance.now() - since > 400) { halted = -1; dragged = true; } // held still, then let go: it stays
    drop();
  };
  for (const k of ["pointerup", "pointercancel", "lostpointercapture"] as const) btn.addEventListener(k, release);

  // Touch: the first move decides between a turn and a scroll, because browsers only let that one hold the page.
  let mode = -1; // 0 undecided, 1 turning, -1 the page has it
  let trail: number[][] = []; // where the finger went before that; pointer events report it earlier than touch events
  // The finger's direction is compared with straight up or down and with the way round the rim, and the nearer one
  // wins. Beside the axis the two look alike. There only a path that bends as the rim does counts as a turn.
  function turns(x: number, y: number) {
    const rx = sx - cx, ry = sy - cy, r = Math.hypot(rx, ry), dx = x - sx, dy = y - sy, m = Math.hypot(dx, dy);
    const way = Math.sign(rx * dy - ry * dx), b = Math.asin(Math.min(1, m / 2 / r)); // a path round the rim leans in by b
    const qx = (-way * ry * Math.cos(b) - rx * Math.sin(b)) / r, qy = (way * rx * Math.cos(b) - ry * Math.sin(b)) / r;
    const offRim = Math.acos(clamp((dx * qx + dy * qy) / m, -1, 1)) * DEG, offPage = Math.atan2(Math.abs(dx), Math.abs(dy)) * DEG;
    if (!way || offRim > 63) return false;
    const spent = way > 0 ? angle === full : !angle; // it already rests on the stop that way
    if (offRim < offPage && offPage > (spent || Math.abs(rx) > 0.94 * r ? 25 : 13)) return true;
    if (offRim > 10 || spent) return false;
    // How much the path bulges away from the axis, as a share of what the rim would do.
    let want = 0, got = 0;
    for (const [px, py] of trail) {
      const u = ((px - sx) * dx + (py - sy) * dy) / m / m, e = ((m * m) / 2 / r) * u * (1 - u);
      want += e * e;
      got += (e * way * ((px - sx) * dy - (py - sy) * dx)) / m;
    }
    return want > 0.06 && got > 0.5 * want && got < 2 * want;
  }
  btn.addEventListener("touchstart", (e) => {
    if (e.touches.length > 1) { mode = -1; drop(); if (halted >= 0) play(halted); halted = -1; return; }
    const t = e.touches[0];
    dragged = false;
    measure();
    sx = t.clientX; sy = t.clientY;
    mode = inReach(sx, sy, 26) ? 0 : -1;
    if (!mode) halt();
  }, { passive: true });
  btn.addEventListener("touchmove", (e) => {
    if (mode < 0) return;
    const t = e.touches[0];
    if (!mode) {
      if (Math.hypot(t.clientX - sx, t.clientY - sy) < 6) return; // too short to have a direction
      if (!e.cancelable || !turns(t.clientX, t.clientY)) { mode = -1; if (halted >= 0) play(halted); halted = -1; return; }
      mode = 1;
      grab(sx, sy);
    }
    if (e.cancelable) e.preventDefault();
    pull(t.clientX, t.clientY);
  }, { passive: false });
  const lift = (e: TouchEvent) => {
    const t = e.changedTouches[0], far = Math.hypot(t.clientX - sx, t.clientY - sy);
    // Browsers report no move for the first few pixels. A slow nudge that short still turns the handle a little.
    if (!mode && e.type === "touchend" && far > 7 && !(quick() && far < 12) && turns(t.clientX, t.clientY)) { mode = 1; grab(sx, sy); pull(t.clientX, t.clientY); }
    if (halted >= 0 && e.type === "touchcancel") { play(halted); halted = -1; }
    if (mode === 1 || (halted >= 0 && !quick())) { if (e.cancelable) e.preventDefault(); halted = -1; drop(); }
    mode = -1;
  };
  btn.addEventListener("touchend", lift);
  btn.addEventListener("touchcancel", lift);

  btn.addEventListener("click", (e) => {
    if (turning) return; // Enter or Space while the hand has the handle
    const to = halted;
    halted = -1;
    if (dragged && e.detail) { dragged = false; return; } // the end of a drag, not a press
    play(to >= 0 || raf ? ((raf ? goal : to) ? 0 : full) : angle === full ? 0 : full);
  });

  btn.valveClosed = 0;
  btn.valveLean = (d) => { if (!turning && !raf) { lean = d; show(); } };
}

const valves = [...document.querySelectorAll<ValveButton>("[data-valve]")];
valves.forEach(initValve);

// A handle lights up as a mouse comes near it: --near runs from 0 at arm's length to 1 on the handle.
// The axes are measured on the page when the mouse enters the group and after a resize, never while it moves.
const group = valves[0]?.parentElement;
if (group && matchMedia("(hover: hover)").matches) {
  let spots: { btn: ValveButton; x: number; y: number; r: number }[] = [];
  const locate = () => {
    spots = valves.map((btn) => {
      const b = btn.querySelector("[data-axis]")!.getBoundingClientRect();
      return { btn, x: b.left + b.width / 2 + scrollX, y: b.top + b.height / 2 + scrollY, r: b.width * 18 };
    });
  };
  const light = (near: (s: (typeof spots)[number]) => number) => spots.forEach((s) => s.btn.style.setProperty("--near", near(s).toFixed(2)));
  group.addEventListener("pointerenter", locate);
  group.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse" && !e.buttons) light((s) => clamp(2 - Math.hypot(e.pageX - s.x, e.pageY - s.y) / s.r, 0, 1));
  }, { passive: true });
  group.addEventListener("pointerleave", () => light(() => 0));
  addEventListener("resize", () => { if (spots.length) requestAnimationFrame(locate); }, { passive: true });
}
