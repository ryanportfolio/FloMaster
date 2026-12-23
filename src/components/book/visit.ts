import { requestSender } from '../../scripts/submitRequest';
import { phoneDigits, requestDates } from '../../data/requestRules.js';
import { zips } from '../../data/area';
import { shortDay, type Booking } from './fmt';
import { streetSuggestions } from './streetSuggestions';

const form = document.querySelector<HTMLFormElement>('[data-book]')!;
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => form.querySelector<T>(selector)!;
const customer = $<HTMLInputElement>('#name');
const street = $<HTMLInputElement>('#street');
const unit = $<HTMLInputElement>('#unit');
const zip = $<HTMLInputElement>('#zip');
const phone = $<HTMLInputElement>('#phone');
const note = $<HTMLInputElement>('#other-note');
const submit = $<HTMLButtonElement>('[data-submit]');
const callback = document.querySelector<HTMLElement>('#callback')!;
const back = $<HTMLButtonElement>('[data-back]');
const jobs = [...form.querySelectorAll<HTMLButtonElement>('button[name=job]')];
const selectedWindow = () => form.querySelector<HTMLInputElement>('input[name=window]:checked');
let job = jobs.find(el => el.value === new URLSearchParams(location.search).get('job'));
let step = 1;
let tried = false;

function focusHeading(panel: HTMLElement) {
  panel.querySelector('h1')!.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
}
function show(next: number, focus = true) {
  step = next;
  const win = selectedWindow();
  const time = win ? `${shortDay(win.dataset.date!)} · ${win.dataset.winLabel}` : '';
  const problem = job?.dataset.label ?? '';
  form.querySelectorAll<HTMLElement>('[data-panel]').forEach(p => p.hidden = Number(p.dataset.panel) !== step);
  $('.send').hidden = step !== 3;
  $('[data-other]').hidden = job?.value !== 'other';
  $('[data-number]').textContent = String(step);
  back.hidden = step === 1;
  back.setAttribute('aria-label', step === 2 ? `Back to problem: ${problem}` : 'Change time');
  jobs.forEach(choice => choice.setAttribute('aria-pressed', String(choice === job)));
  back.textContent = step === 2 ? `← ${problem}` : '← Change time';
  $('[data-recap-job]').textContent = problem;
  $('[data-recap-time]').textContent = time;
  $('[data-final-fees]').hidden = step !== 3;
  form.querySelectorAll<HTMLElement>('[data-initial-fees]').forEach(row => row.hidden = step === 3);
  form.querySelectorAll<HTMLElement>('[data-fees], [data-urgent]').forEach(el => {
    el.hidden = step === 1 || (el.dataset.fees ?? el.dataset.urgent) !== job?.value;
  });
  form.querySelectorAll<HTMLElement>('[data-progress]').forEach((row, i) => {
    const done = step > i + 1;
    if (step === i + 1) row.setAttribute('aria-current', 'step');
    else row.removeAttribute('aria-current');
    row.querySelector('.num')!.textContent = done ? '✓' : String(i + 1);
    const name = row.querySelector<HTMLElement>('[data-step-name]')!;
    name.textContent = done ? (i === 0 ? problem : time) : name.dataset.default!;
    const edit = row.querySelector('button');
    if (edit) edit.hidden = !done;
  });
  if (focus) focusHeading($(`[data-panel="${step}"]`));
}
function route(focus: boolean) {
  form.hidden = location.hash === '#callback';
  callback.hidden = !form.hidden;
  if (focus) focusHeading(form.hidden ? callback : $(`[data-panel="${step}"]`));
}
window.addEventListener('hashchange', () => route(true));
for (const choice of jobs) choice.addEventListener('click', () => { job = choice; show(2); });
back.addEventListener('click', () => show(step - 1));
form.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach(el => el.addEventListener('click', () => show(Number(el.dataset.edit))));

function validTime() {
  const date = selectedWindow()?.dataset.date;
  const error = $('#err-when');
  error.textContent = !date ? 'Choose an arrival window.' : !requestDates().includes(date) ? 'That day has passed. Reload to see new dates.' : '';
  if (!error.textContent) return true;
  if (step !== 2) show(2);
  $<HTMLInputElement>('input[name=window]').focus();
  return false;
}
function advance() {
  if (validTime()) show(3);
}
$('[data-continue]').addEventListener('click', advance);
form.addEventListener('change', e => {
  if ((e.target as HTMLInputElement).name === 'window') $('#err-when').textContent = '';
});
function zipError() {
  const z = zip.value.trim();
  if (!/^\d{5}$/.test(z)) return tried ? 'Enter a 5-digit ZIP code.' : '';
  return zips[z] ? '' : "That ZIP isn't on my list. Call me to check coverage.";
}
function showError(field: HTMLInputElement, message: string) {
  const error = $(`#err-${field.id}`);
  if (error.textContent !== message) error.textContent = message;
  if (message) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
}
function validate(focus: boolean) {
  const fields: [HTMLInputElement, string][] = [
    [customer, customer.value.trim() ? '' : 'Enter your name.'],
    [street, street.value.trim().length > 3 ? '' : 'Enter the street address where the job is.'],
    [zip, zipError()],
    [phone, phoneDigits(phone.value) ? '' : 'Enter a 10-digit mobile number.'],
  ];
  for (const [field, message] of fields) showError(field, message);
  const errors = fields.filter(([, message]) => message);
  $('[data-summary]').textContent = errors.length && focus ? 'Please check the highlighted details.' : '';
  if (focus && errors.length) errors[0][0].focus();
  return !errors.length;
}
try { if (!phone.value) phone.value = sessionStorage.getItem('fm-phone') ?? ''; } catch {}
streetSuggestions(street, zip);
form.addEventListener('input', event => {
  if (tried) validate(false);
  else if (event.target === zip) showError(zip, zipError());
});
// CallbackForm mirrors the name and mobile number across the two forms.
callback.addEventListener('input', () => { if (tried) queueMicrotask(() => validate(false)); });
show(job ? 2 : 1, false);
route(false);
showError(zip, zipError());

const send = requestSender(form, $('[data-send-error]'));
form.addEventListener('submit', async e => {
  e.preventDefault();
  if (submit.disabled || !job || form.hidden) return;
  if (step === 2) return advance();
  if (step !== 3 || !validTime()) return;
  tried = true;
  if (!validate(true)) return;
  const win = selectedWindow()!;
  const comment = job.value === 'other' ? note.value.trim() : '';
  const b: Booking = {
    job: comment || job.dataset.label, jobId: job.value,
    window: win.value, windowDay: win.dataset.dayLabel, windowLabel: win.dataset.winLabel,
    windowDate: win.dataset.date, windowStart: Number(win.dataset.start), windowEnd: Number(win.dataset.end),
    street: [street.value.trim(), unit.value.trim()].filter(Boolean).join(', '), zip: zip.value.trim(), city: zips[zip.value.trim()], phone: phone.value.trim(),
  };
  const sent = await send({
    type: 'booking', name: customer.value.trim(), job: b.jobId, date: b.windowDate, start: b.windowStart,
    street: street.value.trim(), unit: unit.value.trim(), zip: b.zip, phone: b.phone, note: comment,
  }, 'Request sent. Your time isn’t booked until I confirm it by text.');
  if (!sent) return;
  // With storage blocked, leave the locked form and inline receipt in place.
  try { sessionStorage.setItem('fm-request-sent', JSON.stringify(b)); } catch { return; }
  location.replace('/book/confirmed');
});
