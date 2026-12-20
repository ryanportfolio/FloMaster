// The dial and wheel move apart on phones to leave the fields clear.
function drawing(mobile) {
  const dialX = mobile ? 367 : 228,
    dialY = mobile ? 194 : 302;
  const wheelY = mobile ? 836 : 645;
  const lower = mobile
    ? 'M132 990V945Q132 912 165 912H301Q350 912 350 863'
    : 'M132 962V844Q132 780 196 780H286Q350 780 350 716';
  const pulse = lower + (mobile ? 'V310' : 'V572Q350 508 286 508H228V419');
  const ink = '#acd8f2',
    sky = '#64dbff',
    paper = '#1b3454',
    brass = '#ffc398',
    dark = '#142e4d';
  const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const group = (x, y, angle, art, attrs = '') =>
    `<g transform="translate(${x} ${y}) rotate(${angle})" ${attrs}>${art}</g>`;
  const path = (d, c = ink, w = 1, a = '') => `<path d="${d}" stroke="${c}" stroke-width="${w}" ${a}/>`;
  const ring = (r, c = ink, w = 1, f = 'none', a = '') =>
    `<circle r="${r}" fill="${f}" stroke="${c}" stroke-width="${w}" ${a}/>`;
  const plate = (x, y, w, h, f = paper, c = ink) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" stroke="${c}" rx="1"/>`;
  const engraved = (x, y, v, size) =>
    `<text x="${x}" y="${y}" text-anchor="middle" fill="#c5e6f9" font-size="${size}" font-family="Courier New, monospace">${v}</text>`;
  const screw = ring(5, ink, 1, dark) + ring(3.5, ink, 0.5) + path('M-3 0H3');
  const tube = (d, w) =>
    [
      [ink, w],
      [dark, w - 2],
      [ink, w - 8],
      [paper, w - 9],
      ['#346186', w - 15],
      ['#1b4468', w - 17],
    ]
      .map(([c, n]) => path(d, c, n))
      .join('') + path(d, ink, 0.65, 'stroke-dasharray="22 4 3 4"');
  const union = (x, y, a = 0, r = 28) =>
    group(
      x,
      y,
      a,
      plate(-r, -15, r * 2, 30, 'url(#bhatch)') +
        plate(-r - 3, -6, r * 2 + 6, 12, dark) +
        repeat(2, (i) =>
          group(
            0,
            0,
            i * 180,
            plate(-r - 1, 12, r * 2 + 2, 5) + path(`M-${r} 3H${r} M-18 6V12 M18 6V12`, ink, 0.8),
          ),
        ),
    );
  const main = lower + 'V572Q350 508 286 508H-42';
  const feed = 'M540 149H477Q430 149 430 196V375Q430 419 386 419H350Q294 419 294 475V508';
  const branch = 'M-38 663H68Q132 663 132 727V' + (mobile ? 945 : 844);
  const water = (d, id) =>
    `<g id="${id}">` +
    path(d, sky, 12, 'stroke-dasharray="72 118" opacity=".23" filter="url(#bglow)"') +
    path(d, sky, 4, 'stroke-dasharray="70 120" opacity=".76"') +
    path(d, '#dcfcff', 1.6, 'stroke-dasharray="18 172"') +
    path(d, sky, 3, 'stroke-dasharray=".1 80 1 10 .1 98.8" stroke-linecap="round"') +
    '</g>';
  const dial = group(
    dialX,
    dialY,
    0,
    ring(166, ink, 0.7, 'none', 'stroke-dasharray="30 5 3 5" opacity=".5"') +
      ring(156, ink, 0.6) +
      ring(150, ink, 0.7, 'none', 'stroke-dasharray="1 5"') +
      ring(143, ink, 1.8, dark) +
      ring(139, ink, 0.7, 'url(#bhatch)') +
      ring(133, ink, 1, paper) +
      repeat(8, (i) => group(0, 0, i * 45, group(0, -125, 26, screw))) +
      ring(117, ink, 2, dark) +
      ring(113, ink, 0.7, '#204163') +
      ring(108, ink, 0.6) +
      path('M-73 73A103 103 0 1 1 103 0', ink, 2) +
      path('M103 0A103 103 0 0 1 73 73', brass, 3) +
      repeat(61, (i) => {
        const a = i * 4.5 - 135,
          rad = (a * Math.PI) / 180;
        return (
          group(0, 0, a, path('M0 -100V' + (i % 5 ? -94 : -86), i >= 50 ? brass : ink, i % 5 ? 0.95 : 2)) +
          (i % 10 ? '' : engraved(74 * Math.sin(rad), 74 * -Math.cos(rad) + 5, i * 2, 14))
        );
      }) +
      ring(56, ink, 0.6, 'none', 'stroke-dasharray="2 4"') +
      engraved(0, -33, 'PSI', 12) +
      path('M-22 44H22 M-14 48H14', ink, 0.75) +
      group(0, 75, 0, screw) +
      `<g id="bneedle" transform="rotate(18)"><path d="M-6 25L0 -90L6 25L0 33Z" fill="${brass}"/>${ring(12, brass, 1.5, dark) + ring(7, brass, 1, brass) + ring(3, dark, 1, dark)}</g>`,
  );
  const wheel = group(
    350,
    wheelY,
    0,
    ring(83, ink, 0.6, 'none', 'stroke-dasharray="20 4 2 4"') +
      ring(53, ink, 1.4, dark) +
      ring(48, ink, 0.7, 'url(#bhatch)') +
      ring(39, ink, 1, paper) +
      repeat(6, (i) => group(0, 0, 60 * i, group(0, -44, 0, screw))) +
      `<g id="bwheel">` +
      repeat(6, (i) =>
        group(
          0,
          0,
          i * 60,
          path('M-7 -10L-4 -49Q-4 -58 -12 -62H12Q4 -58 4 -49L7 -10', brass, 1.4, `fill="${paper}"`) +
            path('M0 -26V-53', brass, 0.7),
        ),
      ) +
      ring(65, brass, 15) +
      ring(65, paper, 12) +
      ring(65, brass, 0.8) +
      ring(19, brass, 1.5, paper) +
      path('M-12 0L-6 -10H6L12 0L6 10H-6Z', brass, 1.5) +
      ring(5, brass, 1) +
      repeat(6, (i) => group(0, 0, i * 60, group(0, -65, 0, ring(3, brass, 1, paper)))) +
      '</g>',
  );
  const dimension = (x, y, a, len) =>
    group(
      x,
      y,
      a,
      path(`M0 -11V11M${len} -11V11M0 0H${len}`, ink, 0.75) +
        repeat(2, (i) => group(i * len, 0, 180 * i, path('M1 0L10 -2V2Z', ink, 0.5, `fill="${ink}"`))),
    );
  return (
    `<defs>
    <pattern id="bhatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="5" height="5" fill="${dark}"/><path d="M0 0V5" stroke="${ink}" stroke-width="1.3"/></pattern>
    <pattern id="bgrid" width="80" height="80" patternUnits="userSpaceOnUse"><g fill="none"><path d="M0 20H80M0 40H80M0 60H80M20 0V80M40 0V80M60 0V80" stroke="${ink}" stroke-width=".5" opacity=".13"/><path d="M0 80V0H80" stroke="${ink}" opacity=".28"/></g></pattern>
    <filter id="bglow" x="-50%" width="200%" y="-50%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
    </defs><g fill="none">
    <rect y="-100" width="490" height="2400" fill="url(#bgrid)"/>` +
    tube('M132 2300V958', 46) +
    '<g opacity=".54">' +
    path(
      `M0 ${dialY}H490M${dialX} 15V562M350 348V887M0 ${wheelY}H490M56 ${mobile ? 912 : 780}H490M132 592V924`,
      ink,
      0.8,
      'stroke-dasharray="26 4 3 4"',
    ) +
    dimension(35, mobile ? 51 : 159, 90, 286) +
    dimension(mobile ? 185 : 85, mobile ? 48 : 119, 0, 286) +
    dimension(452, 508, 90, 272) +
    dimension(132, 877, 0, 218) +
    path(
      'M24 508H464M85 109V166M371 109V166M25 159H126M25 445H126M34 613V570H198L228 540M248 746V699H210M350 846H490',
      ink,
      0.7,
    ) +
    group(34, 613, 0, ring(4)) +
    group(210, 699, 0, ring(4)) +
    '</g>' +
    tube(feed, 26) +
    water(feed, 'bfeed') +
    union(430, mobile ? 363 : 248, 0, 17) +
    union(430, mobile ? 398 : 336, 0, 17) +
    tube(branch, 32) +
    water(branch, 'bbranch') +
    union(47, 663, 90, 21) +
    union(132, 748, 0, 21) +
    tube(mobile ? 'M350 556V310' : 'M228 508V408', 34) +
    tube(main, 46) +
    water(main, 'bflow') +
    '<g id="signal" opacity="0">' +
    path(pulse, sky, 12, 'opacity=".32" stroke-linecap="round"') +
    path(pulse, '#cbfaff', 3, 'stroke-linecap="round"') +
    '</g>' +
    union(132, 887) +
    union(241, mobile ? 912 : 780, 90) +
    union(350, 572) +
    union(350, mobile ? 760 : 718) +
    union(92, 508, 90) +
    union(280, 508, 90) +
    union(mobile ? 350 : 228, mobile ? 396 : 461, 0, 23) +
    dial +
    wheel +
    group(
      dialX,
      dialY,
      0,
      path('M-73 73A103 103 0 1 1 73 73', sky, 3, 'id="sweep" pathLength="270" stroke-linecap="round"'),
    ) +
    '</g>' +
    '<g transform="translate(' +
    dialX +
    ' ' +
    dialY +
    ')"><g id="bseal" opacity="0">' +
    ring(85, 'none', 0, '#204163') +
    '<clipPath id="face"><circle r="105"/></clipPath><g clip-path="url(#face)"><path id="backwater" fill="#296087" stroke="#67afd3" stroke-width="1"/><path id="surface" fill="#2876a0" stroke="#92e6ff" stroke-width="1.7"/><path id="wake" fill="none" stroke="#a5e6ff" stroke-width=".85"/><g id="foam">' +
    repeat(
      9,
      (i) => '<circle r="' + (1 + (i % 3) * 0.55) + '" fill="none" stroke="#a7edff" stroke-width=".9"/>',
    ) +
    '</g></g>' +
    '<svg x="-69" y="-80" width="138" height="138" viewBox="115 15 105 105" style="--logo-light:#b4edff;--logo-dark:#70bee7"><path d="M170.14 21.66A46.2 46.2 0 0 1 213.86 65.38" fill="none" stroke="var(--logo-light, #7db4d8)" stroke-width="6.01"/><path d="M170.14 21.66A46.2 46.2 0 0 1 175.74 22.3" fill="none" stroke="var(--logo-light, #7db4d8)" stroke-width="9.31"/><path d="M213.22 59.78A46.2 46.2 0 0 1 213.86 65.38" fill="none" stroke="var(--logo-light, #7db4d8)" stroke-width="9.31"/><path id="outlet" d="M213.86 70.22A46.2 46.2 0 0 1 170.14 113.94" fill="none" stroke="var(--logo-dark, #4f6d98)" stroke-width="6.01"/><path d="M165.3 113.94A46.2 46.2 0 0 1 121.52 67.8" fill="none" stroke="var(--logo-light, #7db4d8)" stroke-width="6.01"/><path d="M165.3 113.94A46.2 46.2 0 0 1 159.7 113.3" fill="none" stroke="var(--logo-light, #7db4d8)" stroke-width="9.31"/><path d="M121.97 61.37A46.2 46.2 0 0 1 165.3 21.66" fill="none" stroke="var(--logo-dark, #4f6d98)" stroke-width="6.01"/><path d="M121.52 66.18H168.64Q175.11 66.18 175.11 71.73V77.27" fill="none" stroke="var(--logo-light, #7db4d8)" stroke-width="7.62" stroke-linejoin="round"/><rect x="170.96" y="73.81" width="8.31" height="3.93" rx="0.92" fill="var(--logo-light, #7db4d8)"/><rect x="158.48" y="53.48" width="6.01" height="10.16" fill="var(--logo-light, #7db4d8)"/><rect x="152.01" y="50.47" width="19.4" height="3.93" rx="1.39" fill="var(--logo-light, #7db4d8)"/><path id="droplet" d="M176.04 80.5C176.97 83.62 180.53 87.05 180.53 89.55A4.49 4.49 0 0 1 171.55 89.55C171.55 87.05 175.1 83.62 176.04 80.5Z" fill="var(--logo-light, #7db4d8)"/></svg><ellipse id="echo" cx="11" cy="58" fill="none" stroke="#95defc" stroke-width="1.2"/></g></g>'
  );
}

