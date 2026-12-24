import { lookup, type Answer } from "../data/zipLookup";

const lastShown = new WeakMap<HTMLElement, string>();

export function check(root: HTMLElement, rawZip?: string) {
  const form = root.querySelector<HTMLFormElement>("[data-zipform]");
  const input = form?.querySelector<HTMLInputElement>("input[name=zip]");
  const out = root.querySelector<HTMLElement>("[data-result]");
  const box = root.querySelector<HTMLElement>("[data-answer]");
  const cityLine = root.querySelector<HTMLElement>("[data-out-city]");
  if (!form || !input || !out || !box || !cityLine) return;
  const chart = root.querySelector<HTMLElement>("[data-zipchart]");
  const tpl = (a: Answer) =>
    form.querySelector<HTMLTemplateElement>(`[data-ans-${a.kind}]`)!.innerHTML
      .replaceAll("{city}", "city" in a ? a.city : "")
      .replaceAll("{zip}", "zip" in a ? a.zip : "");
  const found = lookup(rawZip ?? input.value);
  // While coverage is unconfirmed (data-confirm), no ZIP gets a plain yes: the answer, the ring and the map label all say to check.
  const a: Answer = found.kind === "yes" && "confirm" in root.dataset ? { ...found, kind: "maybe" } : found;
  if (a.kind === "bad") input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
  // The written answer first, in the live region. The same answer again is cleared and
  // refilled a frame later, so a screen reader reads it again.
  const html = tpl(a);
  if (html === lastShown.get(root)) {
    out.textContent = "";
    // Refill only if no newer answer was written in between.
    requestAnimationFrame(() => { if (lastShown.get(root) === html) out.innerHTML = html; });
  } else out.innerHTML = html;
  lastShown.set(root, html);
  out.dataset.kind = a.kind;
  box.dataset.out = a.kind;
  cityLine.textContent = a.kind === "yes" || a.kind === "maybe" ? a.city : a.kind === "no" ? "ZIP not listed" : "";
  // Then the chart, in the same task; its glide starts after this paint.
  const detail = { kind: a.kind, zip: "zip" in a ? a.zip : "", city: "city" in a ? a.city : "" };
  if (chart) (chart as HTMLElement & { zcLast?: typeof detail }).zcLast = detail;
  chart?.dispatchEvent(new CustomEvent("zc:answer", { detail }));
}
