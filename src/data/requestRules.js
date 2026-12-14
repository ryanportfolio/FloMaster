// P10, Virginia time, Sunday first. Keep in step with facts.hours.
const fullDay = [8, 17];
const afternoon = [12, 17];
export const workingHours = [fullDay, afternoon, afternoon, fullDay, afternoon, afternoon, fullDay];
export const windowHours = 2;
// Noon UTC remains the same Virginia calendar date across DST transitions.
export function requestDates() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const day = new Date(`${today}T12:00:00Z`);
  const dates = [];
  for (let i = 0; i < 42 && dates.length < 6; i++) {
    day.setUTCDate(day.getUTCDate() + 1);
    if (workingHours[day.getUTCDay()]) dates.push(day.toISOString().slice(0, 10));
  }
  return dates;
}

export const jobs = {
  drains: "Water won't go down",
  "water-heaters": "No hot water",
  "leaks-and-pipes": "Something's leaking",
  fixtures: "Toilet keeps running",
  "sewer-lines": "Sewage smell or backup",
  other: "Something else",
};

export function phoneDigits(value) {
  if (typeof value !== "string" || value.length > 32 || !/^\+?[0-9 ().-]+$/.test(value.trim())) return "";
  const digits = value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return digits.length === 10 ? digits : "";
}
