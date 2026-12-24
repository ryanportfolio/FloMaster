// Residential service pages (P32) and prices (P17), shared with booking and pricing.
import type { ImageMetadata } from "astro";
import drains from "../assets/photos/drains.jpg";
import waterHeater from "../assets/photos/water-heater.jpg";
import leakRepair from "../assets/photos/leak-repair.jpg";
import fixtures from "../assets/photos/fixtures.jpg";
import sewer from "../assets/photos/sewer.jpg";
import { guard, show } from "./facts";
import { prices, summary } from "./prices.js";

export type Service = {
  slug: string;
  title: string;
  short: string;
  bookLabel: string;
  photo: ImageMetadata;
  photoAlt: string;
  shot: string | null; // null once the client supplies the photo
  intro: string;
  covers: string[];
  prices: { job: string; range: string }[];
  topOfRange: string;
  /** topOfRange as two or three short tags, for the Prices page. */
  topTags: string[];
  timeOnSite: string;
  options: string;
};

const allServices: Service[] = [
  {
    slug: "drains",
    title: "Drain clearing",
    short: "Slow sinks, backed-up tubs and toilets, and kitchen lines",
    bookLabel: "Blocked drain",
    photo: drains,
    photoAlt: "Gloved hands feeding a drain snake into a kitchen sink trap, with the old trap in a bucket",
    shot: "Antonio under a kitchen sink clearing a line, trap in a bucket, drop cloth down.",
    intro: "Most blocked drains in Hampton Roads homes are grease in the kitchen line or hair in the tub. I clear them with a hand or machine snake, then run water to prove the line is flowing before I pack up.",
    covers: ["Kitchen and bathroom sinks", "Tubs and showers", "Toilets", "Laundry standpipes", "Floor drains"],
    prices: prices["drains"],
    topOfRange: "Flat rate for drain cleaning.",
    topTags: [],
    timeOnSite: "45 minutes to 2 hours",
    options: "If a line keeps blocking, I'll show you why on camera and give you an on-site price for a repair or a replacement. You choose.",
  },
  {
    slug: "water-heaters",
    title: "Water heaters",
    short: "Gas and electric tank water heater repairs and replacements",
    bookLabel: "Water heater",
    photo: waterHeater,
    photoAlt: "A plumber tightening a connector on a newly installed tank water heater in a garage",
    shot: "Antonio finishing a tank water heater install in a garage, expansion tank and shut-off visible.",
    intro: "No hot water, a leaking tank, or rust in the water. I'll tell you whether a repair makes sense for a heater of that age, and if it doesn't, I'll install a replacement to code with a new expansion tank and shut-off valve.",
    covers: ["Gas and electric tank heaters", "Thermostats, elements and gas valves", "Leaking tanks and relief valves", "Permits and haul-away"],
    prices: prices["water-heaters"],
    topOfRange: "Moving the heater, venting changes for gas units, or bringing older pipework up to code.",
    topTags: ["Moving the heater", "Gas venting changes", "Older pipework to code"],
    timeOnSite: "1 hour for most repairs; half a day for a replacement",
    options: "Repair first if your heater is under about 10 years old and the tank is sound. I'll say so if it isn't worth it.",
  },
  {
    slug: "leaks-and-pipes",
    title: "Leaks and pipe repair",
    short: "Leaks under sinks, in walls and in crawlspaces, and repiping",
    bookLabel: "Leak or pipe repair",
    photo: leakRepair,
    photoAlt: "Hands fitting a new copper pipe section with a press tool in a crawlspace",
    shot: "Antonio in a crawlspace fitting new copper, headlamp on, old corroded pipe beside him.",
    intro: "Older homes across Hampton Roads and Williamsburg still have galvanized or early copper lines, and crawlspaces near the water take a beating. I find the leak, fix that section, and tell you if the rest of the line is close to failing.",
    covers: ["Visible and hidden leaks", "Crawlspace and slab lines", "Inside and outside shut-off valves", "Water line repair and replacement", "Polybutylene and galvanized replacement", "Whole-house repipes"],
    prices: prices["leaks-and-pipes"],
    topOfRange: "Leaks inside walls or under slabs, tight crawlspaces, or several leaks on the same line.",
    topTags: ["Inside walls or under slabs", "Tight crawlspaces", "Several leaks on one line"],
    timeOnSite: "1 to 3 hours for a repair",
    options: "A single leak gets a single repair. I'll only suggest a repipe if the pipe itself is failing.",
  },
  {
    slug: "fixtures",
    title: "Toilets, faucets and fixtures",
    short: "Running toilets, dripping faucets and new fixtures",
    bookLabel: "Toilet or faucet",
    photo: fixtures,
    photoAlt: "Brushed steel kitchen faucet running over a double-basin stainless steel sink",
    shot: null,
    intro: "A running toilet can waste thousands of gallons a month. I repair what can be repaired, and if you're replacing a fixture, I'll fit the one you chose or recommend a reliable one at a fair price.",
    covers: ["Running and leaking toilets", "Dripping faucets", "Shower valves", "Garbage disposals", "New toilets, faucets and sinks", "Outdoor spigots"],
    prices: prices["fixtures"],
    topOfRange: "Seized or corroded shut-offs, damaged flanges, or a new fixture that needs pipe changes.",
    topTags: ["Seized or corroded shut-offs", "Damaged flanges", "New fixture needs pipe changes"],
    timeOnSite: "1 to 2 hours",
    options: "Most toilets and faucets can be repaired for far less than replacing them.",
  },
  {
    slug: "sewer-lines",
    title: "Sewer lines and camera inspection",
    short: "Camera inspections, root problems, cleanouts and line repair",
    bookLabel: "Sewer line",
    photo: sewer,
    photoAlt: "A plumber in a back yard feeding a sewer camera into a cleanout, watching a monitor showing a root in the pipe",
    shot: "Antonio in a back yard at a cleanout with the sewer camera, monitor showing the pipe.",
    intro: "Gurgling drains, sewage smells or a yard that's wet over the line. I put a camera down the pipe and show you what's there on the screen, so you see the problem before you hear a price.",
    covers: ["Camera inspections with video", "Root cutting", "Cleanout installation", "Spot repairs", "Line replacement"],
    prices: prices["sewer-lines"],
    topOfRange: "No cleanout, deep lines, or repairs under driveways and trees.",
    topTags: ["No cleanout", "Deep lines", "Under driveways and trees"],
    timeOnSite: "1 to 3 hours",
    options: "You keep the video. If someone else has told you the whole line needs replacing, I'm glad to give a second opinion.",
  },
];

