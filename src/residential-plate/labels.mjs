// Names for real parts: text, anchor on the sheet, the side of the anchor the text stands on, the
// object that must be in view with it, and the smallest scale (px per unit) it is shown at.
export const labels = (l) => {
  const p = (s, dx = 0, dy = 0) => { const q = l.point(s); return [q[0] + dx, q[1] + dy]; }, { S, P, tall } = l, q = (x, y, dx = 0, dy = 0) => { const a = P(x, y); return [a[0] + dx, a[1] + dy]; };
  return [
    ["Water main", l.water[0], l.water[1] - 1.75, "b", "main", 60], tall ? ["Water meter", ...q(82.2, -4, 0.4, 3.4), "r", "box"] : ["Water meter", ...p(S.meter, 0, 1.45), "t", "box"], ["Main shut-off", ...p(S.shut, 0.62, 0), "r", undefined, 52], ["Pressure-reducing valve", ...p(S.prv, 0.95, tall ? 1.3 : 0.5), "r", undefined, 70],
    ["Expansion tank", ...q(18.3, 13.6, tall ? 0.45 : 0, tall ? -2.4 : -2.95), "b", "expansion"], ...(tall ? [] : [["Relief valve", ...q(11, 11.2, -0.35), "l", "heater"]]),
    ["Tub valve", ...p(S.valve, 1.75, 0.3), "r", "tub", 34], ["Trap", ...p(S.trap, 1.5, tall ? 0.22 : 0.28), "r", undefined, 56], ["Vent", ...q(39, 33, 0.6), "r"], ["Stack", ...q(50, 13, 0.85), "r"],
    ["Cleanout", ...q(72, 0, 0, 0.95), "t", "cleanout"], ["Roots", ...p(S.root, 0.75, 1.5), "r", "roots"], ["Camera", ...p(S.root - (tall ? 1.05 : 1.75), 0, -1.15), "b", "camera"], ["City sewer", l.city[0], l.city[1] - 1.95, "b", "city"],
  ];
};
