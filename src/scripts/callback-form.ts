import { requestSender } from "./submitRequest";
import { phoneDigits } from "../data/requestRules.js";

type Spec = typeof import("../data/facts").workingHours;

const win = window as unknown as { __fmCallbackInit?: boolean };
if (!win.__fmCallbackInit) {
  win.__fmCallbackInit = true;

  // Day and hour in Virginia, whatever the visitor's clock says.
  const isOpen = (spec: Spec) => {
    const p = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      hour: "numeric",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
      p.find((x) => x.type === "weekday")!.value,
    );
    const hour = Number(p.find((x) => x.type === "hour")!.value);
    const [open, close] = spec[day];
    return hour >= open && hour < close;
  };

  const init = () => {
    // Keep every name and phone field on the page in step, live (WCAG 3.3.7: no re-entering).
    document.addEventListener("input", (e) => {
      const src = e.target as HTMLInputElement;
      const same = ["[data-carry-phone]", "[data-carry-name]"].find((s) => src.matches?.(s));
      if (!same) return;
      document.querySelectorAll<HTMLInputElement>(same).forEach((el) => {
        if (el !== src && !el.disabled) el.value = src.value;
      });
      if (same === "[data-carry-phone]") try { sessionStorage.setItem("fm-phone", src.value); } catch {}
    });

    document.querySelectorAll<HTMLFormElement>("[data-callback]").forEach((form) => {
      const when = form.querySelector<HTMLElement>("[data-when]")!;
      const spec: Spec = JSON.parse(form.dataset.hours!);
      const showTiming = () => {
        const template = form.querySelector<HTMLTemplateElement>(isOpen(spec) ? "[data-in]" : "[data-out]")!;
        when.replaceChildren(template.content.cloneNode(true));
      };
      showTiming();
      const phone = form.querySelector<HTMLInputElement>("input[name=phone]")!;
      const name = form.querySelector<HTMLInputElement>("input[name=name]")!;
      const btn = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
      const done = form.querySelector<HTMLElement>("[data-done]")!;
      try {
        const saved = sessionStorage.getItem("fm-phone");
        if (saved && !phone.value) phone.value = saved;
      } catch {}
      let tried = false;
      // Shows what is missing and returns the first field that needs attention.
      const check = () => {
        const fields: [HTMLInputElement, string][] = [
          [name, name.value.trim() ? "" : "Enter your name."],
          [phone, phoneDigits(phone.value) ? "" : "Enter a 10-digit mobile number so I can call you back."],
        ];
        for (const [field, message] of fields) {
          const err = document.getElementById(`${field.id}-err`)!;
          if (err.textContent !== message) err.textContent = message;
          if (message) field.setAttribute("aria-invalid", "true");
          else field.removeAttribute("aria-invalid");
        }
        return fields.find(([, message]) => message)?.[0];
      };
      name.addEventListener("input", () => { if (tried) check(); });
      phone.addEventListener("input", () => {
        if (tried) check();
        try { sessionStorage.setItem("fm-phone", phone.value); } catch {}
      });
      const send = requestSender(form, done);
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (btn.disabled) return;
        showTiming();
        tried = true;
        const missing = check();
        if (missing) {
          missing.focus();
          return;
        }
        const sent = await send(
          { type: "callback", name: name.value.trim(), phone: phone.value, what: form.querySelector("textarea")!.value },
          "Callback request sent.",
        );
        if (sent) form.dispatchEvent(new Event("callback-sent", { bubbles: true }));
      });
      // Enable submit only after the client handler is bound so a fast submit can never trigger a native POST.
      btn.disabled = false;
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
}
