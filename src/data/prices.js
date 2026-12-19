// Typical prices per service (P17), by service slug. Plain JavaScript so the request function
// (api/requests.js) can read the same rows the pages show; services.ts takes its prices from here.
export const prices = {
  drains: [{ job: "Drain cleaning", range: "$250 flat" }],
  "water-heaters": [
    { job: "Repair (element, thermostat, valve)", range: "$175 to $425" },
    { job: "Tank water heater installation", range: "$450 plus parts" },
  ],
  "leaks-and-pipes": [
    { job: "Accessible leak repair", range: "$175 to $450" },
    { job: "Inside shut-off valve replacement", range: "$150 to $300" },
    { job: "Outside shut-off valve replacement", range: "$600 to $1,000" },
    { job: "Water line repair or replacement", range: "Priced on site" },
    { job: "Whole-house repipe (PEX)", range: "$4,500 to $9,000" },
  ],
  fixtures: [
    { job: "Toilet repair", range: "$125 to $250" },
    { job: "Faucet repair", range: "$125 to $225" },
    { job: "Shower valve replacement", range: "$350 plus parts" },
    { job: "Toilet installation", range: "$200" },
    { job: "Garbage disposal installation", range: "$150" },
    { job: "Sink faucet installation", range: "$150" },
    { job: "Install another fixture you supply", range: "$175 to $350" },
  ],
  "sewer-lines": [
    { job: "Camera inspection with video", range: "$225 to $350" },
    { job: "Root cutting from a cleanout", range: "$300 to $500" },
    { job: "Install a cleanout", range: "$650 to $1,200" },
    { job: "Sewer line repair or replacement", range: "Priced on site" },
  ],
};

// A flat rate isn't a starting price. Rows priced on site have no dollar amount.
export function summary(rows) {
  if (rows.length === 1) return rows[0].range;
  const amounts = rows.flatMap(({ range }) => {
    const dollars = range.match(/^\$([\d,]+)/)?.[1];
    return dollars ? [Number(dollars.replace(/,/g, ""))] : [];
  });
  return amounts.length ? `From $${Math.min(...amounts).toLocaleString("en-US")}` : "Priced on site";
}