// t is elapsed time, s is seconds since a confirmed request or -1 when idle.
function paint(el, t, s) {
  const u = Math.max(0, s) / 4;
  const rush = Math.sin(Math.PI * u) ** 2;
  const ease = (v) => {
    v = Math.max(0, Math.min(1, v));
    return v * v * (3 - 2 * v);
  };
  const travel = ease((s - 0.12) / 2.78);
  const phase = (t * Math.PI) / 5;
  const turn = ease(s / 0.84) - ease((s - 2.86) / 0.97);
  const pressure = ease((s - 0.78) / 0.58) - ease((s - 2.96) / 0.78);
  const kick = Math.max(0, s - 1.25);
  const angle =
    18 +
    3 * Math.sin(phase - 0.48) +
    1.3 * Math.sin(phase * 3) +
    0.55 * Math.sin(phase * 7) +
    58 * pressure +
    8 * Math.sin(kick * 21) * Math.exp(-6 * kick) * (1 - ease(kick - 1));
  const reveal = ease((s - 1.36) / 0.28) - ease((s - 3.27) / 0.45);
  const surge = el('signal');
  const front = ease((s - 0.05) / 1.23);
  surge.setAttribute('stroke-dasharray', '138 1100');
  surge.setAttribute('stroke-dashoffset', 138 - 850 * front);
  surge.setAttribute('opacity', ease(s / 0.26) * (1 - ease((s - 1.07) / 0.25)));
  el('sweep').setAttribute('stroke-dasharray', 135 + angle + ' 300');
  el('sweep').setAttribute('opacity', 0.7 * pressure);
  el('bneedle').setAttribute('transform', 'rotate(' + angle + ')');
  el('bneedle').setAttribute('opacity', 1 - reveal);
  el('bwheel').setAttribute('transform', 'rotate(' + (5 * Math.sin(phase) + 106 * turn) + ')');
  const badge = el('bseal');
  badge.setAttribute('opacity', reveal);
  if (reveal > 0) {
    const tap = badge.querySelector('svg');
    tap.setAttribute('opacity', ease((s - 1.42) / 0.28));
    const opening = ease((s - 1.95) / 0.28) - ease((s - 2.55) / 0.37);
    const arc = tap.querySelector('#outlet');
    arc.setAttribute('pathLength', 100);
    arc.setAttribute('stroke-dasharray', 100 - 22 * opening + ' 110');
    const drop = tap.querySelector('#droplet');
    const fall = Math.min(1, Math.max(0, (s - 2.08) / 0.37));
    const grow = 0.2 + 0.8 * ease((s - 1.58) / 0.46);
    const y = s < 2.46 ? 25 * fall * fall : 0;
    drop.setAttribute(
      'transform',
      'translate(176 ' +
        (81 + y) +
        ') scale(' +
        grow +
        ' ' +
        (grow + fall * (1 - fall) * 0.85) +
        ') translate(-176 -81)',
    );
    drop.setAttribute('opacity', 1 - ease((s - 2.37) / 0.08) + ease((s - 2.77) / 0.36));
    const hit = Math.max(0, s - 2.42);
    const ring = ease(hit / 0.85);
    el('echo').setAttribute('rx', 1 + 46 * ring);
    el('echo').setAttribute('ry', 0.6 + 6 * ring);
    el('echo').setAttribute('opacity', Math.sin(Math.PI * ring));
    const level = 108 - 51 * (ease((s - 1.36) / 0.74) - ease((s - 3.04) / 0.6));
    for (let j = 0; j < 3; j++) {
      let d = '';
      for (let x = -108; x <= 108; x += 3) {
        const dx = Math.abs(x - 11);
        const ripple =
          hit === 0
            ? 0
            : 9 * Math.sin(hit * 18 - dx * 0.19) * Math.exp(-2.8 * hit - (dx - hit * 105) ** 2 / 480);
        const wave = 2.6 * Math.sin(x * 0.05 + s * 5 + j * 2) + 1.4 * Math.sin(x * 0.08 - s * 4);
        const yy = level + [-6, 0, 5][j] + wave + (j === 0 ? 0 : ripple);
        d += (x === -108 ? 'M' : 'L') + x + ' ' + yy.toFixed(2);
      }
      el(['backwater', 'surface', 'wake'][j]).setAttribute('d', d + (j < 2 ? 'V120H-108Z' : ''));
    }
    Array.from(el('foam').children).forEach((node, i) => {
      const u = ((s - 1.35) * 0.95 + i * 0.38) % 1;
      node.setAttribute('cx', -69 + i * 17 + Math.sin(u * 6 + i) * 3);
      node.setAttribute('cy', level + 38 - 34 * u);
      node.setAttribute('opacity', Math.sin(u * Math.PI) * 0.8);
    });
  }
  ['bflow', 'bbranch', 'bfeed'].forEach((id, i) => {
    el(id).setAttribute('stroke-dashoffset', -t * [57, 19, 38][i] - [760, 380, 570][i] * travel);
    el(id).setAttribute('opacity', 0.72 + 0.28 * rush);
  });
}