// The public build's wording while the facts behind the copy above are open: general plumbing
// information, with no promise about how Antonio works or what a job costs.
const plain: Record<string, { intro: string; options: string }> = {
  drains: {
    intro: "Grease in the kitchen line and hair in the tub are common causes of a blocked drain. When several drains back up at once, the blockage is often further down, toward the sewer.",
    options: "One blocked fixture is usually a clearing job. If the same line keeps blocking, something in the pipe itself may be catching, and that section may need repair.",
  },
  "water-heaters": {
    intro: "No hot water, a leaking tank and rust in the water can each have a different cause. A failed element, thermostat or valve can often be replaced on its own. A tank that has rusted through can't be repaired.",
    options: "Age and the state of the tank decide it. A sound tank with a failed part can usually be repaired. A tank leaking through its own wall needs replacing.",
  },
  "leaks-and-pipes": {
    intro: "Older homes can still have galvanized steel or early copper lines, which corrode over time. Water can show up well away from the spot where the pipe failed, so finding the source comes first.",
    options: "One leak in sound pipe needs one repair. When the pipe is corroding along its length, new leaks tend to follow, and replacing the run can make more sense.",
  },
  fixtures: {
    intro: "A running toilet can waste a lot of water without making much noise. The cause is often a worn flapper, fill valve or cartridge, not the whole fixture.",
    options: "Worn parts inside a toilet or faucet can often be replaced. A cracked tank or bowl, or a badly corroded faucet body, means a new fixture.",
  },
  "sewer-lines": {
    intro: "Gurgling drains, sewage smells or a yard that's wet over the line can all mean trouble in the sewer pipe. A camera sent down the line shows where the problem is and what is causing it.",
    options: "Roots at one joint may only need cutting or a spot repair. A line that has collapsed, or cracked in several places, may need replacing.",
  },
};

export const services: Service[] = allServices.map((s) => guard({
  ...s,
  ...(show("workPromises", "quoting") ? {} : plain[s.slug]),
  // Gas work and inspection videos are left out until serviceList is confirmed: Virginia licenses gas fitting separately.
  ...(show("serviceList") ? {} : {
    short: s.short.replace("Gas and electric tank water heater", "Tank water heater"),
    topOfRange: s.topOfRange.replace("heater, venting changes for gas units, or", "heater or"),
    topTags: s.topTags.filter((t) => !/\bgas\b/i.test(t)),
  }),
  covers: s.covers
    .filter((c) => show("permits") || !/permit/i.test(c))
    .map((c) => show("serviceList") ? c : c.replace("Gas and electric tank heaters", "Tank water heaters").replace("Thermostats, elements and gas valves", "Thermostats and elements").replace(" with video", "")),
  prices: s.prices.map((p) => guard({ ...p, job: show("serviceList") ? p.job : p.job.replace(" with video", "") }, "range", "priceRanges")),
}, "timeOnSite", "priceRanges"));

export const priceSummary =(s: Service) => summary(s.prices);
