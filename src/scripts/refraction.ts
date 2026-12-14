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
  const draw = (ms: number) => {
    const impact = ms - 460;
    const focus = smooth(impact / 680);
    const open = smooth((ms - 1050) / 430);
    ctx.fillStyle = ink;
    ctx.fillRect(-x, -y, w, h);
    // One crest catches the drop. A travelling compression gives way to a
    // fixed magnification, with the centre lines spreading and rim bunching.
    ctx.strokeStyle = lines;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    for (let row = -Math.ceil(y / spacing); row <= Math.ceil((h - y) / spacing); row++) {
      const base = row * spacing;
      for (let i = -x; i < w - x + 5; i += 5) {
        const wave = spacing * 0.31 * Math.sin(i * Math.PI / 48 - impact * 0.003);
        const d = Math.sqrt(i * i + base * base) / radius;
        const front = (d - impact / 310) * 5;
        const pulse = Math.abs(front) < 4 ? Math.sin(front) * (1 - Math.abs(front) / 4) ** 2 : 0;
        const bulge = Math.max(0, 1 - d * d);
        const offset = base * 0.68 * bulge ** 2 * focus
          + spacing * 1.65 * pulse * smooth(impact / 65) * (1 - smooth(impact / 870));
        const py = base + wave * (1 - focus * bulge) + offset;
        if (i === -x) ctx.moveTo(i, py); else ctx.lineTo(i, py);
      }
    }
    ctx.stroke();
    if (desktop) {
      ctx.fillStyle = shade;
      ctx.fillRect(-x, -y, w * 0.6, h);
    }
    if (impact < 100) {
      const fall = Math.min(1, ms / 460);
      ctx.save();
      ctx.translate(0, -(y - 3 * drop) * (1 - fall ** 2) - drop + smooth(impact / 100) * drop);
      ctx.scale(drop * (1 + smooth(impact / 100)), drop * (1 - smooth(impact / 100)));
      ctx.fillStyle = '#c1ebff';
      ctx.beginPath();
      ctx.moveTo(0, -2.3);
      ctx.bezierCurveTo(0.24, -1.42, 1, -0.76, 1, 0);
      ctx.arc(0, 0, 1, 0, Math.PI);
      ctx.bezierCurveTo(-1, -0.76, -0.24, -1.42, 0, -2.3);
      ctx.fill();
      ctx.restore();
    }
    if (open) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(0, 0, radius * open, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    // The four alternating quarters of the business-card mark meet at the
    // crosshairs. Hold the diameter while the surrounding photograph clears.
    const sweep = smooth((impact - 165) / 510);
    if (sweep) {
      ctx.lineWidth = 3.5 - 2 * open;
      for (let k = 0; k < 4; k++) {
        ctx.strokeStyle = k % 2 ? '#a8def7' : '#5496c6';
        const a = k * quarter + 0.04;
        ctx.beginPath();
        ctx.arc(0, 0, radius * (0.82 + 0.18 * sweep), a, a + (quarter - 0.08) * sweep);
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
