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
// Preserve the direction in the result. If omitted, offer both E and W
// rather than quietly choosing a different street for the customer.
const directions: Record<string, string> = { north: 'n', south: 's', east: 'e', west: 'w' };
const types: Record<string, string> = {
  street: 'st', avenue: 'ave', boulevard: 'blvd', drive: 'dr', road: 'rd', lane: 'ln',
  court: 'ct', place: 'pl', circle: 'cir', parkway: 'pkwy', highway: 'hwy', terrace: 'ter',
};
function canonical(name: string) {
  return normalize(name).replace(/^(north|south|east|west)\b/, word => directions[word])
    .replace(/ [a-z]+$/, token => Object.hasOwn(types, token.slice(1)) ? ` ${types[token.slice(1)]}` : token);
}
function prepare(index: Index) {
  return Object.entries(index).flatMap(([zip, rows]) => rows.map(row => {
    const name = canonical(row[0]);
    return { zip, row, name, undirected: name.replace(/^(?:[nsew]|[ns][ew]) /, '') };
  }));
}
function matches(index: ReturnType<typeof prepare>, input: string, preferredZip: string) {
  const query = /^(\d+(?:-\d+)?)\s+(.{2,})$/.exec(input.trim());
  if (!query) return [];
  const [, house, fragment] = query;
  const prefix = canonical(fragment);
  const results: (Match & { rank: number })[] = [];
  for (const { name, undirected, row, zip } of index) {
    const direct = name.startsWith(prefix);
    if (!direct && !undirected.startsWith(prefix)) continue;
    if (!inRange(row, house)) continue;
    const rank = (direct ? 2 : 0) + (preferredZip === zip ? 1 : 0);
    results.push({ street: `${house} ${row[0]}`, zip, rank });
  }
  return results.sort((a, b) => b.rank - a.rank).slice(0, 5);
}

export function streetSuggestions(street: HTMLInputElement, zip: HTMLInputElement) {
  const list = document.querySelector<HTMLElement>('#streets')!;
  const status = document.querySelector<HTMLElement>('[data-address-status]')!;
  let load: Promise<ReturnType<typeof prepare>> | undefined;
  let items: Match[] = [];
  let retryOnFocus = false;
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
    street.dispatchEvent(new Event('input', { bubbles: true }));
    zip.dispatchEvent(new Event('input', { bubbles: true }));
    status.textContent = `${match.street}, ${zips[match.zip]}, ZIP ${match.zip} filled in.`;
    street.focus({ preventScroll: true });
  }
  async function suggest() {
    close();
    if (retryOnFocus || !/^\d+(?:-\d+)?\s+.{2,}$/.test(street.value.trim())) return;
    const current = revision;
    try {
      load ??= fetch('/streets/index.json').then(r => {
        if (!r.ok) throw new Error('No street index');
        return r.json();
      }).then(prepare);
      const index = await load;
      if (revision !== current || document.activeElement !== street || street.disabled) return;
      items = matches(index, street.value, zip.value);
      if (!items.length) return;
      list.replaceChildren(...items.map((item, i) => {
        const li = document.createElement('li');
        li.id = `street-match-${i}`;
        li.setAttribute('role', 'option');
        li.textContent = `${item.street}, ${zips[item.zip]}, VA ${item.zip}`;
        li.addEventListener('click', () => choose(item));
        return li;
      }));
      list.hidden = false;
      list.scrollTop = 0;
      street.setAttribute('aria-expanded', 'true');
      status.textContent = `${items.length} suggested ${items.length === 1 ? 'address' : 'addresses'}. Use arrow keys and Enter to choose.`;
    } catch {
      retryOnFocus = true;
      load = undefined;
      if (current === revision) status.textContent = 'Suggestions unavailable. Enter your address and ZIP manually.';
    }
  }
  street.addEventListener('input', () => {
    if (street.value === chosen?.street) return;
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
  list.addEventListener('mousedown', e => e.preventDefault());
  street.form?.addEventListener('submit', close);
  street.addEventListener('focus', () => { retryOnFocus = false; });
  street.addEventListener('blur', close);
  street.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape') close();
    if (e.key === 'Enter' && active < 0 && items.length) {
      e.preventDefault();
      close();
      return;
    }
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
