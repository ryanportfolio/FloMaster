// Arrival windows for booking question 2, worked out from shared request rules and facts.ts:
// - working hours: workingHours (machine version of P10, facts.hours)
// - window length: two hours, the example in the P29 question (facts.windows, still open)
// No availability is invented: every window inside the hours can be requested.
import { windowHours as LENGTH, workingHours, requestDates } from "../../data/requestRules.js";
export type Win = { label: string; start: number; end: number };
export type Day = { iso: string; label: string; date: number; windows: Win[] };
const TZ = { timeZone: "America/New_York" } as const;
const dayLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", ...TZ });
const ampm = (h: number) => (h < 12 ? "a.m." : "p.m.");
const h12 = (h: number) => String(h % 12 || 12);
const clock = (h: number) => `${h12(h)} ${ampm(h)}`;
export const rangeLabel = (s: number, e: number) => (ampm(s) === ampm(e) ? `${h12(s)} to ${clock(e)}` : `${clock(s)} to ${clock(e)}`);

// Noon UTC stays on the same Virginia calendar date across DST changes.
export function nextDays(): Day[] {
  const days: Day[] = [];
  for (const iso of requestDates()) {
    const d = new Date(`${iso}T12:00:00Z`);
    const hours = workingHours[d.getUTCDay()];
    if (!hours) continue;
    const [open, close] = hours;
    const windows: Win[] = [];
    for (let s = open; s + LENGTH <= close; s += LENGTH) {
      const e = s + LENGTH;
      windows.push({ label: rangeLabel(s, e), start: s, end: e });
    }
    days.push({ iso, label: dayLabel.format(d), date: d.getUTCDate(), windows });
  }
  return days;
}

export type Month = {
  label: string;
  days: Day[];
  cells: ({ date: number; day?: Day } | null)[];
};

export function calendarMonths(days = nextDays()): Month[] {
  const groups = new Map<string, Day[]>();
  for (const day of days) {
    const key = day.iso.slice(0, 7);
    const group = groups.get(key);
    if (group) group.push(day);
    else groups.set(key, [day]);
  }
  return [...groups].map(([key, days]) => {
    const first = new Date(`${key}-01T12:00:00Z`);
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    const byDate = new Map(days.map((day) => [day.date, day]));
    const start = first.getUTCDay();
    const size = Math.ceil((start + last.getUTCDate()) / 7) * 7;
    return {
      label: first.toLocaleDateString("en-US", { month: "long", year: "numeric", ...TZ }),
      days,
      cells: Array.from({ length: size }, (_, i) => {
        const date = i - start + 1;
        return date < 1 || date > last.getUTCDate() ? null : { date, day: byDate.get(date) };
      }),
    };
  });
}
