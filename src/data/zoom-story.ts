import { services } from "./services";

// The two notes are the leak page's own promises (services.ts, leaks-and-pipes "options").
const options = services.find((s) => s.slug === "leaks-and-pipes")?.options ?? "";
const sentence = (start: string) => options.match(new RegExp(`${start}[^.,]*`))?.[0] ?? "";
export const zoomNotes = [sentence("A single leak"), sentence("I'll show you")];
