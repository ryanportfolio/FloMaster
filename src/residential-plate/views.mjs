// The pictures: which view of the sheet lies behind each stretch of the page. Every picture is part
// of the page and scrolls with it. Everything is measured from the real text blocks, so the subject
// of a picture stands clear of the words at any width.
import { clamp, mix } from "./engrave.mjs";

// All { top, bottom } are page px from the top of the sheet. blocks: actions (bottom of the first
// screen's buttons), fee, services (5), order. Sheet point F stands at x (a fraction of the width)
// and at page height `page`; z is px per unit.
export function plan(l, { w, h, lead, head, blocks }) {
  const { S } = l, phone = l.tall, u = phone ? clamp(w / 390, 0.8, 1.7) : Math.min(w / 1440, h / 860), list = [];
  const { fee, services, order, actions } = blocks, [leaks, heater, tub, drains, sewer] = services;
  const middle = (b) => (b.top + b.bottom) / 2, between = (p, q) => (p.bottom + q.top) / 2, at = (s, dx = 0, dy = 0) => { const q = l.point(s); return [q[0] + dx, q[1] + dy]; };
  const add = (bottom, view, keep) => list.push({ top: list.at(-1)?.bottom ?? -1e4, bottom, keep, ...view });
  // The whole house, fitted into a box of the page.
  const box = phone ? [-1, -23.2, 53.6, 76] : [-1.2, -12.4, 98.6, 55.2];
  const fit = (x0, y0, x1, y1, ax) => {
    const z = Math.max(0.5, Math.min((x1 - x0) / (box[2] - box[0]), (y1 - y0) / (box[3] - box[1]))), bw = (box[2] - box[0]) * z;
    return { z, F: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], x: (mix(x0, x1 - bw, ax) + bw / 2) / w, page: (y0 + y1) / 2 };
  };

  if (phone) {
    // Words fill a phone, so each picture has its subject in the clear gap above a heading.
    const wide = w > h, gap = (a, b) => ({ top: a, bottom: b, page: (a + b) / 2, tall: b - a });
    const g = [gap(fee.bottom, leaks.top), gap(leaks.bottom, heater.top), gap(heater.bottom, tub.top), gap(tub.bottom, drains.top), gap(drains.bottom, sewer.top)];
    const view = (i, z, F, x = 0.5) => ({ z, F, x, page: g[i].page });
    add(middle(fee), wide ? fit(w * 0.5, 4, w - 12, h - lead - 4, 0.6) : fit(8, actions + 14, w - 8, Math.max(h - lead - 4, actions + 174), 0.74));
    add(middle(leaks), view(0, Math.min(g[0].tall / 5, w / 7.6), at(S.meter, 0.25, -0.75)), ["box", "main"]);
    add(middle(heater), view(1, Math.min(g[1].tall / 8, w / 10.8), [l.X(14) + 1.35, l.Y(12.5) - 1.7]), ["heater", "expansion", "strap"]);
    add(middle(tub), view(2, Math.min(w / 15.9, g[2].tall / 9.6), [(l.X(26.4) + l.X(45.5) + 1.8) / 2, l.Y(25) + 1.75]), ["tub", "sink", "toilet"]);
    add(middle(drains), view(3, Math.min(g[3].tall / 3.7, w / 7.6), at(S.trap, 1.25, 0.95)), []);
    add(middle(sewer), view(4, Math.min(g[4].tall / 4.6, w / 7.8), at(S.root, -0.45, 0.35), 0.52), ["camera", "roots", "cleanout"]);
    add(1e6, fit(6, sewer.bottom + 6, w - 6, order.top - 4, 0.5));
  } else {
    // Words on one side, the subject on the other.
    const right = 0.752, left = 0.25, x0 = tub.right + 34, first = fit(w * 0.362, 14 + (h - lead - 22) * 0.12, w - 4, h - lead - 4, 1), tall = Math.min(h - head - 44, w * 0.42);
    add(Math.max(h - lead - 10, actions + 10), first);
    add(between(fee, leaks), { z: 52 * u, F: [l.water[0] - 0.9, l.water[1] + 0.5], x: right, page: (list[0].bottom + between(fee, leaks)) / 2 });
    add(between(leaks, heater), { z: 58 * u, F: at(S.shut, 0, -0.6), x: right, page: middle(leaks) });
    add(between(heater, tub), { z: 47 * u, F: [l.X(14) + 1.35, l.Y(9.8)], x: left, page: middle(heater) });
    add(tub.bottom + 50, { z: Math.min((w - 14 - x0) / 21.9, 42 * u), F: [(l.X(26) + l.X(47.6)) / 2, l.Y(25) + 2.7], x: (x0 + w - 14) / 2 / w, page: middle(tub) });
    add(between(drains, sewer), { z: 70 * u, F: at(S.trap, 1.2, 0.6), x: left, page: middle(drains) });
    add(between(sewer, order), { z: 52 * u, F: at(S.root, -1.2, 1.5), x: right, page: middle(sewer) });
    add(1e6, fit(order.right + 26, middle(order) - tall / 2, w - 6, middle(order) + tall / 2, 1));
  }

  // Where the camera is for a page scrolled to `hold`, and the stretch of the water's way that a
  // picture shows: a and b, the last unbroken one, since the water has been through the others.
  return list.map((o, i) => {
    const cam = (hold) => ({ z: o.z, cx: o.F[0] + (w / 2 - o.x * w) / o.z, cy: o.F[1] - (h / 2 - o.page + hold) / o.z, x: o.x * w, y: o.page - hold }), v = cam(0);
    let a = 0, b = 0, was = -9;
    for (let s = 0; s <= S.end; s += 0.5) {
      const q = l.point(s), x = w / 2 + (q[0] - v.cx) * v.z, y = h / 2 - (q[1] - v.cy) * v.z;
      if (x < -8 || x > w + 8 || y < o.top - 8 || y > o.bottom + 8) continue;
      if (s - was > 3) a = s;
      was = b = s;
    }
    // The first picture is the house before the water is let in.
    return { ...o, cam, a: i ? a : 0, b: i ? Math.min(S.end, b + 1.5) : 0 };
  });
}
