// Every business fact on the site lives here. Pages read values only from this
// file. "open" facts render with a "confirm this" tag in the prototype. The public
// build leaves them out: pages ask show("factKey") first, and reading the value of an
// open fact stops that build. Set a fact's status to "confirmed" once the owner has
// answered its question and its content comes back by itself.

export const isPublicBuild = import.meta.env.PUBLIC_BUILD === "1";

export type Fact = {
  code: string;
  label: string;
  value: string;
  question: string;
  status: "open" | "confirmed";
  source?: string;
  pages: string[];
};

const f = (code: string, label: string, value: string, question: string, pages: string[], status: Fact["status"] = "open", source?: string): Fact =>
  ({ code, label, value, question, pages, status, source });

const card = "Business card";

export const facts = {
  name: f("P01", "Business name", "FloMasters Plumbing and Drains", "", ["Everywhere"], "confirmed", card),
  shortName: f("P01", "Short name", "FloMasters", "", ["Everywhere"], "confirmed", card),
  owner: f("P25", "Owner", "Antonio Spence", "", ["Everywhere"], "confirmed", card),
  ownerFirst: f("P25", "Owner first name", "Antonio", "", ["Everywhere"], "confirmed", card),
  phone: f("P03", "Phone", "(757) 277-6194", "", ["Header", "Sticky bar", "Footer"], "confirmed", card),
  phoneHref: f("P03", "Phone link", "+17572776194", "", ["Everywhere"], "confirmed", card),
  email: f("P03", "Email", "info@flomastersva.com", "", ["Privacy"], "confirmed", "Client feedback"),
  contractorLicense: f("P04", "Contractor license", "Class A contractor, license #2705-000000", "You hold a Virginia Class A contractor license: what is its number (it starts 2705), and is plumbing (PLB) its specialty?", ["Footer", "About", "Commercial"]),
  contractorClass: f("P04", "Contractor license class", "Virginia Class A contractor", "You hold a Virginia Class A contractor license (any job size). What is its number, so the site can show it?", ["Header", "About", "Commercial", "Service area"]),
  insurance: f("P05", "Insurance", "Fully insured", "Who insures you, and for how much general liability cover?", ["Trust strip", "Footer", "Commercial"]),
  bonded: f("P06", "Bonding", "Bonded", "Are you bonded? If so, for how much?", ["Trust strip", "Footer"]),
  emergency247: f("P07", "When to call", "You can call anytime", "", ["Hero", "Emergency", "Footer"], "confirmed", "Client feedback"),
  valveTypes: f("P39", "Shut-off valve types", "Wheel valve: turn it right (clockwise) until it stops. Lever valve: a quarter turn, lever across the pipe means off.", "Which shut-off valves do you see most in Hampton Roads homes, and is 'turn right until it stops' / 'lever across the pipe' the advice you give?", ["Home", "Emergency"]),
  hours: f("P10", "Working hours", "8 a.m. to 5 p.m. on Wednesday, Saturday and Sunday, and noon to 5 p.m. on all other days", "", ["Footer", "Service area", "FAQ"], "confirmed", "Client feedback"),
  callback: f("P11", "Callback time", "within 1 hour during working hours", "", ["Book", "Emergency"], "confirmed", "Client feedback"),
  callbackAfterHours: f("P11", "Callback outside working hours", "within 24 hours", "", ["Book", "Emergency"], "confirmed", "Client feedback"),
  calloutFee: f("P12", "Call-out fee", "$75", "", ["Pricing", "Book", "Confirmation"], "confirmed", "Client feedback"),
  calloutCredited: f("P12", "Call-out fee credited", "taken off the price if you go ahead with the job", "", ["Pricing", "Book", "Confirmation"], "confirmed", "Client feedback"),
  diagnosticFee: f("P13", "Diagnostic fee", "None", "Do you charge a separate diagnostic fee?", ["Pricing"]),
  afterHoursFee: f("P14", "After-hours fee", "$100 extra", "", ["Pricing", "Emergency"], "confirmed", "Client feedback"),
  afterHoursWhen: f("P14", "After-hours window", "outside my regular working hours", "", ["Pricing", "Emergency"], "confirmed", "Client feedback"),
  cancellation: f("P15", "Cancellation terms", "Free to cancel or move up to 2 hours before your visit", "What are your cancellation terms?", ["Pricing", "Confirmation"]),
  cardFee: f("P16", "Card fee", "3%", "", ["Pricing", "FAQ"], "confirmed", "Client feedback"),
  priceRanges: f("P17", "Price ranges", "", "Are these typical prices and times on site right for your jobs? Change any you would not stand behind.", ["Service pages", "Pricing", "Book"]),
  pricingModel: f("P18", "How I charge", "A flat price for the job, agreed in writing before I start. No hourly meter running.", "Do you charge a flat price per job, or time and materials?", ["Pricing"]),
  laborWarranty: f("P19", "Labor warranty", "1-year labor warranty", "How long do you guarantee your labor?", ["Pricing", "Trust strip", "Done update"]),
  partsWarranty: f("P20", "Parts warranty", "Manufacturer's warranty on parts, and I handle the claim for you", "What warranty do parts carry, and who handles claims?", ["Pricing"]),
  reviewSource: f("P21", "Review source", "Google", "Where are your reviews (Google, Yelp, Nextdoor, Angi)?", ["Homepage reviews", "Reviews"]),
  rating: f("P22", "Rating", "4.9", "What is your current star rating?", ["Hero", "Reviews"]),
  reviewCount: f("P22", "Review count", "86", "How many reviews do you have?", ["Homepage proof bar", "Homepage reviews", "Reviews"]),
  reviewPolicy: f("P23", "Review policy", "Newest first, every review shown in full, good or bad, with my replies.", "Will the site show all your reviews in full, including low ratings? (Recommended: yes, pulled live from the review site.)", ["Reviews"]),
  workPromises: f("P38", "How I work", "", "Are you comfortable promising each of these on every job: you answer the phone and do the work yourself; you show the customer the old part; drop cloths down and clean-up; everything tested before you leave?", ["Home", "About"]),
  reviewReplies: f("P24", "Review replies", "I read and reply to every review myself.", "Who replies to your reviews?", ["Reviews"]),
  yearsInTrade: f("P31", "Years in the trade", "15 years", "", ["Trust strip", "About"], "confirmed", "Client feedback"),
  bookingConfirm: f("P30", "Booking confirmation", "I'll text you within an hour during working hours to confirm this time.", "Should online bookings confirm instantly, or wait for you to confirm by text? How fast can you confirm?", ["Book", "Confirmation"]),
  permits: f("P36", "Permits", "At cost, only when the city requires one, and I tell you first", "How do you charge for permits?", ["Pricing"]),
  textConsent: f("P37", "Text consent wording", "Message and data rates may apply; reply STOP to opt out.", "Consent wording for booking texts: settle it with the texting provider when the booking system is built.", ["Appointment"]),
  payment: f("P35", "Payment methods", "Card, check or cash, paid when the job is done", "Which payment methods do you take, and when do you take payment?", ["Pricing", "FAQ"]),
  quoting: f("P34", "Quoting promises", "", "Are you comfortable promising each line in 'How I quote' (written price first, repair options first, no cash-only, no full payment up front)?", ["Pricing", "FAQ"]),
  repairRule: f("P34", "Repair-first rule", "If a repair will fix it, I'll tell you first. If it's time to replace, I'll show you why — and give you the price for both.", "Can you promise this on every job: if a repair will fix it, you say so first; if it's time to replace, you show the customer why and give the price for both?", ["Home"]),
  startsOnYes: f("P34", "Nothing starts until yes", "Nothing starts until you say yes", "Can you promise that no work starts until the customer says yes to your written price, and that someone who says no owes only the call-out fee?", ["Pricing"]),
  commercialOffer: f("P33", "Commercial offer", "", "What do you offer commercial customers (scheduling around opening hours, certificate of insurance, invoicing terms, backflow testing)?", ["Commercial"]),
  serviceList: f("P32", "Service pages", "", "Which jobs should have their own page, and which do you want fewer of?", ["Residential", "Book"]),
  windows: f("P29", "Arrival windows", "", "Which arrival windows can you commit to (for example two-hour windows, weekdays)?", ["Book"]),
  sampleJob: f("P40", "Sample job (copper repair)", "Norfolk gable wall: pinhole at a corroded copper joint, new copper sweated in, tested dry under pressure", "Can you give me one real job to show here: what failed, how you found it, what you changed, how you tested it, and the written price? A sink or water heater job works best.", ["Home"]),
  zipList: f("P32", "Service area ZIP codes", "", "Which ZIP codes do you cover fully, and which only sometimes?", ["Service area", "Book"]),
} satisfies Record<string, Fact>;

