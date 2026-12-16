import { zips } from '../../data/area';

// Census street segments, not individual homes. Only fetch the static index;
// partial addresses never travel to a search service or end up in URLs.
type Segment = [string, ...(number | string)[]];
type Index = Record<string, Segment[]>;
type Match = { street: string; zip: string };
const parts = (number: string | number) => /^(.*?)(\d+)$/.exec(String(number))!;
function inRange(row: Segment, house: string) {
  const [, prefix, digits] = parts(house);
  const n = Number(digits);
  for (let i = 1; i < row.length; i += 3) {
    const [, startPrefix, low] = parts(row[i]);
    if (prefix !== startPrefix) continue;
    const high = parts(row[i + 1])[2];
    if (n >= Number(low) && n <= Number(high) && (n - Number(low)) % Number(row[i + 2]) === 0) return true;
  }
  return false;
}

const normalize = (s: string) => s.toLowerCase().replace(/[.'’]/g, '').replace(/\s+/g, ' ');
function matches(index: Index, input: string, preferredZip: string) {
  const query = /^(\d+(?:-\d+)?)\s+(.{2,})$/.exec(normalize(input.trim()));
  const results: Match[] = [];
  if (!query) return results;
  const [, house, fragment] = query;
  const codes = Object.keys(index);
  if (Object.hasOwn(index, preferredZip)) codes.unshift(...codes.splice(codes.indexOf(preferredZip), 1));
  for (const zip of codes) {
    for (const row of index[zip]) {
      if (!normalize(row[0]).startsWith(fragment) || !inRange(row, house)) continue;
      results.push({ street: `${house} ${row[0]}`, zip });
      if (results.length === 5) return results;
    }
  }
  return results;
}

export function streetSuggestions(street: HTMLInputElement, zip: HTMLInputElement) {
  const list = document.querySelector<HTMLElement>('#streets')!;
  const status = document.querySelector<HTMLElement>('[data-address-status]')!;
  let load: Promise<Index> | undefined;
  let items: Match[] = [];
  let active = -1;
  let revision = 0;
  let chosen: Match | undefined;

  function close() {
    revision++;
    active = -1;
    items = [];
    list.hidden = true;
    street.setAttribute('aria-expanded', 'false');
    street.removeAttribute('aria-activedescendant');
    status.textContent = '';
  }
  function select(index: number) {
    active = index;
    Array.from(list.children).forEach((el, i) => el.setAttribute('aria-selected', String(i === index)));
    const option = list.children[index];
    street.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  }
  function choose(match: Match) {
    if (street.disabled) return;
    close();
    chosen = match;
    street.value = match.street;
    zip.value = match.zip;
    zip.dispatchEvent(new Event('input', { bubbles: true }));
    status.textContent = `${match.street}, ${zips[match.zip]}, ZIP ${match.zip} filled in.`;
    street.focus({ preventScroll: true });
  }
  async function suggest() {
    close();
    if (!/^\d+(?:-\d+)?\s+.{2,}$/.test(street.value.trim())) return;
    const current = revision;
    try {
      load ??= fetch('/streets/index.json').then(r => {
        if (!r.ok) throw new Error('No street index');
        return r.json();
      });
      const index = await load;
      if (revision !== current || document.activeElement !== street || street.disabled) return;
      items = matches(index, street.value, zip.value);
      if (!items.length) return;
      list.replaceChildren(...items.map((item, i) => {
        const li = document.createElement('li');
        li.id = `street-match-${i}`;
        li.setAttribute('role', 'option');
        li.textContent = `${item.street}, ${zips[item.zip]}, VA ${item.zip}`;
        li.addEventListener('mousedown', e => e.preventDefault());
        li.addEventListener('click', () => choose(item));
        return li;
      }));
      list.hidden = false;
      list.scrollTop = 0;
      street.setAttribute('aria-expanded', 'true');
      status.textContent = `${items.length} suggested addresses. Use arrow keys and Enter to choose.`;
    } catch {
      load = undefined;
      if (current === revision) status.textContent = 'Suggestions unavailable. Enter your address and ZIP manually.';
    }
  }
  street.addEventListener('input', () => {
    // Preserve the ZIP for apartment numbers, but not when replacing a chosen street.
    if (chosen && !street.value.startsWith(chosen.street)) {
      if (zip.value === chosen.zip) {
        zip.value = '';
        zip.dispatchEvent(new Event('input', { bubbles: true }));
      }
      chosen = undefined;
    }
    void suggest();
  });
  street.addEventListener('blur', close);
  street.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape') close();
    if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      choose(items[active]);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!items.length) void suggest();
      else select(e.key === 'ArrowDown' ? (active + 1) % items.length : active <= 0 ? items.length - 1 : active - 1);
    }
  });
}