export function mount(section) {
  const container = section.querySelector('.blueprint');
  const toggle = section.querySelector('.blueprint-toggle');
  const small = matchMedia('not all and (min-width: 900px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches;
  let elapsed = 0,
    sentAt = null,
    last = null,
    frame;
  let parts;
  const el = (id) => parts.get(id);
  function draw() {
    const age = sentAt === null ? -1 : elapsed - sentAt;
    paint(el, elapsed % 10, age > 4 ? -1 : age);
  }
  function layout() {
    // Keep the tab order aligned with the rail header or the mobile form footer.
    const focused = document.activeElement === toggle;
    if (small.matches) section.append(toggle);
    else container.after(toggle);
    if (focused) toggle.focus({ preventScroll: true });
    let svg = drawing(small.matches);
    if (small.matches) {
      const colors = {
        '#acd8f2': '#22669a',
        '#64dbff': '#0874c2',
        '#1b3454': '#fffefa',
        '#142e4d': '#f5faff',
        '#204163': '#f4faff',
        '#ffc398': '#a56233',
        '#c5e6f9': '#215c85',
        '#346186': '#7bbadb',
        '#1b4468': '#e3f4fb',
        '#dcfcff': '#09508a',
        '#cbfaff': '#12568f',
        '#b4edff': '#185483',
        '#70bee7': '#30779f',
      };
      svg = svg.replace(/#[0-9a-f]{6}/gi, (x) => colors[x] || x);
    }
    // Only local SVG constants enter the drawing.
    container.innerHTML = '<svg viewBox="0 0 490 924" focusable="false">' + svg + '</svg>';
    parts = new Map(Array.from(container.querySelectorAll('[id]'), (node) => [node.id, node]));
    draw();
  }
  function tick(now) {
    if (last !== null) elapsed += Math.min(0.1, (now - last) / 1000);
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    last = null;
    toggle.setAttribute('aria-pressed', String(paused));
    if (section.hidden && sentAt !== null) {
      sentAt = null;
      draw();
    }
    if (!paused && !document.hidden && !section.hidden) frame = requestAnimationFrame(tick);
  }
  layout();
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    paused = !paused;
    sync();
  });
  section.addEventListener('callback-sent', () => {
    if (!paused && !section.hidden) sentAt = elapsed;
  });
  small.addEventListener('change', layout);
  reduced.addEventListener('change', () => {
    if (reduced.matches) paused = true;
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('hashchange', sync);
  sync();
}