export type FactKey = keyof typeof facts;

// True when every named fact may be shown in this build.
export const show = (...keys: FactKey[]) => !isPublicBuild || keys.every((k) => facts[k].status === "confirmed");

// Makes reading one field stop the public build while its fact is open.
export function guard<T extends object>(row: T, field: keyof T, k: FactKey): T {
  if (show(k)) return row;
  return Object.defineProperty({ ...row }, field, {
    enumerable: true,
    get() { throw new Error(`Public build: "${k}" (${facts[k].code}) is not confirmed, so its text can't be shown. Wrap it in show("${k}").`); },
  });
}
for (const k of Object.keys(facts) as FactKey[]) (facts as Record<string, Fact>)[k] = guard<Fact>(facts[k], "value", k);

// "Every fee is listed" is true only once every fee and price is.
export const everyFee = show("priceRanges", "diagnosticFee", "cancellation", "permits");

// Photo stand-ins: AI-generated. Photo.astro refuses to render one in the public build.
export const photoFacts = {
  portrait: f("P25", "Owner portrait", "AI-generated stand-in", "Can we take a portrait of you in work clothes, outside, in morning light?", ["Confirmation"]),
  hero: f("P26", "Owner with van", "AI-generated stand-in", "Can we photograph you beside your van on a residential street?", ["About"]),
  van: f("P41", "Lettered van and truck", "AI-generated lettering concepts", "Are your van and truck lettered? If so, can we photograph them on a residential street? If not, would you like lettering like these concepts?", ["Home", "About"]),
  jobs: f("P27", "Job photos", "AI-generated stand-ins", "Can we photograph real jobs (drain, water heater, repipe, sewer camera, commercial)?", ["Service pages", "Home"]),
  beforeAfter: f("P28", "Before and after", "AI-generated stand-in", "Can you photograph one real job in four shots from the same spot (the problem, the cause up close, the repair, the finished test), and will that customer agree to them being shown?", ["Home", "Service pages"]),
};

// The only pictures from src/assets/photos the public site may show. Every other file there counts as
// an AI stand-in, and scripts/build-public.mjs refuses a build that contains one. Add a file here
// when a real photo replaces it.
export const clearedPhotos = [
  "fixtures.jpg", // the client's own photo
  // Home page X-ray scenes: AI pictures labelled "Illustration", kept for the owner to decide.
  "story-1-problem.jpg", "story-2-xray.jpg", "xray-heater.jpg", "xray-heater-ray.jpg", "xray-sewer.jpg",
  "xray-sewer-ray.jpg", "xray-toilet.jpg", "xray-toilet-ray.jpg", "xray-tub.jpg", "xray-tub-ray.jpg",
];

export { workingHours } from "./requestRules.js";
export const hoursRows = [
  { d: "Mon, Tue", t: "12PM - 5PM" },
  { d: "Wed", t: "8AM - 5PM" },
  { d: "Thu, Fri", t: "12PM - 5PM" },
  { d: "Sat, Sun", t: "8AM - 5PM" },
];
