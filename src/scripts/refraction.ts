// One continuous drawing in stage pixels. The opening in the ink exposes the
// actual, interactive X-ray underneath; no image copies or second crop.
export function refraction(stage: HTMLElement, x: number, y: number, radius: number, desktop: boolean) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  const scale = Math.min(devicePixelRatio, 2, Math.sqrt(1600000 / (w * h)));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'xr-ink';
  ctx.scale(scale, scale);
  ctx.translate(x, y);
  const ink = ctx.createLinearGradient(-x, 0, w - x, 0);
  ink.addColorStop(0, '#0c1b30');
  ink.addColorStop(1, '#122d4d');
  // The desktop canvas starts partway across the hero behind the type.
  const shade = ctx.createLinearGradient(-x, 0, w - x, 0);
  shade.addColorStop(0, '#0c1b30');
  shade.addColorStop(0.15, 'rgba(12,27,48,.95)');
  shade.addColorStop(0.34, 'rgba(12,27,48,.6)');
  shade.addColorStop(0.6, 'rgba(12,27,48,0)');
  const lines = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 3.3);
  lines.addColorStop(0, '#9fdcf6');
  lines.addColorStop(0.38, '#518fb8');
  lines.addColorStop(1, '#213f66');
  const smooth = (v: number) => {
    const a = Math.max(0, Math.min(1, v));
    return a * a * (3 - 2 * a);
  };
  const quarter = Math.PI / 2;
  const spacing = Math.min(24, radius / 6);
  const drop = radius * 0.078;
  const invR2 = 1 / (radius * radius);
  const waveAmp = spacing * 0.31;
  const rowLo = -Math.ceil(y / spacing);
  const rowHi = Math.ceil((h - y) / spacing);
  const xStart = -x;
  const xEnd = w - x + 5;
  // Measure distance from impact in lens radii. Both the crest in the
  // linework and the visible rim ride this same expanding wave.
  const draw = (ms: number) => {
    const impact = ms - 460;
    const travel = Math.max(0, Math.min(1, impact / 520));
    const crest = 1.035 * travel * (2 - travel) - 0.035 * smooth((impact - 520) / 180);
    const energy = smooth(impact / 60) * (1 - smooth((impact - 190) / 330));
    const focus = smooth(impact / 610);
    const open = smooth((impact - 540) / 470);
    const magnification = (d: number) => {
      const front = (d - crest) * 2;
      const ripple = Math.max(0, 1 - front * front);
      const bulge = Math.max(0, 1 - d * d);
      return 1 + 0.68 * focus * bulge * bulge
        + 0.15 * energy * ripple * ripple / (0.28 + d);
    };
    ctx.fillStyle = ink;
    ctx.fillRect(-x, -y, w, h);
    ctx.strokeStyle = lines;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    const phase = impact * 0.003;
    for (let row = rowLo; row <= rowHi; row++) {
      const base = row * spacing;
      for (let i = xStart; i < xEnd; i += 5) {
        const py = base + waveAmp * Math.sin(i * Math.PI / 48 - phase);
        let px = i, lineY = py;
        // Bend both axes like a water lens, leaving distant waves untouched.
        const d2 = (i * i + py * py) * invR2;
        if (d2 < 2.56) {
          const scaleAtPoint = magnification(Math.sqrt(d2));
          px *= scaleAtPoint;
          lineY *= scaleAtPoint;
        }
        if (i === xStart) ctx.moveTo(px, lineY); else ctx.lineTo(px, lineY);
      }
    }
    ctx.stroke();
    if (desktop) {
      ctx.fillStyle = shade;
      ctx.fillRect(-x, -y, w * 0.6, h);
    }
    // Accelerate into contact, squash against the centre line, then let
    // the displaced water spring back as one much smaller bead.
    ctx.fillStyle = '#c1ebff';
    if (impact < 85) {
      const fall = Math.min(1, ms / 460);
      const squash = smooth(impact / 85);
      const stretch = 0.84 + 0.32 * fall * fall;
      const height = drop * stretch * (1 - squash);
      ctx.save();
      ctx.translate(0, -(y - 3 * drop) * (1 - fall * fall) - height);
      ctx.scale(drop * (1 + 1.3 * squash) / Math.sqrt(stretch), height);
      ctx.beginPath();
      ctx.moveTo(0, -2.3);
      ctx.bezierCurveTo(0.24, -1.42, 1, -0.76, 1, 0);
      ctx.arc(0, 0, 1, 0, Math.PI);
      ctx.bezierCurveTo(-1, -0.76, -0.24, -1.42, 0, -2.3);
      ctx.fill();
      ctx.restore();
    } else if (impact < 335) {
      const t = (impact - 85) / 250;
      const lift = 4 * t * (1 - t);
      ctx.beginPath();
      ctx.arc(0, -drop * 2.6 * lift, drop * 0.38 * Math.sqrt(lift), 0, Math.PI * 2);
      ctx.fill();
    }
    if (open) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(0, 0, radius * open, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    // A continuous waterline separates into the four brand segments at
    // full extension. As the photo opens, the inner edge meets the rim.
    if (impact > 0) {
      const rim = radius * crest * magnification(crest);
      const split = smooth((impact - 220) / 315);
      ctx.globalAlpha = smooth(impact / 80);
      ctx.lineWidth = 1.5 + 2 * split * (1 - open);
      for (let k = 0; k < 4; k++) {
        ctx.strokeStyle = k % 2 ? '#a8def7' : '#5496c6';
        const a = k * quarter;
        const gap = 0.04 * split * (1 - open);
        ctx.beginPath();
        ctx.arc(0, 0, rim, a + gap, a + quarter - gap);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (open && open < 1) {
        ctx.strokeStyle = `rgba(193,235,255,${0.75 * 4 * open * (1 - open)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, radius * open, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    canvas.style.opacity = String(1 - smooth((ms - 1310) / 490));
  };

  const events = new AbortController();
  return new Promise<void>((resolve) => {
    let frame = 0;
    // Mobile browsers can dispatch a viewport resize at startup without
    // changing the stage. Only a real change invalidates the aperture.
    const size = new ResizeObserver(() => {
      if (stage.clientWidth !== w || stage.clientHeight !== h) finish();
    });
    const finish = () => {
      size.disconnect();
      events.abort();
      cancelAnimationFrame(frame);
      canvas.remove();
      resolve();
    };
    for (const type of ['pointerdown', 'keydown', 'scroll', 'pagehide', 'beforeprint', 'visibilitychange']) {
      // Let the stage register a pending touch before resolving the opening.
      window.addEventListener(type, finish, { capture: type !== 'pointerdown', passive: true, signal: events.signal });
    }
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', finish, { signal: events.signal });
    const start = performance.now();
    let last = start, ms = 0;
    const tick = () => {
      // Preserve the impact after a cold-start stall without ever leaving a
      // slow device behind the ink for more than one extra second.
      const now = performance.now();
      ms += Math.min(64, now - last);
      last = now;
      if (ms >= 1800 || now - start >= 2800) return finish();
      draw(ms);
      frame = requestAnimationFrame(tick);
    };
    tick();
    stage.append(canvas);
    size.observe(stage);
  });
}
