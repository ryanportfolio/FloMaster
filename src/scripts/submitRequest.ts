// One ID per form, including retries after an ambiguous network failure. The server
// also keys on message content so corrected details can be sent with the same ID.
export function requestSender(form: HTMLFormElement, status: HTMLElement) {
  const button = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
  const label = button.textContent;
  let key: string;
  return async (data: Record<string, unknown>, success: string) => {
    if (button.disabled) return false;
    // Restore only controls that were enabled, preserving the date range boundaries.
    const fields = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement>(
      "input:enabled, textarea:enabled, [data-earlier]:enabled, [data-later]:enabled",
    );
    fields.forEach(field => field.disabled = true);
    button.disabled = true;
    button.textContent = "Sending…";
    status.textContent = "";
    status.classList.remove("error");
    let failure = "We couldn't verify that your request was sent. Please try again or call.";
    try {
      key ??= crypto.randomUUID();
      const response = await fetch("/api/requests", {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(data), signal: AbortSignal.timeout(12000), redirect: "error",
      });
      if ([400, 413].includes(response.status)) failure = "Please check your details or call. This request wasn’t sent.";
      if (response.status === 409) failure = "Your request may still be processing. Please call to check.";
      if (response.status === 429) failure = "Too many attempts. Please call or try again in 10 minutes.";
      if (response.status === 503) failure = "Online requests are unavailable. Please call instead.";
      if (response.ok && (await response.json()).ok === true) {
        button.textContent = "Sent";
        status.textContent = success;
        return true;
      }
    } catch { /* The response may have been lost after the email was accepted. */ }
    fields.forEach(field => field.disabled = false);
    button.disabled = false;
    button.textContent = label;
    status.classList.add("error");
    status.textContent = failure;
    return false;
  };
}
