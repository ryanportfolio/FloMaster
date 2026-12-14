// Booking question 1, in the customer's words. Each problem maps to exactly one service in
// src/data/services.ts, so the radio's value is that service's slug (?job=<slug> links keep
// working). Every price shown comes from that service's `prices`, picked
// by row, so a leak shows the leak repairs and not a whole-house repipe.
import { services, type Service } from "../../data/services";
import { facts } from "../../data/facts";

import { jobs } from "../../data/requestRules.js";

type Def = { slug: keyof typeof jobs; rows: number[]; urgent?: string };

const defs: Def[] = [
  { slug: "drains", rows: [0] },
  { slug: "water-heaters", rows: [0, 1] },
  { slug: "leaks-and-pipes", rows: [0, 1, 2, 3], urgent: "Water running and you can't stop it? Turn off the main and call an available emergency plumber." },
  { slug: "fixtures", rows: [0, 1, 2, 3, 4, 5] },
  { slug: "sewer-lines", rows: [0, 1, 2, 3], urgent: "Sewage coming up into the house? Call an available emergency plumber." },
];

export type Problem = Def & { words: string; service: Service; prices: { job: string; range: string }[] };

export const problems: Problem[] = defs.map((d) => {
  const service = services.find((s) => s.slug === d.slug);
  if (!service) throw new Error(`problems.ts: no service "${d.slug}"`);
  return { ...d, words: jobs[d.slug], service, prices: d.rows.map((i) => service.prices[i]) };
});

// What the status line announces when a problem is picked (screen readers).
export const sayFor = (p: Problem | null) =>
  p
    ? `${p.words}. Price for ${p.prices[0].job.toLowerCase()}: ${p.prices[0].range}. On-site estimate ${facts.calloutFee.value}, ${facts.calloutCredited.value}.`
    : `Something else. On-site estimate ${facts.calloutFee.value}, ${facts.calloutCredited.value}.`;
