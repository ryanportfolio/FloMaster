// Drives the scroll-linked copper repair animation inside RepairFirst.astro:
//   0.00 - 0.25  unsealed joint, pinhole drip, gauge wavering around ~18 PSI
//   0.25 - 0.58  torch heat bloom & capillary silver-tin solder wicking around the seam
//   0.58 - 0.85  heat cools, solder holds solid, gauge settles dead steady at 60 PSI · DRY
//   0.72 - 1.00  curved leader arrow draws across into Step 3 ("Repair first") on How I price
// Caps frame updates at 60 fps and stops the loop completely once settled or offscreen.

const DIAL_STOPS: [number, number][] = [
  [0, -132],
  [20, -84],
  [40, -30],
  [60, 22],
  [80, 76],
  [100, 129],
];

function psiToDeg(psi: number): number {
  const clamped = Math.max(0, Math.min(100, psi));
  for (let i = 0; i < DIAL_STOPS.length - 1; i++) {
    const [p0, a0] = DIAL_STOPS[i];
    const [p1, a1] = DIAL_STOPS[i + 1];
    if (clamped <= p1) {
      const t = (clamped - p0) / (p1 - p0);
      return a0 + (a1 - a0) * t;
    }
  }
  return 129;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function initRepairFirst(root: HTMLElement) {
  const heat = root.querySelector<SVGEllipseElement>("[data-rf-heat]");
  const temper = root.querySelector<SVGEllipseElement>("[data-rf-temper]");
  const solder = root.querySelector<SVGPathElement>("[data-rf-solder]");
  const solderCore = root.querySelector<SVGPathElement>("[data-rf-solder-core]");
  const leak = root.querySelector<SVGGElement>("[data-rf-leak]");
  const drip = root.querySelector<SVGPathElement>("[data-rf-drip]");
  const needle = root.querySelector<SVGGElement>("[data-rf-needle]");
  const dialStatus = root.querySelector<SVGTextElement>("[data-rf-dial-status]");
  const reading = root.querySelector<HTMLElement>("[data-rf-reading]");
  const caption = root.querySelector<HTMLElement>("[data-rf-caption]");
  const live = root.querySelector<HTMLElement>("[data-rf-live]");
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-rf-btn]")];
  const proofBand = root.closest<HTMLElement>("[data-proof-band]") ?? document.querySelector<HTMLElement>("[data-proof-band]");
  const arrowPath = proofBand?.querySelector<SVGPathElement>("[data-rf-arrow]");
  const arrowHead = proofBand?.querySelector<SVGPathElement>("[data-rf-arrowhead]");

  if (!solder || !solderCore || !needle) return;

  const seamLen = solder.getTotalLength();
  solder.style.strokeDasharray = `${seamLen}`;
  solderCore.style.strokeDasharray = `${seamLen}`;

  const arrowLen = arrowPath ? arrowPath.getTotalLength() : 0;
  if (arrowPath) arrowPath.style.strokeDasharray = `${arrowLen}`;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MIN_FRAME_MS = 1000 / 60 - 0.5;

  let mode: "repair" | "replace" = "repair";
  let targetP = reduced ? 1 : 0;
  let currentP = reduced ? 1 : 0;
  let rafId = 0;
  let lastDraw = 0;
  let inView = false;
  let phase = 0;

  function setMode(next: "repair" | "replace", announce = false) {
    mode = next;
    root.dataset.mode = next;
    for (const btn of buttons) {
      btn.setAttribute("aria-pressed", btn.dataset.rfBtn === next ? "true" : "false");
    }
    if (caption) {
      caption.textContent =
        next === "repair"
          ? "Same visit. You see the written price for both."
          : "Full run needs extra pipe, couplings, and drywall access.";
    }
    if (announce && live) {
      live.textContent =
        next === "repair"
          ? "Showing single joint repair, holding 60 PSI dry."
          : "Showing full pipe run replacement requiring drywall access.";
    }
    if (proofBand) {
      proofBand.dataset.mode = next;
    }
    render(currentP, performance.now());
  }

  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      const m = btn.dataset.rfBtn === "replace" ? "replace" : "repair";
      if (m !== mode) setMode(m, true);
    });
  }

  function render(p: number, now: number) {
    // 1. Pinhole leak & gentle drip before solder closes it (0.00 -> 0.42)
    const leakAlpha = 1 - smooth(0.24, 0.44, p);
    if (leak) leak.style.opacity = `${leakAlpha.toFixed(3)}`;
    if (drip) {
      const dropT = (now * 0.0011) % 1;
      const dy = dropT * 26;
      const da = leakAlpha * (1 - dropT * dropT);
      drip.setAttribute("transform", `translate(0 ${dy.toFixed(1)})`);
      drip.style.opacity = `${da.toFixed(3)}`;
    }

    // 2. Torch heat bloom rises 0.16..0.38, fades out as joint cools 0.56..0.82
    const heatIn = smooth(0.14, 0.34, p);
    const heatOut = 1 - smooth(0.54, 0.80, p);
    const heatAmt = heatIn * heatOut;
    if (heat) heat.style.opacity = `${(heatAmt * 0.92).toFixed(3)}`;
    if (temper) {
      const temperAmt = smooth(0.32, 0.66, p) * 0.42;
      temper.style.opacity = `${temperAmt.toFixed(3)}`;
    }

    // 3. Capillary silver-tin solder wicks smoothly along seam (0.22 -> 0.58)
    const wick = smooth(0.20, 0.58, p);
    const offset = seamLen * (1 - wick);
    solder!.style.strokeDashoffset = `${offset.toFixed(1)}`;
    solderCore!.style.strokeDashoffset = `${offset.toFixed(1)}`;
    solder!.style.opacity = `${(0.22 + wick * 0.78).toFixed(3)}`;
    solderCore!.style.opacity = `${(0.12 + wick * 0.78).toFixed(3)}`;

    // 4. Dial gauge climbs from wavering ~20 PSI to rock-steady 60 PSI · DRY
    const wobble = (1 - smooth(0.55, 0.78, p)) * Math.sin(phase) * 2.2;
    const psi = 20 + smooth(0.38, 0.76, p) * 40 + (reduced ? 0 : wobble);
    needle!.setAttribute("transform", `translate(867 211) rotate(${psiToDeg(psi).toFixed(2)})`);

    const sealed = p >= 0.74;
    root.dataset.sealed = sealed ? "true" : "false";
    if (proofBand) proofBand.dataset.sealed = sealed && mode === "repair" ? "true" : "false";

    if (dialStatus) {
      if (sealed) {
        dialStatus.textContent = "DRY";
        dialStatus.setAttribute("fill", "#166534");
      } else if (p >= 0.22) {
        dialStatus.textContent = "SEALING";
        dialStatus.setAttribute("fill", "#b45309");
      } else {
        dialStatus.textContent = "LEAK";
        dialStatus.setAttribute("fill", "#c2410c");
      }
    }

    if (reading) {
      if (sealed) reading.textContent = "60 PSI · Dry";
      else if (p >= 0.22) reading.textContent = "Soldering seam…";
      else reading.textContent = "Single joint";
    }

    // 5. Curved leader arrow draws into Step 3 ("Repair first")
    const arrowP = mode === "repair" ? smooth(0.68, 0.94, p) : 0;
    if (arrowPath) {
      arrowPath.style.strokeDashoffset = `${(arrowLen * (1 - arrowP)).toFixed(1)}`;
      arrowPath.style.opacity = `${(arrowP > 0.01 ? 1 : 0).toFixed(2)}`;
    }
    if (arrowHead) {
      arrowHead.style.opacity = `${smooth(0.86, 0.98, p) * (mode === "repair" ? 1 : 0)}`;
    }
  }

  function computeScrollProgress(): number {
    if (reduced) return 1;
    const rect = root.getBoundingClientRect();
    const vh = window.innerHeight || 900;
    const start = vh * 0.9;
    const end = vh * 0.26;
    return clamp01((start - rect.top) / (start - end));
  }

  function tick(now: number) {
    rafId = 0;
    if (now - lastDraw < MIN_FRAME_MS) {
      rafId = requestAnimationFrame(tick);
      return;
    }
    lastDraw = now;
    phase += 0.09;
    targetP = computeScrollProgress();
    const diff = targetP - currentP;
    currentP = Math.abs(diff) < 0.002 ? targetP : currentP + diff * 0.14;
    render(currentP, now);

    const needsDrip = inView && !reduced && currentP < 0.44;
    const moving = Math.abs(targetP - currentP) >= 0.002;
    if (inView && (moving || needsDrip)) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function schedule() {
    if (!rafId && !reduced) rafId = requestAnimationFrame(tick);
  }

  if (reduced) {
    render(1, performance.now());
  } else {
    currentP = computeScrollProgress();
    targetP = currentP;
    render(currentP, performance.now());
    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        if (inView) schedule();
      },
      { rootMargin: "120px 0px" }
    );
    io.observe(root);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
  }
}

document.querySelectorAll<HTMLElement>("[data-repair-first]").forEach(initRepairFirst);
