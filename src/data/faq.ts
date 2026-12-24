// FAQ groups and questions for the FAQ page (components/FaqTerms.astro). Answers render in FaqAnswer.astro;
// each group's key number is worked out from its fact (FaqKey.astro), so a changed fact changes
// the large number too.
import { facts, show, type FactKey } from "./facts";

export type Group = {
  id: string;
  n: number;
  title: string;
  key: FactKey;
  big: string;
  unit: string;
  tag: string;
  qs: { id: string; q: string }[];
};

const hours = (v: string) => v.match(/(\d+) hour/)?.[1] ?? v;
const years = (v: string) => v.match(/(\d+)-year/)?.[1];

// Questions whose whole answer rests on an open fact, left out of the public build until it is confirmed.
const needs: Record<string, FactKey[]> = {
  "q-hourly": ["pricingModel"], "q-change": ["quoting"], "q-late": ["windows", "bookingConfirm"], "q-cancel": ["cancellation"],
};

const allGroups: Group[] = [
  {
    id: "fees", n: 1, title: show("pricingModel") || show("quoting") ? "Fees and prices" : "Fees", key: "calloutFee", big: facts.calloutFee.value, unit: "", tag: "Call-out",
    qs: [
      { id: "q-callout", q: "Do you charge just to come out?" },
      { id: "q-hourly", q: "Do you charge by the hour?" },
      { id: "q-card", q: "Do you add a fee for paying by card?" },
      { id: "q-change", q: "Will the price change once you start?" },
    ],
  },
  {
    id: "booking", n: 2, title: "Booking and callbacks", key: "callback", big: hours(facts.callback.value), unit: "hour", tag: "Callback",
    qs: [
      { id: "q-callback", q: "I left my number. When do you call back?" },
      { id: "q-windows", q: show("windows", "bookingConfirm") ? "How do arrival windows work?" : "Is my visit booked once I send the form?" },
      { id: "q-late", q: "What if you can't make my window?" },
      { id: "q-cancel", q: "Can I cancel or move a visit?" },
    ],
  },
  {
    id: "emergencies", n: 3, title: "Emergencies", key: "callbackAfterHours", big: hours(facts.callbackAfterHours.value), unit: "hours", tag: "After-hours reply",
    qs: [
      { id: "q-night", q: "Can I call at night?" },
      { id: "q-afterhours", q: "When does the after-hours fee apply?" },
    ],
  },
  ...(!show("laborWarranty", "partsWarranty") ? [] : [{
    id: "guarantee", n: 4, title: "Guarantee", key: "laborWarranty", big: years(facts.laborWarranty.value) ?? facts.laborWarranty.value, unit: years(facts.laborWarranty.value) ? (years(facts.laborWarranty.value) === "1" ? "year" : "years") : "", tag: "Labor warranty",
    qs: [
      { id: "q-fail", q: "What if the repair fails?" },
    ],
  } as Group]),
];
export const groups = allGroups.map((g) => ({ ...g, qs: g.qs.filter((q) => show(...(needs[q.id] ?? []))) }));

export const dpor = "https://www.dpor.virginia.gov/LicenseLookup";
